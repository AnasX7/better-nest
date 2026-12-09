import { version } from '../package.json'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  rename,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { isDeepStrictEqual } from 'node:util'
import { isCancel, note, select, text } from '@clack/prompts'
import { Command, Option } from 'commander'
import {
  documentationServers,
  mcpFiles,
  projectServers,
  type Client,
  type Servers,
} from './agent-tools'
import { scaffoldNest, type ScaffoldSettings } from './nest-scaffold'
import { checkInterruptedOwner, withScaffoldOwner } from './scaffold-owner'

import {
  apiScript,
  frozenInstall,
  lockfileFor,
} from '../agent/package-manager.mjs'
import { scaffoldFrontend } from './frontend-only'
import { scaffoldFixed } from './fixed'
import { httpOptions } from './http-adapters'

const assets = path.resolve(__dirname, '../agent')
const setupOptions = [
  { value: 'standalone', label: 'API only (NestJS)' },
  { value: 'fullstack', label: 'API + frontend' },
  { value: 'frontend-only', label: 'Frontend only' },
]
const frontendOptions = [
  { value: 'next', label: 'Next.js App Router' },
  { value: 'tanstack-start', label: 'TanStack Start' },
]
const yesNoOptions = [
  { value: 'no', label: 'No' },
  { value: 'yes', label: 'Yes' },
]
const authPluginDefaults = {
  default: 'no',
  when: { auth: 'better-auth' },
  options: yesNoOptions,
}
const bearerField = {
  ...authPluginDefaults,
  message: 'Enable bearer-token authentication?',
}
const adminField = {
  ...authPluginDefaults,
  message: 'Enable user administration?',
}
const organizationField = {
  ...authPluginDefaults,
  message: 'Enable organizations and memberships?',
}
const jwtField = {
  ...authPluginDefaults,
  message: 'Issue signed JWTs for other services?',
}
const cookieSharingField = {
  ...authPluginDefaults,
  message: 'Share sign-in across subdomains?',
}
const hooksField = {
  message: 'Run lint and formatting on staged files before each commit?',
  default: 'no',
  when: { git: true },
  options: yesNoOptions,
}
const dockerField = {
  message: 'Include application Dockerfiles and Compose?',
  default: 'no',
  options: yesNoOptions,
}
const postsField = {
  message: 'Include a shared Posts CRUD example?',
  default: 'no',
  when: { db: 'postgres' },
  options: yesNoOptions,
}
const ormOptions = [
  { value: 'drizzle', label: 'Drizzle' },
  { value: 'prisma', label: 'Prisma ORM 7' },
]
const authOptions = [
  { value: 'better-auth', label: 'Better Auth (email and password)' },
  { value: 'none', label: 'None' },
]
const agentOptions: { value: Client; label: string }[] = [
  { value: 'codex', label: 'Codex' },
  { value: 'claude', label: 'Claude Code' },
  { value: 'cursor', label: 'Cursor' },
  { value: 'other', label: 'Other agent' },
]
const agentValues = [...agentOptions.map((option) => option.value), 'manual']

interface ToolChoice {
  message: string
  default: string
  options: Record<
    string,
    {
      label: string
      url?: string
      instruction: string
      dockerInstruction?: string
    }
  >
}

async function toolingChoices(): Promise<Record<string, ToolChoice>> {
  return JSON.parse(await readFile(path.join(assets, 'tooling.json'), 'utf8'))
}

function activeClient(): Client | undefined {
  const clients = [
    process.env.CODEX_THREAD_ID && 'codex',
    process.env.CLAUDECODE === '1' && 'claude',
    process.env.CURSOR_AGENT === '1' && 'cursor',
  ].filter(Boolean)
  if (clients.length === 1) return clients[0] as Client
}

function answer<T>(value: T | symbol): T {
  if (isCancel(value)) throw new Error('Preview cancelled.')
  return value as T
}

function validateName(name: string) {
  if (!/^[a-z0-9][a-z0-9_-]{0,100}$/.test(name))
    return 'Use a lowercase project name containing letters, digits, hyphens, or underscores.'
}

function projectLocation(name: string) {
  return `Project directory relative to this guide: ../${name}`
}

function freshPreviewHint(handoff: string, projectName: string) {
  return `For a fresh project with the same name, move the saved handoff at ${handoff} to a backup location and run bn preview ${projectName} again.`
}

function verifyInstructions(name: string) {
  return `From the project root run \`bn verify\` or \`node ../.better-nest-${name}/verify.mjs\`.`
}

// Repair generated paths in older guides without rewriting project notes.
async function relocateGuide(handoff: string, name: string) {
  const file = path.join(handoff, 'BUILD.md')
  const guide = await readFile(file, 'utf8')
  const match = /^Project directory: ("(?:\\.|[^"\\])*")$/m.exec(guide)
  if (!match) return
  const original: string = JSON.parse(match[1])
  const paths = path.posix.isAbsolute(original) ? path.posix : path.win32
  if (!paths.isAbsolute(original) || paths.basename(original) !== name) return
  const originalHandoff = paths.join(
    paths.dirname(original),
    '.better-nest-' + name,
  )
  const verifier = paths.join(originalHandoff, 'verify.mjs')
  const settings = paths.join(originalHandoff, 'better-nest.json')
  const oldInstructions = `From the generated project, run bn verify or invoke Node with this verifier file as its argument: ${JSON.stringify(verifier)}.`
  const updated = guide
    .replace(match[0], projectLocation(name))
    .replace(
      `Copy the confirmed settings from ${JSON.stringify(settings)} into the project after running the generator.`,
      'Copy the confirmed settings from better-nest.json beside this guide into the project after running the generator.',
    )
    .replace(oldInstructions, verifyInstructions(name))
  const staging = await mkdtemp(path.join(handoff, 'guide-'))
  try {
    const replacement = path.join(staging, 'BUILD.md')
    await writeFile(replacement, updated)
    await rename(replacement, file)
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

async function statIfPresent(file: string) {
  return lstat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
  })
}

