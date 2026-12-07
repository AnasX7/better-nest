import { execFileSync } from 'node:child_process'
import {
  appendFile,
  readdir,
  copyFile,
  mkdtemp,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { configurePreCommit } from './pre-commit'
import { quickstart } from './quickstart'
import { configureFullstack } from './fullstack-scaffold'
import {
  installProjectSkills,
  writeProjectMcp,
  type Client,
  type Servers,
} from './agent-tools'

export interface ScaffoldSettings {
  recipeVersion?: number
  projectName: string
  git: boolean
  agent: Client
  mcpServers: Servers
  auth: string
  frontend?: string
  pm?: string
  hooks?: string
  docker?: string
  crossSubdomainCookies?: string
  jwt?: string
  admin?: string
  bearer?: string
  posts?: string
  responses?: string
  docs?: string
  db?: string
  orm?: string
  formatter?: string
  arch: string
}

/** Stage the upstream starter before publishing anything in the user's directory. */
export async function scaffoldNest(
  staging: string,
  target: string,
  settings: ScaffoldSettings,
) {
  const { projectName, git, agent: client, mcpServers: servers } = settings
  const pm = settings.pm ?? 'npm'
  if (!['npm', 'pnpm', 'bun'].includes(pm))
    throw new Error('Unknown package manager')
  const fullstack = settings.arch === 'monorepo'
  const start = settings.frontend === 'tanstack-start'
  const sessions = settings.auth === 'better-auth'
  const stage = await mkdtemp(path.join(staging, 'project-'))
  const api = fullstack ? path.join(stage, 'apps', 'api') : stage
  if (fullstack) await mkdir(api, { recursive: true })
  const env = {
    ...process.env,
    CI: 'true',
    npm_config_engine_strict: 'true',
    npm_config_strict_peer_deps: 'true',
  }
  const npm = (
    args: string[],
    capture: boolean,
    cwd = stage,
    overrides: NodeJS.ProcessEnv = {},
    command = 'npm',
  ) => {
    const windows = process.platform === 'win32'
    return execFileSync(
      windows ? 'cmd.exe' : command,
      windows ? ['/d', '/c', command, ...args] : args,
      {
        cwd,
        env: { ...env, ...overrides },
        encoding: 'utf8',
        stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
      },
    )
  }
  const version = npm(['view', '@nestjs/cli@latest', 'version'], true).trim()
  if (!/^\d+\.\d+\.\d+$/.test(version))
    throw new Error('Could not resolve a stable Nest CLI release.')
  const args = [
    'exec',
    '--yes',
    '--package=@nestjs/cli@' + version,
    '--',
    'nest',
    'new',
    fullstack ? 'api' : projectName,
    '--directory',
    '.',
    '--package-manager',
    pm,
    '--type',
    'esm',
    '--skip-install',
    '--no-observe',
    '--no-interactive',
    '--skip-skills',
  ]
  if (!git || fullstack) args.push('--skip-git')
  npm(args, false, api)
  await installProjectSkills(client, sessions, settings.orm, (args) =>
    npm(args, false),
  )
  const pkg = JSON.parse(await readFile(path.join(api, 'package.json'), 'utf8'))
  if (
    pkg.name !== (fullstack ? 'api' : projectName) ||
    !pkg.scripts?.test ||
    !pkg.scripts?.['test:e2e']
  )
    throw new Error(
      'The official Nest starter did not produce the expected project and test scripts.',
    )
  // Use the project's manager version for reproducible Turbo installs.
  const pmVersion = npm(['--version'], true, stage, {}, pm).trim()
  if (!/^\d+\.\d+\.\d+$/.test(pmVersion))
    throw new Error('Could not resolve the installed ' + pm + ' version')
  if (fullstack) {
    // Both initializers run inside the staging directory. Only the workspace root owns Git and the lockfile.
    if (start) {
      npm(
        [
          'exec',
          '--yes',
          '--package=@tanstack/cli@latest',
          '--',
          'tanstack',
          'create',
          'web',
          '--target-dir',
          'apps/web',
          '--framework',
          'React',
          '--blank',
          '--deployment',
          'nitro',
          ...(settings.formatter ? [] : ['--toolchain', 'eslint']),
          '--package-manager',
          pm,
          '--no-install',
          '--no-git',
          '--intent',
          '--yes',
        ],
        false,
      )
      // This upstream template pin installs an invalid lru-cache for unstorage in npm workspaces.
      const webManifest = path.join(stage, 'apps/web/package.json')
      const web = JSON.parse(await readFile(webManifest, 'utf8'))
      if (web.dependencies?.nitro === '3.0.260610-beta') {
        const published = npm(['view', 'nitro@latest', 'version'], true).trim()
        // Keep the tested Node adapter if the latest tag has moved to another major.
        web.dependencies.nitro =
          /^3\.\d+\.\d+(?:-[\w.-]+)?$/.test(published) &&
          published !== web.dependencies.nitro
            ? published
            : '3.0.261103-rc'
        await writeFile(webManifest, JSON.stringify(web, null, 2) + '\n')
      }
    } else {
      const prefs = await mkdtemp(path.join(staging, 'next-preferences-'))
      try {
        npm(
          [
            'exec',
            '--yes',
            '--package=create-next-app@latest',
            '--',
            'create-next-app',
            'apps/web',
            '--yes',
            '--ts',
            '--app',
            '--empty',
            '--src-dir',
            settings.formatter ? '--no-linter' : '--eslint',
            '--use-' + pm,
            '--skip-install',
            '--disable-git',
            '--no-agent-feedback',
          ],
          false,
          stage,
          { XDG_CONFIG_HOME: prefs, APPDATA: prefs },
        )
      } finally {
        await rm(prefs, { recursive: true, force: true })
      }
    }
    await configureFullstack(
      stage,
      projectName,
      pkg,
      npm(['view', 'turbo@latest', 'version'], true).trim(),
      pmVersion,
      sessions,
      start,
      pm,
      {
        postgres: settings.db !== 'none',
        apiEnv:
          (settings.recipeVersion ?? 0) >= 22
            ? [
                'NODE_ENV',
                'RATE_LIMIT_MAX',
                'RATE_LIMIT_TTL_MS',
                ...(settings.docs === 'none' ? [] : ['ENABLE_DOCS']),
                ...(settings.crossSubdomainCookies === 'yes'
                  ? ['BETTER_AUTH_COOKIE_DOMAIN', 'BETTER_AUTH_TRUSTED_ORIGINS']
                  : []),
              ]
            : [],
      },
    )
    if (git) execFileSync('git', ['init', '--quiet'], { cwd: stage })
  } else {
    pkg.betterNest = 'agent-first'
    pkg.packageManager = pm + '@' + pmVersion
    await writeFile(
      path.join(stage, 'package.json'),
      JSON.stringify(pkg, null, 2) + '\n',
    )
  }
  if (settings.formatter) {
    const formatter = settings.formatter
    if (!['prettier', 'oxfmt'].includes(formatter))
      throw new Error('Unknown formatter')
    const versions = new Map<string, string>()
    for (const dir of fullstack ? [api, path.join(stage, 'apps/web')] : [api]) {
      const file = path.join(dir, 'package.json')
      const manifest = JSON.parse(await readFile(file, 'utf8'))
      const deps = (manifest.devDependencies ??= {})
      for (const tool of ['oxlint', formatter]) {
        if (!deps[tool]) {
          if (!versions.has(tool))
            versions.set(
              tool,
              npm(['view', tool + '@latest', 'version'], true).trim(),
            )
          deps[tool] = versions.get(tool)
        }
      }
      if (formatter === 'oxfmt') {
        delete deps.prettier
        await rm(path.join(dir, '.prettierrc'), { force: true })
      }
      manifest.scripts.lint =
        dir === api && manifest.scripts.lint?.startsWith('oxlint')
          ? manifest.scripts.lint
          : 'oxlint src'
      const sources = dir === api ? 'src test' : 'src'
      manifest.scripts.format = formatter + ' --write ' + sources
      manifest.scripts['format:check'] = formatter + ' --check ' + sources
      const generated =
        dir === api &&
        settings.orm === 'prisma' &&
        (settings.recipeVersion ?? 0) >= 17
          ? 'src/database/generated/**'
          : dir === api && sessions
            ? 'src/database/schema/auth.schema.ts'
            : dir !== api && start
              ? 'src/routeTree.gen.ts'
              : undefined
      if (generated) {
        if (formatter === 'oxfmt')
          await writeFile(
            path.join(dir, '.oxfmtrc.json'),
            JSON.stringify({ ignorePatterns: [generated] }, null, 2) + '\n',
          )
        else
          await appendFile(
            path.join(dir, '.prettierignore'),
            '\n' + generated + '\n',
          )
      }
      await writeFile(file, JSON.stringify(manifest, null, 2) + '\n')
    }
  }
  if (git && settings.hooks === 'yes') {
    await configurePreCommit(
      stage,
      fullstack ? [api, path.join(stage, 'apps/web')] : [api],
      pm,
      settings.formatter!,
      {
        husky: npm(['view', 'husky@latest', 'version'], true).trim(),
        'lint-staged': npm(
          ['view', 'lint-staged@latest', 'version'],
          true,
        ).trim(),
      },
    )
  }
  const webIgnore = start ? '\n.output/\n.nitro/' : '\n.next/'
  await appendFile(
    path.join(stage, '.gitignore'),
    (fullstack ? webIgnore + '\n.turbo/' : '') +
      '\nnode_modules/\ndist/\n.env\n.env.*\n!.env.example\n*.tsbuildinfo\n',
  )
  await writeFile(
    path.join(stage, 'README.md'),
    quickstart(
      projectName,
      fullstack,
      sessions,
      start,
      pm,
      settings.db !== 'none',
      (settings.recipeVersion ?? 0) >= 22 ? settings.docs : undefined,
      (settings.recipeVersion ?? 0) >= 23
        ? {
            prefix: '/api',
            responses: settings.responses,
            posts: settings.posts === 'yes',
            hooks: settings.hooks === 'yes',
            docker: settings.docker === 'yes',
            crossSubdomainCookies: settings.crossSubdomainCookies === 'yes',
            jwt: settings.jwt === 'yes',
            admin: settings.admin === 'yes',
            bearer: settings.bearer === 'yes',
          }
        : undefined,
    ),
  )
  await writeProjectMcp(stage, client, servers)
  if ((settings.recipeVersion ?? 0) >= 15) {
    const handoff = path.join(stage, '.better-nest')
    await mkdir(handoff)
    const pending = path.dirname(staging)
    for (const file of await readdir(pending, { withFileTypes: true })) {
      if (file.isFile())
        await copyFile(
          path.join(pending, file.name),
          path.join(handoff, file.name),
        )
    }
  }
  await rename(stage, target)
  return version
}
