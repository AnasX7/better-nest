import { execFileSync } from 'node:child_process'
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { lockfileFor, frozenInstall } from '../agent/package-manager.mjs'
import { writeProjectMcp, type Servers, type Client } from './agent-tools'
import { configureFormatting, formattingIgnores } from './formatting'
import { configurePreCommit } from './pre-commit'
import { render } from './render-template'
import { scaffoldWebApp, type WebFeatures } from './web-app'

interface FrontendSettings {
  projectName: string
  pm: string
  frontend: string
  formatter: string
  git: boolean
  install: boolean
  agent: Client
  mcpServers: Servers
  docker: string
  hooks: string
}

export async function scaffoldFrontend(
  target: string,
  config: FrontendSettings,
  fixed: boolean,
  features?: WebFeatures,
) {
  const { pm, frontend, formatter, projectName, git, install } = config
  const templates = path.resolve(__dirname, '../fixed')
  const assets = path.resolve(__dirname, '../agent')
  const versions = JSON.parse(
    await readFile(path.join(templates, 'versions.json'), 'utf8'),
  )
  const stage = await mkdtemp(target + '.setup-')
  const web = stage
  const run = (cmd: string, args: string[], capture = false, cwd = stage) =>
    execFileSync(cmd, args, {
      cwd,
      encoding: 'utf8',
      stdio: capture ? 'pipe' : 'inherit',
      shell: process.platform === 'win32',
    })
  const version = (name: string) =>
    fixed
      ? versions[name]
      : run('npm', ['view', name + '@latest', 'version'], true).trim()
  try {
    const start = frontend === 'tanstack-start'
    const hooks = config.hooks === 'yes'
    const docker = config.docker === 'yes'
    const pmVersion = run(pm, ['--version'], true).trim()
    await scaffoldWebApp(
      web,
      {
        frontend,
        pm,
        formatter,
        backend: Boolean(features),
        sessions: false,
        posts: false,
        openapi: false,
        docker,
        admin: false,
        jwt: false,
        bearer: false,
        organization: false,
        ...features,
      },
      fixed,
    )
    const manifest = path.join(web, 'package.json')
    const pkg = JSON.parse(await readFile(manifest, 'utf8'))
    pkg.name = projectName
    pkg.packageManager = pm + '@' + pmVersion
    pkg.betterNest = fixed ? 'fixed' : 'agent-first'
    pkg.scripts.start = pkg.scripts['start:prod']
    await writeFile(manifest, JSON.stringify(pkg, null, 2) + '\n')
    if (pm === 'pnpm')
      await writeFile(
        path.join(web, 'pnpm-workspace.yaml'),
        'allowBuilds:\n  esbuild: true\n' + (start ? '' : '  sharp: true\n'),
      )
    const fmtVersion = version(formatter)
    await configureFormatting(
      web,
      formatter,
      fmtVersion,
      formattingIgnores('none', false, start),
      true,
    )
    if (features)
      await writeFile(
        path.join(web, '.env.example'),
        'API_ORIGIN=http://localhost:3001\n',
      )
    await writeFile(
      path.join(stage, '.gitignore'),
      'node_modules/\n.env\n.env.*\n!.env.example\n.next/\n.output/\n.nitro/\n.tanstack/\n*.tsbuildinfo\n',
    )
    await writeProjectMcp(stage, config.agent, config.mcpServers)
    if (git) run('git', ['init', '--quiet'])
    if (hooks)
      await configurePreCommit(stage, [web], pm, formatter, {
        husky: version('husky'),
        'lint-staged': version('lint-staged'),
      })
    if (docker) {
      const context = {
        pm,
        manager: pm + '@' + pmVersion,
        backend: false,
        fullstack: false,
        pairedWeb: Boolean(features),
        network: projectName.replace(/-web$/, '') + '-apps',
        webImage: true,
        apiImage: false,
        prismaBuild: false,
        postgres: false,
        sessions: false,
        migrate: false,
        hooks,
        nitro: start,
        pnpm: pm === 'pnpm',
        lockfile: lockfileFor(pm),
        cacheDir:
          pm === 'npm'
            ? '/root/.npm'
            : pm === 'bun'
              ? '/root/.bun/install/cache'
              : '/pnpm/store',
        install: frozenInstall(pm),
        workdir: '/app',
      }
      await render(path.join(templates, 'web-compose'), stage, context)
      await copyFile(
        path.join(templates, 'compose/dockerignore'),
        path.join(stage, '.dockerignore'),
      )
      await render(path.join(templates, 'docker-image'), web, context)
    }
    await writeFile(
      path.join(stage, 'README.md'),
      [
        '# ' + projectName,
        'A ' + (start ? 'TanStack Start' : 'Next.js') + ' app with shadcn/ui.',
        'Run `' +
          pm +
          ' install` and `' +
          pm +
          ' run dev`, then open http://localhost:3000.',
        'Build with `' +
          pm +
          ' run build` and serve with `' +
          pm +
          ' run start`.',
        ...(features
          ? [
              'Set `API_ORIGIN` to the Nest API URL (default http://localhost:3001)' +
                (start
                  ? ' in the web server environment.'
                  : ' before building and when starting the web server.'),
            ]
          : []),
        ...(features && docker
          ? [
              'Start the API Compose project first. The web service joins its network and reaches Nest at `http://api:3001`. Use `DOCKER_API_ORIGIN` to override this address.',
            ]
          : []),
        ...(docker ? ['Run in Docker with `docker compose up --build`.'] : []),
      ].join('\n\n') + '\n',
    )
    if (fixed) {
      run(pm, [
        'install',
        ...(install
          ? []
          : [
              pm === 'npm' ? '--package-lock-only' : '--lockfile-only',
              '--ignore-scripts',
            ]),
      ])
      if (install) run(pm, ['run', 'format'])
      else
        run(pm, [
          ...(pm === 'npm'
            ? ['exec', '--yes', '--']
            : [pm === 'bun' ? 'x' : 'dlx']),
          formatter + '@' + fmtVersion,
          '--write',
          '.',
        ])
    } else {
      const local = path.join(stage, '.better-nest')
      await mkdir(local)
      await writeFile(path.join(local, '.gitignore'), '*\n')
      await writeFile(
        path.join(local, 'better-nest.json'),
        JSON.stringify(config, null, 2) + '\n',
      )
      for (const file of [
        'verify.mjs',
        'check-workspace.mjs',
        'package-manager.mjs',
      ])
        await copyFile(path.join(assets, file), path.join(local, file))
      await copyFile(
        createRequire(path.join(assets, 'verify.mjs')).resolve('smol-toml'),
        path.join(local, 'toml.cjs'),
      )
      const guide = await readFile(
        path.join(assets, 'recipes/frontend-only.md'),
        'utf8',
      )
      await writeFile(
        path.join(local, 'BUILD.md'),
        guide +
          (features
            ? '\nThe API lives in a separate repository. Preserve the selected same-origin proxy routes. Use API_ORIGIN (default http://localhost:3001) for the upstream. Test the two applications over HTTP, including sign-in when selected.\n'
            : '\nThe homepage runs independently. Omit upstream configuration, API routes and auth dependencies.\n'),
      )
    }
    await rename(stage, target)
    if (!features)
      console.log('Created ' + projectName + ' with ' + frontend + '.')
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}