async function emptyTarget(target: string) {
  const stat = await statIfPresent(target)
  return !stat || (stat.isDirectory() && (await readdir(target)).length === 0)
}

function setupPaths(projectName: string, parent = process.cwd()) {
  return {
    target: path.resolve(parent, projectName),
    local: path.resolve(parent, projectName, '.better-nest'),
    pending: path.resolve(parent, '.better-nest.setup.' + projectName),
    legacy: path.resolve(parent, '.better-nest-' + projectName),
  }
}

// A split project has only repository-local handoffs, so either repository can move independently.
async function pairedHandoffs(target: string) {
  const names = [path.basename(target) + '-api', path.basename(target) + '-web']
  const pending: string[] = []
  for (const name of names) {
    const manifest = path.join(target, name, '.better-nest/better-nest.json')
    if (!(await statIfPresent(manifest))) continue
    const saved = JSON.parse(await readFile(manifest, 'utf8'))
    if (saved.paired === true && saved.projectName === name) pending.push(name)
  }
  return pending
}

async function hasUnfinishedSetup(projectName: string) {
  const { target, local, pending, legacy } = setupPaths(projectName)
  if ((await pairedHandoffs(target)).length) return true
  if ((await statIfPresent(local)) || (await statIfPresent(pending)))
    return true
  // Finished legacy handoffs can contain personal notes. Leave them in place.
  if (!(await statIfPresent(legacy))?.isDirectory()) return false
  const entries = await readdir(legacy, { withFileTypes: true })
  return entries.some(
    (entry) =>
      entry.isDirectory() &&
      /^(?:stage-[a-f0-9-]{36}|nest-[a-zA-Z0-9]{6})$/.test(entry.name),
  )
}

async function recoverScaffold(
  handoff: string,
  target: string,
  saved: ScaffoldSettings,
) {
  if (!(await emptyTarget(target)))
    throw new Error(
      `The project is incomplete and contains files. Preserve them before retrying: ${target}`,
    )
  const entries = await readdir(handoff, { withFileTypes: true })
  const stage = entries.find(
    (entry) => entry.isDirectory() && /^stage-[a-f0-9-]{36}$/.test(entry.name),
  )
  // Older handoffs kept the unfinished official starter in nest-XXXXXX.
  const previous =
    stage ??
    entries.find(
      (entry) =>
        entry.isDirectory() && /^nest-[a-zA-Z0-9]{6}$/.test(entry.name),
    )
  if (!previous)
    throw new Error(
      'No interrupted scaffold was found in the saved handoff. ' +
        freshPreviewHint(handoff, saved.projectName),
    )
  if (stage) await checkInterruptedOwner(stage.name)
  await withScaffoldOwner(async (name) => {
    const staging = path.join(handoff, name)
    // A single recovery attempt can claim this particular abandoned stage.
    await rename(path.join(handoff, previous.name), staging)
    await scaffoldNest(staging, target, saved)
    await rm(staging, { recursive: true, force: true })
  })
}

async function askChoice(
  field: { message: string; options: { label: string; value: string }[] },
  initialValue: string,
) {
  return answer(
    await select({
      message: field.message,
      options: field.options,
      initialValue,
    }),
  )
}

