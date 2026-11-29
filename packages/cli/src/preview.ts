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
import { isDeepStrictEqual } from 'node:util'
import { isCancel, note, select, text } from '@clack/prompts'
import { Command, Option } from 'commander'
import { documentationServers } from './agent-tools'
import { scaffoldNest } from './nest-scaffold'

import { httpOptions } from './http-adapters'

const assets = path.resolve(__dirname, '../agent')
const setupOptions = [
  { value: 'standalone', label: 'Standalone Nest API' },
  { value: 'fullstack', label: 'Full-stack Turborepo (Nest + Next.js)' },
]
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
      'Create an agent handoff for a standalone API or full-stack Turborepo',
    )
    .argument('[projectName]')
    .addOption(
      new Option('--setup <setup>').choices(setupOptions.map((o) => o.value)),
    )
    .addOption(
      new Option('--http <adapter>').choices(httpOptions.map((o) => o.value)),
    )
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
  const stack = JSON.parse(
    await readFile(path.join(assets, 'standalone.json'), 'utf8'),
  )
  const options = cli.opts()
  if (!options.yes && !process.stdin.isTTY)
    throw new Error('Use --yes for noninteractive generation.')
  let projectName: string = cli.args[0] ?? 'my-nest-app'
  let setup: string = options.setup ?? 'standalone'
  let http: string = options.http ?? stack.http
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
    if (!options.yes && !options.setup)
      setup = answer(
        await select({
          message: 'Project setup',
          options: setupOptions,
          initialValue: setup,
        }),
      )
    if (!options.yes && !options.http)
      http = answer(
        await select({
          message: 'HTTP adapter',
          options: httpOptions,
          initialValue: http,
        }),
      )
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
          setupOptions.find((o) => o.value === setup)!.label,
          http,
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
    if (
      !cli.args[0] ||
      !options.setup ||
      !options.http ||
      !options.auth ||
      !options.agent
    )
      actions.push({ value: 'edit', label: 'Edit choices' })
    actions.push({ value: 'cancel', label: 'Cancel' })
    const action = answer(
      await select({ message: 'Continue?', options: actions }),
    )
    if (action === 'build') break
    if (action === 'cancel') return
  }

  const fullstack = setup === 'fullstack'
  const config = {
    recipeVersion: fullstack ? 5 : 4,
    projectName,
    ...stack,
    ...(fullstack ? { arch: 'monorepo', frontend: 'next' } : {}),
    http,
    auth,
    git: options.git,
    install: options.install,
  }
  const target = path.resolve(projectName)
  const handoff = path.resolve(`.better-nest-${projectName}`)
  const recipes = ['build', http, stack.db + '-' + stack.orm]
  if (fullstack) recipes.unshift('fullstack')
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
        `A handoff already exists at ${handoff}. Run bn resume ${projectName} to continue.`,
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
      path.join(assets, 'standalone.json'),
      path.join(handoff, 'standalone.json'),
    )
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
      fullstack,
    )
    console.log(`Scaffolded ${projectName} with @nestjs/cli@${version}.`)
  } catch (error) {
    await rm(handoff, { recursive: true, force: true })
    throw error
  }
  return continueBuild(
    target,
    handoff,
    agent,
    auth,
    options.install,
    config.recipeVersion,
  )
}

export async function resume(args: string[]) {
  const cli = new Command('bn resume')
    .description('Continue an existing preview from its parent directory')
    .argument('<projectName>')
    .addOption(
      new Option('--agent <agent>')
        .choices(agentOptions.map((o) => o.value))
        .default('codex'),
    )
    .parse(args, { from: 'user' })
  const [projectName] = cli.args
  const nameError = validateName(projectName)
  if (nameError) throw new Error(nameError)
  const target = path.resolve(projectName)
  const handoff = path.resolve(`.better-nest-${projectName}`)
  const manifest = async (dir: string) =>
    JSON.parse(await readFile(path.join(dir, 'better-nest.json'), 'utf8'))
  const [saved, current] = await Promise.all([
    manifest(handoff),
    manifest(target),
  ])
  if (
    saved.projectName !== projectName ||
    ![1, 2, 3, 4, 5].includes(saved.recipeVersion) ||
    !authOptions.some((o) => o.value === saved.auth) ||
    typeof saved.install !== 'boolean' ||
    !Object.keys(saved).every((key) =>
      isDeepStrictEqual(saved[key], current[key]),
    )
  ) {
    throw new Error('The project does not match its saved Better Nest handoff.')
  }
  await readFile(path.join(handoff, 'BUILD.md'), 'utf8')
  return continueBuild(
    target,
    handoff,
    cli.opts().agent,
    saved.auth,
    saved.install,
    saved.recipeVersion,
    true,
  )
}

async function continueBuild(
  target: string,
  handoff: string,
  agent: string,
  auth: string,
  install: boolean,
  recipeVersion: number,
  resuming = false,
) {
  const prompt = [
    `Read ${JSON.stringify(path.join(handoff, 'BUILD.md'))} and carry out the confirmed Better Nest build in this directory.`,
    ...(resuming
      ? [
          'Resume in place. Inspect the existing files, dependencies and lockfile to identify unfinished steps. Preserve local edits and the existing .env, including its credentials. Do not scaffold again.',
        ]
      : []),
  ].join(' ')
  console.log(`Project: ${target}\nAgent instructions: ${prompt}`)
  if (agent === 'codex') {
    const launchArgs: string[] = []
    const servers = await documentationServers(auth, recipeVersion >= 4)
    for (const [id, { url }] of Object.entries(servers))
      launchArgs.push('-c', 'mcp_servers.' + id + '.url=' + JSON.stringify(url))
    const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY)
    if (!interactive) launchArgs.push('exec', '--skip-git-repo-check')
    const result = spawnSync('codex', [...launchArgs, prompt], {
      cwd: target,
      stdio: [interactive ? 'inherit' : 'ignore', 'inherit', 'inherit'],
    })
    if (result.error || result.status !== 0)
      throw new Error(
        `Codex did not finish. From the parent directory, run bn resume ${path.basename(target)} to continue with the saved choices.`,
      )
    if (install) return runVerifier(target)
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
