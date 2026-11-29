import { execFileSync } from 'node:child_process'
import {
  appendFile,
  mkdtemp,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { quickstart } from './quickstart'
import { configureFullstack } from './fullstack-scaffold'
import { writeProjectMcp, type Client, type Servers } from './agent-tools'

export interface ScaffoldSettings {
  projectName: string
  git: boolean
  agent: Client
  mcpServers: Servers
  auth: string
  arch: string
}

/** Stage the upstream starter before publishing anything in the user's directory. */
export async function scaffoldNest(
  staging: string,
  target: string,
  settings: ScaffoldSettings,
) {
  const { projectName, git, agent: client, mcpServers: servers } = settings
  const fullstack = settings.arch === 'monorepo'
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
  ) => {
    const windows = process.platform === 'win32'
    return execFileSync(
      windows ? 'cmd.exe' : 'npm',
      windows ? ['/d', '/c', 'npm', ...args] : args,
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
    'npm',
    '--type',
    'esm',
    '--skip-install',
    '--no-observe',
    '--no-interactive',
    '--skip-skills',
  ]
  if (!git || fullstack) args.push('--skip-git')
  npm(args, false, api)
  // The Nest CLI defers skills when --skip-install is used. Install project-local
  // guidance via the upstream command before the agent starts editing.
  try {
    npm(
      [
        'exec',
        '--yes',
        '--',
        '@nestjs/skills@latest',
        'add',
        '--agent',
        client === 'claude' ? 'claude' : 'agents',
      ],
      false,
    )
  } catch {
    console.warn(
      'Nest skill installation was unavailable. Use the official Nest docs in BUILD.md.',
    )
  }
  if (sessions) {
    const sources = JSON.parse(
      await readFile(path.resolve(__dirname, '../agent/sources.json'), 'utf8'),
    )
    try {
      npm(
        [
          'exec',
          '--yes',
          '--',
          'skills@latest',
          'add',
          sources['better-auth']['Official skills'],
          '--skill',
          'better-auth-best-practices',
          'email-and-password-best-practices',
          '--agent',
          client === 'claude'
            ? 'claude-code'
            : client === 'other'
              ? 'universal'
              : client,
          '--copy',
          '--yes',
        ],
        false,
      )
    } catch {
      console.warn(
        'Better Auth skills were unavailable. The official skill pack and docs are linked in BUILD.md.',
      )
    }
  }
  const pkg = JSON.parse(await readFile(path.join(api, 'package.json'), 'utf8'))
  if (
    pkg.name !== (fullstack ? 'api' : projectName) ||
    !pkg.scripts?.test ||
    !pkg.scripts?.['test:e2e']
  )
    throw new Error(
      'The official Nest starter did not produce the expected project and test scripts.',
    )
  if (fullstack) {
    // Both initializers run inside the staging directory. Only the workspace root owns Git and the lockfile.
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
          '--eslint',
          '--use-npm',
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
    await configureFullstack(
      stage,
      projectName,
      pkg,
      npm(['view', 'turbo@latest', 'version'], true).trim(),
      npm(['--version'], true).trim(),
      sessions,
    )
    if (git) execFileSync('git', ['init', '--quiet'], { cwd: stage })
  } else {
    pkg.betterNest = 'agent-first'
    await writeFile(
      path.join(stage, 'package.json'),
      JSON.stringify(pkg, null, 2) + '\n',
    )
  }
  await appendFile(
    path.join(stage, '.gitignore'),
    (fullstack ? '\n.next/\n.turbo/' : '') +
      '\nnode_modules/\ndist/\n.env\n.env.*\n!.env.example\n*.tsbuildinfo\n',
  )
  await writeFile(
    path.join(stage, 'README.md'),
    quickstart(projectName, fullstack, sessions),
  )
  await writeProjectMcp(stage, client, servers)
  await rename(stage, target)
  return version
}