export async function preview(
  args: string[],
  defaultMode: 'fixed' | 'agent' = 'agent',
) {
  const tooling = await toolingChoices()
  const stack = JSON.parse(
    await readFile(path.join(assets, 'standalone.json'), 'utf8'),
  )
  const projectNameDefault = 'my-nest-app'
  const questions = {
    setup: {
      message: 'What do you want to build?',
      default: 'standalone',
      options: setupOptions,
    },
    layout: {
      message: 'How should the API and frontend be organized?',
      default: 'turborepo',
      when: { setup: 'fullstack' },
      options: [
        { value: 'separate', label: 'Separate Git repositories' },
        { value: 'turborepo', label: 'Turborepo monorepo' },
      ],
    },
    frontend: {
      message: 'Web framework',
      default: 'next',
      options: frontendOptions,
      when: { setup: ['fullstack', 'frontend-only'] },
    },
    http: {
      when: { setup: ['standalone', 'fullstack'] },
      message: 'HTTP adapter',
      default: stack.http as string,
      options: httpOptions,
    },
    db: {
      when: { setup: ['standalone', 'fullstack'] },
      message: 'Database',
      default: stack.db as string,
      options: [
        { value: 'postgres', label: 'PostgreSQL' },
        { value: 'none', label: 'No database' },
      ],
    },
    orm: {
      when: { db: 'postgres' },
      message: 'PostgreSQL ORM',
      default: stack.orm as string,
      options: ormOptions,
    },
    auth: {
      when: { db: 'postgres' },
      message: 'Authentication',
      default: 'better-auth',
      options: authOptions,
    },
  }
  const toolFields = Object.fromEntries(
    Object.entries(tooling).map(([key, choice]) => [
      key,
      {
        ...(['docs', 'validation'].includes(key)
          ? { when: { setup: ['standalone', 'fullstack'] } }
          : {}),
        message: choice.message,
        default: choice.default,
        options: Object.entries(choice.options).map(([value, { label }]) => ({
          value,
          label,
        })),
      },
    ]),
  )
  const fields = { ...questions, ...toolFields }
  const cli = new Command(defaultMode === 'fixed' ? 'bn new' : 'bn preview')
    .description(
      'Create an API, a frontend, or both in separate repositories or a Turborepo. Use bn skill install codex to install the Codex skill.',
    )
    .addHelpText(
      'after',
      '\nCommands: bn skill install codex, bn resume <name>, bn verify, bn legacy <name>',
    )
    .argument('[projectName]')
    .version(version)
    .addOption(
      new Option('--mode <mode>', 'Use bundled templates or an agent')
        .choices(['fixed', 'agent'])
        .default(defaultMode),
    )
    .option(
      '--choices-json',
      'Print the preview choices and defaults, then exit',
    )
    .addOption(new Option('--agent <agent>').choices(agentValues))
    .option(
      '--full-verify',
      'Run the clean-install and full test suite during setup',
    )
    .option('--handoff', 'Prepare the selected client without launching it')
    .option('--no-git', 'Skip Git initialization')
    .option(
      '--no-install',
      'Generate files and leave installation and checks pending',
    )
    .option('-y, --yes', 'Accept defaults and skip prompts')
  if (defaultMode === 'fixed')
    cli.addHelpText(
      'before',
      'Scaffold a project:\n  bn new my-app\n  better-nest new my-app  (full command)\n  bn my-app               (shortcut)\n',
    )
  for (const [key, choice] of Object.entries(fields))
    cli.addOption(
      new Option('--' + key + ' <choice>', choice.message).choices(
        choice.options.map((option) => option.value),
      ),
    )
  cli.addOption(
    new Option(
      '--posts <choice>',
      postsField.message + ' (PostgreSQL)',
    ).choices(postsField.options.map((o) => o.value)),
  )
  cli.addOption(
    new Option('--docker <choice>', dockerField.message).choices(
      yesNoOptions.map((o) => o.value),
    ),
  )
  cli.addOption(
    new Option('--hooks <choice>', hooksField.message).choices(
      yesNoOptions.map((o) => o.value),
    ),
  )
  const authPlugins = {
    bearer: bearerField,
    admin: adminField,
    jwt: jwtField,
    organization: organizationField,
  }
  for (const [name, field] of Object.entries(authPlugins))
    cli.addOption(
      new Option(
        '--' + name + ' <choice>',
        field.message + ' (Better Auth)',
      ).choices(field.options.map((o) => o.value)),
    )
  cli.addOption(
    new Option(
      '--cross-subdomain-cookies <choice>',
      cookieSharingField.message + ' (Better Auth)',
    ).choices(yesNoOptions.map((o) => o.value)),
  )
  cli.parse(args, { from: 'user' })
  const options = cli.opts()
  const fixed = options.mode === 'fixed'
  if (!options.git && options.hooks === 'yes')
    throw new Error(
      '--hooks yes requires Git. Remove --no-git to enable hooks.',
    )
  if (fixed && (options.handoff || options.fullVerify))
    throw new Error('--handoff and --full-verify require --mode agent.')
  if (options.choicesJson) {
    console.log(
      JSON.stringify(
        {
          projectName: { default: projectNameDefault },
          fields: {
            ...fields,
            posts: postsField,
            docker: dockerField,
            ...(options.git ? { hooks: hooksField } : {}),
            ...authPlugins,
            'cross-subdomain-cookies': cookieSharingField,
          },
          agent: { options: agentOptions },
          flags: {
            git: { default: true, disable: '--no-git' },
            install: { default: true, disable: '--no-install' },
            ...(fixed
              ? {}
              : {
                  fullVerify: {
                    enable: '--full-verify',
                    defaultFor: 'fullstack',
                  },
                }),
          },
        },
        null,
        2,
      ),
    )
    return
  }
  if (!options.yes && !process.stdin.isTTY)
    throw new Error('Use --yes for noninteractive generation.')
  let projectName: string = cli.args[0] ?? projectNameDefault
  let setup: string =
    options.setup ??
    (options.layout || options.frontend ? 'fullstack' : fields.setup.default)
  let layout: string = options.layout ?? fields.layout.default
  let frontend: string = options.frontend ?? fields.frontend.default
  let http: string = options.http ?? fields.http.default
  let db: string = options.db ?? fields.db.default
  let orm: string = options.orm ?? fields.orm.default
  let auth: string = options.auth ?? fields.auth.default
  const selected: Record<string, string> = {}
  for (const [key, choice] of Object.entries(tooling))
    selected[key] = options[key] ?? choice.default
  let crossSubdomainCookies: string =
    options.crossSubdomainCookies ?? cookieSharingField.default
  let organization: string = options.organization ?? organizationField.default
  let jwt: string = options.jwt ?? jwtField.default
  let admin: string = options.admin ?? adminField.default
  let bearer: string = options.bearer ?? bearerField.default
  let hooks: string = options.hooks ?? hooksField.default
  let docker: string = options.docker ?? dockerField.default
  let posts: string = options.posts ?? postsField.default
  const detected = activeClient()
  let agent: Client =
    options.agent === 'manual'
      ? 'other'
      : (options.agent ?? detected ?? (options.yes ? 'other' : 'codex'))
  let servers: Servers
  let mcpSummary: string
  let askedAgent = false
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
    if (await hasUnfinishedSetup(projectName)) {
      if (options.yes || fixed)
        throw new Error(
          `Setup already exists for ${projectName}. Run bn resume ${projectName} to continue.`,
        )
      const action = answer(
        await select({
          message: `There is unfinished setup for ${projectName}.`,
          options: [
            { value: 'resume', label: 'Continue saved setup' },
            { value: 'cancel', label: 'Cancel' },
          ],
        }),
      )
      if (action === 'resume')
        return resume([
          projectName,
          ...(options.handoff ? ['--handoff'] : []),
          ...(options.agent ? ['--agent', options.agent] : []),
        ])
      return
    }
    if (!(await emptyTarget(path.resolve(projectName))))
      throw new Error(
        `Choose an empty project directory: ${path.resolve(projectName)}`,
      )
    if (!options.yes && !options.agent && !detected && !askedAgent)
      agent = answer(
        await select({
          message: fixed
            ? 'Which client should receive the project MCP configuration?'
            : 'Which agent will you use for this project?',
          options: agentOptions,
          initialValue: agent,
        }),
      )

    askedAgent = true
    if (!options.yes && !options.setup && !options.frontend && !options.layout)
      setup = await askChoice(fields.setup, setup)
    if (options.layout && setup !== 'fullstack')
      throw new Error('--layout requires both apps (--setup fullstack).')
    if (setup === 'fullstack' && !options.yes && !options.layout)
      layout = await askChoice(fields.layout, layout)
    if (options.frontend && setup === 'standalone')
      throw new Error('--frontend requires a web setup.')
    if (setup !== 'standalone' && !options.yes && !options.frontend)
      frontend = await askChoice(fields.frontend, frontend)
    const webOnly = setup === 'frontend-only'
    if (webOnly) {
      for (const key of [
        'http',
        'db',
        'orm',
        'auth',
        'posts',
        'validation',
        'docs',
        ...Object.keys(authPlugins),
        'crossSubdomainCookies',
      ])
        if (options[key] !== undefined)
          throw new Error(
            'Frontend-only setup does not accept the ' + key + ' option.',
          )
    } else {
      if (!options.yes && !options.http)
        http = await askChoice(fields.http, http)
      if (!options.yes && !options.db) db = await askChoice(fields.db, db)
      if (db === 'none') {
        if (options.posts === 'yes')
          throw new Error('Posts require PostgreSQL.')
        posts = 'no'
        if (options.orm || options.auth === 'better-auth')
          throw new Error('--orm and --auth better-auth require PostgreSQL.')
        orm = 'none'
        auth = 'none'
      } else {
        if (orm === 'none') {
          orm = options.orm ?? fields.orm.default
          auth = options.auth ?? fields.auth.default
        }
        if (!options.yes && !options.orm) orm = await askChoice(fields.orm, orm)
        if (!options.yes && !options.auth)
          auth = await askChoice(fields.auth, auth)
      }
    }
    for (const key of Object.keys(tooling)) {
      if (webOnly && ['docs', 'validation'].includes(key)) continue
      if (!options.yes && !options[key])
        selected[key] = await askChoice(toolFields[key], selected[key])
    }
    if (options.git && !options.yes && !options.hooks)
      hooks = await askChoice(hooksField, hooks)
    if (!options.yes && !options.docker)
      docker = await askChoice(dockerField, docker)
    if (!webOnly && db === 'postgres' && !options.yes && !options.posts)
      posts = await askChoice(postsField, posts)
    if (!webOnly) {
      if (auth !== 'better-auth') {
        if (options.bearer === 'yes')
          throw new Error('Bearer tokens require Better Auth.')
        if (options.admin === 'yes')
          throw new Error('User administration requires Better Auth.')
        if (options.organization === 'yes')
          throw new Error('Organizations require Better Auth.')
        organization = 'no'
        bearer = 'no'
        if (options.jwt === 'yes') throw new Error('JWTs require Better Auth.')
        admin = 'no'
        jwt = 'no'
        if (options.crossSubdomainCookies === 'yes')
          throw new Error('Cross-subdomain cookies require Better Auth.')
        crossSubdomainCookies = 'no'
      } else if (!options.yes) {
        if (!options.bearer) bearer = await askChoice(bearerField, bearer)
        if (!options.admin) admin = await askChoice(adminField, admin)
        if (!options.organization)
          organization = await askChoice(organizationField, organization)
        if (!options.jwt) jwt = await askChoice(jwtField, jwt)
        if (!options.crossSubdomainCookies)
          crossSubdomainCookies = await askChoice(
            cookieSharingField,
            crossSubdomainCookies,
          )
      }
    }
    servers = await projectServers(
      webOnly ? 'none' : auth,
      setup !== 'standalone' && frontend === 'next',
      !webOnly,
    )
    const destination =
      agent === 'other' ? 'BUILD.md (manual setup)' : mcpFiles[agent]
    const serverNames = Object.keys(servers)
      .map((id) => id.replaceAll('_', ' '))
      .join(', ')
    mcpSummary = !serverNames
      ? 'No project MCP servers for this selection.'
      : fixed && agent === 'other'
        ? 'No agent-specific MCP configuration.'
        : `MCP servers: ${serverNames} → ${destination}.${!webOnly && db === 'postgres' ? ' ' + (orm === 'prisma' ? 'Prisma' : 'Drizzle Kit') + ' MCP is conditional on the installed CLI.' : ''}`
    if (setup === 'fullstack' && layout === 'separate') {
      const folders = [projectName + '-api', projectName + '-web']
      mcpSummary += '\nIndependent repositories: ' + folders.join(' and ') + '.'
      if (agent !== 'other')
        mcpSummary +=
          ' Each client configuration is scoped to its own repository.'
    }
    if (options.yes) break
    note(
      [
        projectName,
        [
          setupOptions.find((o) => o.value === setup)!.label,
          ...(setup === 'fullstack'
            ? [fields.layout.options.find((o) => o.value === layout)!.label]
            : []),
          ...(setup !== 'standalone' ? [frontend] : []),
          ...(webOnly
            ? []
            : [
                http,
                stack.api === 'none' ? 'REST' : stack.api,
                selected.validation,
                db === 'none'
                  ? 'No database'
                  : db + ' + ' + ormOptions.find((o) => o.value === orm)!.label,
              ]),
          selected.pm,
          'oxlint + ' + selected.formatter,
          ...(webOnly ? [] : ['API docs: ' + selected.docs]),
          'Docker: ' + docker,
          ...(options.git ? ['Pre-commit checks: ' + hooks] : []),
          ...(!webOnly && db === 'postgres' ? ['Shared Posts: ' + posts] : []),
          ...(!webOnly && auth === 'better-auth'
            ? [
                'Bearer tokens: ' + bearer,
                'User administration: ' + admin,
                'JWT/JWKS: ' + jwt,
                'Organizations: ' + organization,
                'Cross-subdomain cookies: ' + crossSubdomainCookies,
              ]
            : []),
        ].join(' · '),
        `${webOnly ? '' : 'Auth: ' + auth + ' · '}Agent: ${agent} · Git: ${options.git} · Install: ${options.install}`,
        mcpSummary,
      ].join('\n'),
      'Review your choices',
    )
    const actions = [{ value: 'build', label: 'Build project' }]
    if (
      !cli.args[0] ||
      (!options.setup && !options.frontend && !options.layout) ||
      !options.http ||
      !options.db ||
      !options.docker ||
      (options.git && !options.hooks) ||
      (db === 'postgres' && !options.posts) ||
      (auth === 'better-auth' &&
        (!options.crossSubdomainCookies ||
          Object.keys(authPlugins).some((name) => !options[name]))) ||
      (db === 'postgres' && (!options.orm || !options.auth)) ||
      Object.keys(tooling).some((key) => !options[key]) ||
      (setup === 'fullstack' && !options.frontend)
    )
      actions.push({ value: 'edit', label: 'Edit choices' })
    actions.push({ value: 'cancel', label: 'Cancel' })
    const action = answer(
      await select({ message: 'Continue?', options: actions }),
    )
    if (action === 'build') break
    if (action === 'cancel') return
  }

  const paired = setup === 'fullstack' && layout === 'separate'
  const fullstack = setup === 'fullstack' && !paired
  const handoffOnly = Boolean(
    options.handoff || detected === agent || agent !== 'codex',
  )
  const launchSettings = {
    auth: setup === 'frontend-only' ? 'none' : auth,
    install: options.install,
    recipeVersion: 34,
    arch: setup,
  }
  const target = path.resolve(projectName)
  async function createWeb(directory: string, name: string) {
    const features = paired
      ? {
          sessions: auth === 'better-auth',
          bearer: bearer === 'yes',
          admin: admin === 'yes',
          jwt: jwt === 'yes',
          organization: organization === 'yes',
          posts: posts === 'yes',
          openapi: selected.docs !== 'none',
        }
      : undefined
    const config = {
      arch: 'frontend-only',
      recipeVersion: 34,
      setupId: randomUUID(),
      projectName: name,
      frontend,
      pm: selected.pm,
      formatter: selected.formatter,
      agent,
      mcpServers: await projectServers(
        paired ? auth : 'none',
        frontend === 'next',
        false,
      ),
      hooks,
      docker,
      git: options.git,
      install: options.install,
      fullVerify: Boolean(options.fullVerify),
      handoffOnly,
      ...(paired ? { paired: true, features } : {}),
    }
    await scaffoldFrontend(directory, config, fixed, features)
  }
  if (setup === 'frontend-only') {
    await createWeb(target, projectName)
  } else if (paired) {
    const stage = await mkdtemp(target + '.setup-')
    const api = projectName + '-api'
    const web = projectName + '-web'
    try {
      await createWeb(path.join(stage, web), web)
      await createApi(stage, api, await projectServers(auth, false))
      await rename(stage, target)
    } finally {
      await rm(stage, { recursive: true, force: true })
    }
    console.log(
      'Created separate projects at ' +
        path.join(target, api) +
        ' and ' +
        path.join(target, web) +
        '.',
    )
    if (!fixed)
      return continueBuild(
        target,
        path.join(target, api, '.better-nest'),
        !handoffOnly,
        launchSettings,
        false,
        path.join(target, web, '.better-nest'),
      )
    return
  } else await createApi(process.cwd(), projectName, servers)
  if (!fixed)
    return continueBuild(
      target,
      path.join(target, '.better-nest'),
      !handoffOnly,
      launchSettings,
    )

  async function createApi(
    parent: string,
    projectName: string,
    servers: Servers,
  ) {
    if (fixed) {
      return scaffoldFixed(path.join(parent, projectName), {
        paired,
        projectName,
        fullstack,
        frontend,
        posts: posts === 'yes',
        bearer: bearer === 'yes',
        admin: admin === 'yes',
        organization: organization === 'yes',
        jwt: jwt === 'yes',
        crossSubdomainCookies: crossSubdomainCookies === 'yes',
        docker: docker === 'yes',
        hooks: hooks === 'yes',
        http,
        orm,
        auth,
        agent,
        servers,
        pm: selected.pm,
        formatter: selected.formatter,
        validation: selected.validation,
        docs: selected.docs,
        git: options.git,
        install: options.install,
      })
    }
    const config = {
      agent,
      handoffOnly,
      mcpServers: servers,
      recipeVersion: 35,
      ...(paired ? { paired: true, layout } : {}),
      fullVerify: Boolean(options.fullVerify || fullstack),
      setupId: randomUUID(),
      projectName,
      ...stack,
      ...selected,
      db,
      orm,
      lint: 'oxlint',
      responses: 'native',
      posts,
      bearer,
      admin,
      jwt,
      organization,
      crossSubdomainCookies,
      docker,
      hooks,
      addons: [
        ...(selected.docs === 'none' ? [] : [selected.docs]),
        ...(posts === 'yes' ? ['posts'] : []),
        ...(bearer === 'yes' ? ['bearer'] : []),
        ...(admin === 'yes' ? ['admin'] : []),
        ...(jwt === 'yes' ? ['jwt'] : []),
        ...(organization === 'yes' ? ['organization'] : []),
        ...(crossSubdomainCookies === 'yes' ? ['cross-subdomain-cookies'] : []),
        ...(docker === 'yes' ? ['docker'] : []),
        ...(hooks === 'yes' ? ['hooks'] : []),
      ],
      ...(fullstack ? { arch: 'monorepo', frontend, layout } : {}),
      http,
      auth,
      git: options.git,
      install: options.install,
    }
    const { target, pending } = setupPaths(projectName, parent)
    const recipes = [
      'build',
      'api-defaults',
      http,
      db === 'none' ? 'no-database' : db + '-' + orm,
    ]
    if (posts === 'yes')
      recipes.push('posts', 'posts-' + orm, 'posts-' + selected.validation)
    if (selected.docs !== 'none') {
      recipes.push('openapi')
      if (auth === 'better-auth') recipes.push('better-auth-' + selected.docs)
    }
    if (fullstack) recipes.unshift('fullstack', frontend)
    if (auth === 'better-auth') {
      recipes.push('better-auth', 'better-auth-' + orm)
      if (bearer === 'yes') recipes.push('better-auth-bearer')
      if (admin === 'yes') recipes.push('better-auth-admin')
      if (organization === 'yes') recipes.push('better-auth-organization')
      if (jwt === 'yes') recipes.push('better-auth-jwt')
      if (crossSubdomainCookies === 'yes')
        recipes.push('better-auth-cross-subdomain-cookies')
      if (http === 'node') recipes.push('better-auth-node')
      if (fullstack) {
        recipes.push('better-auth-client', frontend + '-auth')
        if (admin === 'yes') recipes.push('better-auth-admin-client')
        if (jwt === 'yes') recipes.push('better-auth-jwt-client')
      }
    }
    if (hooks === 'yes') recipes.push('hooks')
    if (docker === 'yes') {
      recipes.push('docker')
      if (db === 'postgres') recipes.push('docker-postgres')
      if (fullstack) recipes.push('docker-workspace')
    }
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
    const guide = [
      '# Better Nest build plan',
      'Project directory relative to this guide: ..',
      'Read the confirmed settings in better-nest.json beside this BUILD.md. The official starters are already in the project directory.',
      `Agent: ${agent}. ${paired ? 'Configure the following API tools in this repository.' : mcpSummary}`,
      ...Object.entries(servers).map(
        ([id, server]) =>
          `- ${id}: ${'url' in server ? server.url : [server.command, ...server.args].join(' ')}`,
      ),
      ...(agent === 'other'
        ? [
            'Use these connection details with your client. Keep client configuration manual.',
          ]
        : []),
      '## Build order',
      '1. Resolve the latest compatible stable releases for the selected stack. Check their engines and peers. Reuse matching release-specific guidance below. For an unfamiliar integration, an agent with delegation support may ask one read-only subagent to check the maintainer docs while the primary agent implements independent files.',
      '2. The primary agent owns all edits. Group dependency changes into one development install at the root (lockfile only for --no-install), initialize the local environment and implement the selected recipes.',
      '3. Keep the unit and e2e tests in the project. Run the final verifier once and fix any failures it reports.',
      !options.install
        ? 'Runtime checks are deferred by --no-install.'
        : config.fullVerify
          ? 'Full verification uses a clean install and exercises the generated tests, production HTTP behavior and any selected database outage checks.'
          : 'Focused verification reuses installed dependencies, builds the API and exercises the selected HTTP behavior. Finish after that smoke test passes.',
      ...instructions.map((text) =>
        text.replaceAll('{{apiPort}}', fullstack || paired ? '3001' : '3000'),
      ),
      ...(paired && docker === 'yes'
        ? [
            'Name the default Compose network ' +
              projectName.replace(/-api$/, '') +
              '-apps. The separate web Compose project joins that existing network and resolves the api service by name.',
          ]
        : []),
      ...(paired
        ? [
            'This API has its own repository and a separately deployed web client. Default PORT to 3001 in env.validation.ts, .env.example and the README. Keep BETTER_AUTH_URL at the public web origin (http://localhost:3000) when auth is enabled. Publish the API on port 3001 if Docker is enabled. Keep client files, workspace dependencies and Turbo out of this repository.',
          ]
        : []),
      ...(hooks === 'no'
        ? [
            'Pre-commit checks are disabled. Omit Husky, lint-staged and their install hooks.',
          ]
        : []),
      ...(docker === 'yes'
        ? [
            `Use the root ${lockfileFor(selected.pm)} and \`${frozenInstall(selected.pm)}\` inside the build.`,
            'Compose services: ' +
              [
                'api',
                ...(fullstack ? ['web'] : []),
                ...(db === 'postgres' ? ['db', 'migrate'] : []),
              ].join(', ') +
              '.',
            ...(db === 'postgres'
              ? [
                  `Run \`${apiScript(selected.pm, fullstack, 'db:migrate')}\` from the project root in the migration target.`,
                ]
              : []),
            ...(orm === 'prisma'
              ? [
                  'Generate the Prisma client on the target platform before compiling the API. If the CLI validates env during generation, scope syntactically valid disposable values to that build command. Supply deployment credentials at runtime.',
                ]
              : []),
            ...(fullstack
              ? [
                  frontend === 'next'
                    ? 'Keep next start and its required .next, public and production dependency files. Supply API_ORIGIN=http://api:3001 at build time for Next rewrites and at runtime.'
                    : 'Copy the production Nitro .output directory and launch node .output/server/index.mjs. Supply API_ORIGIN=http://api:3001 to the web service at runtime.',
                ]
              : []),
            'Use `docker compose --env-file ' +
              (fullstack ? 'apps/api/.env' : '.env') +
              '` for the Compose quickstart after `' +
              apiScript(selected.pm, fullstack, 'env:init') +
              '`.',
          ]
        : [
            'Application Docker setup is disabled. Omit Dockerfiles, Compose files and .dockerignore.',
          ]),
      ...(posts === 'no'
        ? [
            'The sample Posts feature is disabled. Omit its routes, DTOs, database model and migrations.',
          ]
        : []),
      '## Confirmed tooling and add-ons',
      'Run package scripts and installs with the confirmed package manager. Make lint run Oxlint. Run the selected formatter from the project root after all generation, including documentation and configuration. Keep workspace scripts and staged formatting consistent with the root exclusions. The final verifier runs format:check and lint before the production build.',
      ...Object.entries(tooling).map(([key, choice]) => {
        const { label, url, instruction, dockerInstruction } =
          choice.options[selected[key]]
        return (
          [
            instruction,
            ...(docker === 'yes' && dockerInstruction
              ? [dockerInstruction]
              : []),
          ].join(' ') + (url ? ' [' + label + '](' + url + ')' : '')
        )
      }),
      '[Oxlint documentation](https://oxc.rs/docs/guide/usage/linter.html)',
      ...(auth === 'none'
        ? [
            'Authentication is disabled. Omit the auth feature, its packages, schema, exports, environment settings and /api/me route.',
          ]
        : []),
      '## Framework documentation and integration maintainers',
      references.join('\n'),
      'As the final setup step, run `node .better-nest/verify.mjs --finish` from the project root. This runs the one-time checks and removes the temporary .better-nest folder on success. With --no-install it checks the selected lockfile and reports runtime checks pending. Keep permanent instructions in the project README.',
    ].join('\n\n')

    const preparing = await mkdtemp(pending + '.prepare-')
    let published = false
    try {
      await writeFile(path.join(preparing, '.gitignore'), '*\n')
      await writeFile(
        path.join(preparing, 'better-nest.json'),
        JSON.stringify(config, null, 2) + '\n',
      )
      const require = createRequire(path.join(assets, 'verify.mjs'))
      await copyFile(
        require.resolve('smol-toml'),
        path.join(preparing, 'toml.cjs'),
      )
      await copyFile(
        path.join(assets, 'verify.mjs'),
        path.join(preparing, 'verify.mjs'),
      )
      await copyFile(
        path.join(assets, 'standalone.json'),
        path.join(preparing, 'standalone.json'),
      )
      await copyFile(
        path.join(assets, 'check-layout.mjs'),
        path.join(preparing, 'check-layout.mjs'),
      )
      await copyFile(
        path.join(assets, 'check-workspace.mjs'),
        path.join(preparing, 'check-workspace.mjs'),
      )
      await copyFile(
        path.join(assets, 'package-manager.mjs'),
        path.join(preparing, 'package-manager.mjs'),
      )
      await copyFile(
        path.join(assets, 'tooling.json'),
        path.join(preparing, 'tooling.json'),
      )
      if (fullstack)
        await copyFile(
          path.join(assets, 'check-web.mjs'),
          path.join(preparing, 'check-web.mjs'),
        )
      await writeFile(path.join(preparing, 'BUILD.md'), guide)
      await withScaffoldOwner(async (stageName) => {
        await mkdir(path.join(preparing, stageName))
        await rename(preparing, pending).catch(async (error) => {
          if (await statIfPresent(pending))
            throw new Error(
              `Setup already exists for ${projectName}. Run bn resume ${projectName} to continue.`,
            )
          throw error
        })
        published = true
        const staging = path.join(pending, stageName)
        const version = await scaffoldNest(staging, target, config)
        await rm(pending, { recursive: true, force: true })
        console.log(
          `Scaffolded ${projectName} with @nestjs/cli@${version}.\nAgent: ${agent} · ${mcpSummary}`,
        )
      })
    } catch (error) {
      await rm(published ? pending : preparing, {
        recursive: true,
        force: true,
      })
      throw error
    }
  }
}

