import { spawnSync } from 'node:child_process'
import {
  copyFile,
  lstat,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { isCancel, note, select, text } from '@clack/prompts'
import { Command, Option } from 'commander'
import { scaffoldNest } from './nest-scaffold'

const assets = path.resolve(__dirname, '../agent')
const stack = {
  arch: 'standalone',
  frontend: 'none',
  http: 'fastify',
  api: 'none',
  db: 'postgres',
  orm: 'drizzle',
  validation: 'zod',
  pm: 'npm',
  docs: 'none',
  addons: [],
}
const authOptions = [
  { value: 'better-auth', label: 'Better Auth (email and password)' },
  { value: 'none', label: 'None' },
]
const agentOptions = [
  { value: 'codex', label: 'Open Codex CLI' },
  { value: 'manual', label: 'Save instructions for my agent' },
]

function answer<T>(value: T | symbol): T {
  if (isCancel(value)) throw new Error('Preview cancelled.')
  return value as T
}

function validateName(name: string) {
  if (!/^[a-z0-9][a-z0-9_-]{0,100}$/.test(name))
    return 'Use a lowercase project name containing letters, digits, hyphens, or underscores.'
}

export async function preview(args: string[]) {
  const cli = new Command('bn preview')
    .description(
      'Create an agent handoff for the standalone NestJS, Fastify and PostgreSQL stack',
    )
    .argument('[projectName]')
    .addOption(
      new Option('--auth <auth>').choices(authOptions.map((o) => o.value)),
    )
    .addOption(
      new Option('--agent <agent>').choices(agentOptions.map((o) => o.value)),
    )
    .option('--no-git', 'Skip Git initialization')
    .option(
      '--no-install',
      'Generate files and leave installation and checks pending',
    )
    .option(
      '-y, --yes',
      'Accept defaults and skip prompts (manual handoff by default)',
    )
    .parse(args, { from: 'user' })
  const options = cli.opts()
  if (!options.yes && !process.stdin.isTTY)
    throw new Error('Use --yes for noninteractive generation.')
  let projectName: string = cli.args[0] ?? 'my-nest-app'
  let auth: string = options.auth ?? 'better-auth'
  let agent: string = options.agent ?? (options.yes ? 'manual' : 'codex')
  for (;;) {
    if (!options.yes && !cli.args[0])
      projectName = answer(
        await text({
          message: 'Project name',
          defaultValue: projectName,
          initialValue: projectName,
          validate: (value) => validateName(value ?? ''),
        }),
      )
    const nameError = validateName(projectName)
    if (nameError) throw new Error(nameError)
    if (!options.yes && !options.auth)
      auth = answer(
        await select({
          message: 'Authentication',
          options: authOptions,
          initialValue: auth,
        }),
      )
    if (!options.yes && !options.agent)
      agent = answer(
        await select({
          message: 'Build with',
          options: agentOptions,
          initialValue: agent,
        }),
      )
    if (options.yes) break
    note(
      [
        projectName,
        [
          stack.arch,
          stack.http,
          stack.api === 'none' ? 'REST' : stack.api,
          stack.validation,
          stack.db + ' + ' + stack.orm,
          stack.pm,
        ].join(' · '),
        `Auth: ${auth} · Agent: ${agent} · Git: ${options.git} · Install: ${options.install}`,
      ].join('\n'),
      'Review your choices',
    )
    const actions = [{ value: 'build', label: 'Build project' }]
    if (!cli.args[0] || !options.auth || !options.agent)
      actions.push({ value: 'edit', label: 'Edit choices' })
    actions.push({ value: 'cancel', label: 'Cancel' })
    const action = answer(
      await select({ message: 'Continue?', options: actions }),
    )
    if (action === 'build') break
    if (action === 'cancel') return
  }

  const config = {
    recipeVersion: 3,
    projectName,
    ...stack,
    auth,
    git: options.git,
    install: options.install,
  }
  const target = path.resolve(projectName)
  const handoff = path.resolve(`.better-nest-${projectName}`)
  const recipes = ['build', stack.http, stack.db + '-' + stack.orm]
  if (auth === 'better-auth') recipes.push('better-auth')
  const instructions = await Promise.all(
    recipes.map((id) =>
      readFile(path.join(assets, 'recipes', id + '.md'), 'utf8'),
    ),
  )
  const sources: Record<string, Record<string, string>> = JSON.parse(
    await readFile(path.join(assets, 'sources.json'), 'utf8'),
  )
  const references = recipes.flatMap((id) =>
    Object.entries(sources[id]).map(([label, url]) => `- ${label}: ${url}`),
  )
  const verifyScript = path.join(handoff, 'verify.mjs')
  const guide = [
    '# Better Nest build plan',
    `Project directory: ${JSON.stringify(target)}`,
    'The official Nest CLI has already created this project and better-nest.json contains the confirmed settings.',
    ...instructions,
    ...(auth === 'none'
      ? [
          'Authentication is disabled. Omit the auth feature, its packages, schema, exports, environment settings and /me route.',
        ]
      : []),
    '## Framework documentation and integration maintainers',
    references.join('\n'),
    `From the generated project, run bn verify or invoke Node with this verifier file as its argument: ${JSON.stringify(verifyScript)}.`,
  ].join('\n\n')

  // Reserve the handoff before touching the target. A retry must preserve an earlier plan.
  await mkdir(handoff).catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'EEXIST')
      throw new Error(
        `A handoff already exists at ${handoff}. Resume using its BUILD.md.`,
      )
    throw err
  })
  try {
    const existing = await lstat(target).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err
    })
    if (existing && (!existing.isDirectory() || (await readdir(target)).length))
      throw new Error(`Choose an empty project directory: ${target}`)
    await writeFile(
      path.join(handoff, 'better-nest.json'),
      JSON.stringify(config, null, 2) + '\n',
    )
    await copyFile(path.join(assets, 'verify.mjs'), verifyScript)
    await copyFile(
      path.join(assets, 'check-layout.mjs'),
      path.join(handoff, 'check-layout.mjs'),
    )
    await writeFile(path.join(handoff, 'BUILD.md'), guide)
    const version = await scaffoldNest(
      handoff,
      target,
      projectName,
      options.git,
      auth === 'better-auth' ? sources[auth]['Official skills'] : undefined,
    )
    console.log(`Scaffolded ${projectName} with @nestjs/cli@${version}.`)
  } catch (error) {
    await rm(handoff, { recursive: true, force: true })
    throw error
  }
  const prompt = `Read ${JSON.stringify(path.join(handoff, 'BUILD.md'))} and carry out the confirmed Better Nest build in this directory.`
  console.log(`Project: ${target}\nAgent instructions: ${prompt}`)
  if (agent === 'codex') {
    const launchArgs: string[] = []
    if (auth === 'better-auth') {
      launchArgs.push(
        '-c',
        'mcp_servers.better_auth_docs.url=' +
          JSON.stringify(sources['better-auth']['Documentation MCP']),
      )
    }
    const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY)
    if (!interactive) launchArgs.push('exec', '--skip-git-repo-check')
    const result = spawnSync('codex', [...launchArgs, prompt], {
      cwd: target,
      stdio: [interactive ? 'inherit' : 'ignore', 'inherit', 'inherit'],
    })
    if (result.error || result.status !== 0)
      throw new Error(
        'Codex did not finish. Open your agent in the project directory and give it the instructions printed above.',
      )
    if (options.install) return runVerifier(target)
    await readFile(path.join(target, 'package-lock.json'))
    console.log('Dependencies and runtime checks are pending (--no-install).')
  }
}

export function verify(args: string[]) {
  new Command('bn verify')
    .description(
      'Build and smoke-test the current preview project using disposable PostgreSQL',
    )
    .parse(args, { from: 'user' })
  runVerifier(process.cwd())
}

function runVerifier(cwd: string) {
  const result = spawnSync(
    process.execPath,
    [path.join(assets, 'verify.mjs')],
    { cwd, stdio: 'inherit' },
  )
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