export async function resume(args: string[]) {
  const cli = new Command('bn resume')
    .description('Continue an existing preview from its parent directory')
    .argument('<projectName>')
    .option('--handoff', 'Print the saved handoff without launching a client')
    .addOption(new Option('--agent <agent>').choices(agentValues))
    .parse(args, { from: 'user' })
  const [projectName] = cli.args
  const nameError = validateName(projectName)
  if (nameError) throw new Error(nameError)
  const parent = path.resolve(projectName)
  const pairs = await pairedHandoffs(parent)
  if (pairs.length) {
    const builds = await Promise.all(
      pairs.map((name) => loadResume(name, cli.opts(), parent)),
    )
    const [first, second] = builds
    return continueBuild(
      second ? parent : first.target,
      first.handoff,
      first.launch,
      first.saved,
      true,
      second?.handoff,
    )
  }
  const build = await loadResume(projectName, cli.opts(), process.cwd())
  return continueBuild(
    build.target,
    build.handoff,
    build.launch,
    build.saved,
    true,
  )
}

async function loadResume(
  projectName: string,
  options: { agent?: string; handoff?: boolean },
  parent: string,
) {
  const { target, local, pending, legacy } = setupPaths(projectName, parent)
  let handoff = (await statIfPresent(local))
    ? local
    : (await statIfPresent(pending))
      ? pending
      : legacy
  if (!(await statIfPresent(handoff)))
    throw new Error('No unfinished Better Nest setup for ' + projectName + '.')
  const manifest = async (dir: string) =>
    JSON.parse(await readFile(path.join(dir, 'better-nest.json'), 'utf8'))
  const saved = await manifest(handoff)
  const current = await manifest(target).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
    },
  )
  const pkgFile = path.join(target, 'package.json')
  const pkg =
    saved.agent &&
    (await statIfPresent(pkgFile)) &&
    JSON.parse(await readFile(pkgFile, 'utf8'))
  const tooling = await toolingChoices()
  if (saved.arch === 'frontend-only') {
    if (
      handoff !== local ||
      ![33, 34].includes(saved.recipeVersion) ||
      saved.projectName !== projectName ||
      !frontendOptions.some((o) => o.value === saved.frontend) ||
      !agentOptions.some((o) => o.value === saved.agent) ||
      !Object.hasOwn(tooling.pm.options, saved.pm) ||
      !Object.hasOwn(tooling.formatter.options, saved.formatter) ||
      pkg?.name !== projectName ||
      pkg.betterNest !== 'agent-first'
    )
      throw new Error(
        'The project does not match its saved Better Nest handoff.',
      )
  } else if (
    (saved.recipeVersion >= 14 &&
      (Object.entries(tooling).some(
        ([key, choice]) => !Object.hasOwn(choice.options, saved[key]),
      ) ||
        saved.lint !== 'oxlint' ||
        !isDeepStrictEqual(saved.addons, [
          ...(saved.docs === 'none' ? [] : [saved.docs]),
          ...(saved.recipeVersion >= 24 && saved.responses === 'standard'
            ? ['standard-responses']
            : []),
          ...(saved.recipeVersion >= 25 && saved.posts === 'yes'
            ? ['posts']
            : []),
          ...(saved.recipeVersion >= 26 && saved.bearer === 'yes'
            ? ['bearer']
            : []),
          ...(saved.recipeVersion >= 27 && saved.admin === 'yes'
            ? ['admin']
            : []),
          ...(saved.recipeVersion >= 28 && saved.jwt === 'yes' ? ['jwt'] : []),
          ...(saved.recipeVersion >= 33 && saved.organization === 'yes'
            ? ['organization']
            : []),
          ...(saved.recipeVersion >= 29 && saved.crossSubdomainCookies === 'yes'
            ? ['cross-subdomain-cookies']
            : []),
          ...(saved.recipeVersion >= 30 && saved.docker === 'yes'
            ? ['docker']
            : []),
          ...(saved.recipeVersion >= 31 && saved.hooks === 'yes'
            ? ['hooks']
            : []),
        ]))) ||
    (saved.recipeVersion >= 16 &&
      !(saved.db === 'postgres'
        ? ormOptions.some((o) => o.value === saved.orm)
        : saved.recipeVersion >= 21 &&
          saved.db === 'none' &&
          saved.orm === 'none' &&
          saved.auth === 'none')) ||
    (saved.recipeVersion >= 33 &&
      !(
        saved.organization === 'no' ||
        (saved.organization === 'yes' && saved.auth === 'better-auth')
      )) ||
    (saved.recipeVersion >= 31 &&
      !(
        saved.hooks === 'no' ||
        (saved.hooks === 'yes' && saved.git === true)
      )) ||
    (saved.recipeVersion >= 30 && !['yes', 'no'].includes(saved.docker)) ||
    (saved.recipeVersion >= 29 &&
      !(
        saved.crossSubdomainCookies === 'no' ||
        (saved.crossSubdomainCookies === 'yes' && saved.auth === 'better-auth')
      )) ||
    (saved.recipeVersion >= 28 &&
      !(
        saved.jwt === 'no' ||
        (saved.jwt === 'yes' && saved.auth === 'better-auth')
      )) ||
    (saved.recipeVersion >= 27 &&
      !(
        saved.admin === 'no' ||
        (saved.admin === 'yes' && saved.auth === 'better-auth')
      )) ||
    (saved.recipeVersion >= 26 &&
      !(
        saved.bearer === 'no' ||
        (saved.bearer === 'yes' && saved.auth === 'better-auth')
      )) ||
    (saved.recipeVersion >= 25 &&
      !(
        saved.posts === 'no' ||
        (saved.posts === 'yes' && saved.db === 'postgres')
      )) ||
    (saved.recipeVersion >= 24 &&
      !['native', 'standard'].includes(saved.responses)) ||
    (saved.recipeVersion >= 19 && typeof saved.fullVerify !== 'boolean') ||
    saved.projectName !== projectName ||
    ![
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
      22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35,
    ].includes(saved.recipeVersion) ||
    (saved.recipeVersion >= 10 &&
      (saved.arch === 'monorepo'
        ? !frontendOptions.some((option) => option.value === saved.frontend)
        : saved.arch !== 'standalone' || saved.frontend !== 'none')) ||
    !authOptions.some((o) => o.value === saved.auth) ||
    typeof saved.install !== 'boolean' ||
    (saved.agent &&
      (!agentOptions.some((o) => o.value === saved.agent) ||
        (pkg &&
          (pkg.name !== projectName || pkg.betterNest !== 'agent-first')))) ||
    (!saved.agent && !current) ||
    (current &&
      !Object.keys(saved).every((key) =>
        isDeepStrictEqual(saved[key], current[key]),
      ))
  ) {
    throw new Error('The project does not match its saved Better Nest handoff.')
  }
  if (
    saved.agent &&
    options.agent &&
    options.agent !== 'manual' &&
    options.agent !== saved.agent
  )
    throw new Error(
      `The saved project is configured for ${saved.agent}. Use --handoff to continue manually.`,
    )
  const agent = options.agent ?? saved.agent ?? 'codex'
  const launch =
    agent === 'codex' &&
    !options.handoff &&
    activeClient() !== 'codex' &&
    (Boolean(options.agent) || !saved.handoffOnly)
  await relocateGuide(handoff, projectName)
  if (saved.agent && !pkg) {
    await recoverScaffold(handoff, target, saved)
    if (handoff === pending) {
      await rm(pending, { recursive: true })
      handoff = local
    }
  }
  return { target, handoff, launch, saved }
}

async function continueBuild(
  target: string,
  handoff: string,
  launchCodex: boolean,
  {
    auth,
    arch,
    install,
    recipeVersion,
    pm = 'npm',
  }: {
    auth: string
    arch?: string
    install: boolean
    recipeVersion: number
    pm?: string
  },
  resuming = false,
  webHandoff?: string,
) {
  const prompt = [
    webHandoff
      ? 'Complete both confirmed builds in their own repositories. Read ' +
        [handoff, webHandoff]
          .map((dir) => JSON.stringify(path.join(dir, 'BUILD.md')))
          .join(' and ') +
        '. Run each verifier from its repository. Test the frontend proxy against the API before finishing.'
      : `Read ${JSON.stringify(path.join(handoff, 'BUILD.md'))} and carry out the confirmed Better Nest build in this directory.`,
    ...(resuming
      ? [
          'Resume in place. Inspect the existing files, dependencies and lockfile to identify unfinished steps. Preserve local edits and the existing .env, including its credentials. Do not scaffold again.',
        ]
      : []),
  ].join(' ')
  console.log(`Project: ${target}\nAgent instructions: ${prompt}`)
  if (launchCodex) {
    const launchArgs: string[] = []
    const servers = await documentationServers(
      auth,
      recipeVersion >= 4 && arch !== 'frontend-only',
    )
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
    if (recipeVersion >= 15) {
      // A manual or launched agent may already have completed the final step.
      for (const dir of webHandoff ? [handoff, webHandoff] : [handoff]) {
        if (await statIfPresent(dir)) {
          runVerifier(webHandoff ? path.dirname(dir) : target, true)
          if (process.exitCode) return
        }
      }
      return
    }
    if (install) return runVerifier(target)
    await lstat(path.join(target, lockfileFor(pm)))
    console.log('Dependencies and runtime checks are pending (--no-install).')
  }
}

export function verify(args: string[]) {
  const cli = new Command('bn verify')
    .description(
      'Build and smoke-test the current preview project with the selected integrations',
    )
    .option('--full', 'Run the clean-install, quickstart and full test checks')
    .parse(args, { from: 'user' })
  runVerifier(process.cwd(), false, cli.opts().full)
}

function runVerifier(cwd: string, finish = false, full = false) {
  const result = spawnSync(
    process.execPath,
    [
      path.join(assets, 'verify.mjs'),
      ...(finish ? ['--finish'] : []),
      ...(full ? ['--full'] : []),
    ],
    { cwd, stdio: 'inherit' },
  )
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
