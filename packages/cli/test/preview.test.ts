import { execFileSync, spawnSync } from 'node:child_process'
import {
  appendFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, expect, it } from 'vitest'

const cli = path.resolve(import.meta.dirname, '../src/index.ts')
const roots: string[] = []

async function workspace() {
  const root = await mkdtemp(path.join(tmpdir(), 'bn-preview-'))
  const tools = path.join(root, 'test-tools')
  await mkdir(tools)
  await writeFile(
    path.join(tools, 'npm'),
    `#!/usr/bin/env node
const fs = require('node:fs')
const args = process.argv.slice(2)
if (args[0] === 'view') console.log(args[1] === 'nitro@latest' ? '3.0.261103-rc' : '12.0.15')
else if (args[0] === 'install' && args.includes('--package-lock-only')) fs.writeFileSync('package-lock.json','{}')
else if (args[0] === '--version') console.log('11.0.0')
else if (args.some(arg=>arg.startsWith('shadcn@'))) {
  const start=args[args.indexOf('--template')+1]==='start'
  for (const flag of ['init','--no-monorepo','card','--yes']) if (!args.includes(flag)) process.exit(2)
  const src=start?'web/src/':'web/'
  const css=start?'src/styles.css':'app/globals.css'
  for(const dir of [src+'lib',src+'components/ui',require('node:path').dirname('web/'+css)]) fs.mkdirSync(dir,{recursive:true})
  for(const component of args.slice(args.indexOf('card'))) fs.writeFileSync(src+'components/ui/'+component+'.tsx','export {}')
  fs.writeFileSync(src+'lib/utils.ts','export {}')
  fs.writeFileSync('web/'+css,'@import "tailwindcss";')
  if(!start) fs.writeFileSync('web/postcss.config.mjs','export default {}')
  fs.writeFileSync('web/components.json',JSON.stringify({tailwind:{css}}))
  fs.writeFileSync('web/package.json',JSON.stringify({dependencies:{tailwindcss:'4',...(start?{'@tanstack/react-start':'1'}:{next:'16.4.6'})}}))
}
else if (args[0] === 'exec' && args.some(arg => /^(oxfmt|prettier|prisma)@[0-9]/.test(arg))) process.exit(0)
else if (args.includes('@nestjs/skills@latest') || args.includes('skills@latest')) process.exit(0)
else {
  if (!args.includes('--package=@nestjs/cli@12.0.15') || !args.includes('--skip-install') || args.includes('--skip-tests')) process.exit(2)
  fs.writeFileSync('package.json', JSON.stringify({ name: args[args.indexOf('new') + 1], scripts: { test: 'vitest run', 'test:e2e': 'vitest run' } }))
}
`,
    { mode: 0o755 },
  )
  for (const pm of ['pnpm', 'bun']) {
    const original =
      pm === 'bun'
        ? execFileSync('which', ['bun'], { encoding: 'utf8' }).trim()
        : ''
    await writeFile(
      path.join(tools, pm),
      '#!/bin/sh\ncase "$1" in\nx|dlx) exec "$(dirname "$0")/npm" "$@" ;;\n--version) echo ' +
        (pm === 'pnpm' ? '11.25.0' : '1.4.0') +
        ' ;;\n*) ' +
        (original ? 'exec "' + original + '" "$@"' : 'exit 2') +
        ' ;;\nesac\n',
      { mode: 0o755 },
    )
  }
  roots.push(root)
  return root
}

function run(root: string, ...args: string[]) {
  return runCli(root, 'preview', ...args)
}

function runCli(root: string, ...args: string[]) {
  return spawnSync('bun', [cli, ...args], {
    cwd: root,
    env: {
      ...process.env,
      CODEX_THREAD_ID: '',
      CLAUDECODE: '',
      CURSOR_AGENT: '',
      PATH: path.join(root, 'test-tools') + path.delimiter + process.env.PATH,
    },
    encoding: 'utf8',
  })
}

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  )
})

it('hands the official Nest scaffold and confirmed stack to a manual agent', async () => {
  const root = await workspace()
  const result = run(root, 'demo', '--yes', '--agent', 'manual')
  expect(result.status, result.stderr).toBe(0)
  expect(await readdir(path.join(root, 'demo'))).toContain('package.json')
  const handoff = path.join(root, 'demo/.better-nest')
  const config = JSON.parse(
    await readFile(path.join(handoff, 'better-nest.json'), 'utf8'),
  )
  expect(config).toMatchObject({
    recipeVersion: 35,
    hooks: 'no',
    docker: 'no',
    crossSubdomainCookies: 'no',
    jwt: 'no',
    admin: 'no',
    bearer: 'no',
    posts: 'no',
    responses: 'native',
    fullVerify: false,
    projectName: 'demo',
    arch: 'standalone',
    http: 'fastify',
    pm: 'npm',
    db: 'postgres',
    orm: 'drizzle',
    auth: 'better-auth',
  })
  const plan = await readFile(path.join(handoff, 'BUILD.md'), 'utf8')
  expect(plan).not.toContain('## Application Dockerfiles and Compose')
  expect(plan).toContain('ThrottlerModule.forRootAsync')
  expect(plan).toContain('nestjs-pino')
  expect(plan).toContain(
    'new FastifyAdapter(fastify().register(fastifyHelmet))',
  )
  expect(plan).not.toContain('/api/auth/jwks')
  expect(plan).not.toContain('BETTER_AUTH_COOKIE_DOMAIN')
  expect(plan).not.toContain('admin()')
  expect(plan).not.toContain('set-auth-token')
  expect(plan).not.toContain('@SkipTransform()')
  expect(plan).not.toContain('ENABLE_DOCS')
  expect(plan).toContain('Focused verification reuses installed dependencies')
  expect(plan).not.toMatch(/prisma/i)
  expect(plan).toContain('GET /api/me on AppController')
  expect(plan).toContain("app.setGlobalPrefix('api'")
  expect(await readFile(path.join(root, 'demo/README.md'), 'utf8')).toContain(
    'GET /api/me',
  )
  expect(plan).toContain('src/auth/auth.service.ts')
  expect(plan).toContain('env: Env')
  expect(plan).toContain(
    'validationSchema: envSchema.transform((env) => ({ env }))',
  )
  expect(plan).toContain("const env = config.get('env', { infer: true })")
  expect(plan).toContain('createAuth(database, env)')
  expect(plan).not.toContain("config.get('BETTER_AUTH_SECRET'")
  expect(plan).toContain('inject: [getDrizzleToken(), ConfigService]')
  expect(plan).toContain('readCliEnv()')
  expect(plan).not.toContain('@t3-oss/env-core')
  expect(plan).toContain('envSchema.parse(process.env)')
  expect(plan).toContain(
    '--config src/auth/auth.cli.ts --output src/database/schema/auth.schema.ts',
  )
  expect(await readdir(handoff)).toContain('check-layout.mjs')
  expect(result.stdout).toContain('BUILD.md')
})

it.each([
  [
    'npm',
    'standalone',
    'postgres',
    'package-lock.json',
    'npm ci',
    'api, db, migrate',
  ],
  [
    'bun',
    'fullstack',
    'none',
    'bun.lock',
    'bun install --frozen-lockfile',
    'api, web',
  ],
  [
    'pnpm',
    'fullstack',
    'postgres',
    'pnpm-lock.yaml',
    'pnpm install --frozen-lockfile',
    'api, web, db, migrate',
  ],
])(
  'tailors the Docker handoff to %s %s %s',
  async (pm, setup, db, lock, install, services) => {
    const root = await workspace()
    const full = setup === 'fullstack'
    const result = run(
      root,
      'demo',
      '--pm',
      pm,
      '--setup',
      setup,
      '--db',
      db,
      ...(full ? ['--frontend', pm === 'bun' ? 'next' : 'tanstack-start'] : []),
      '--docker',
      'yes',
      '--handoff',
      '--no-install',
      '--yes',
    )
    expect(result.status, result.stderr).toBe(0)
    const dir = path.join(root, 'demo')
    const guide = await readFile(
      path.join(dir, '.better-nest/BUILD.md'),
      'utf8',
    )
    expect(guide).toContain('Compose services: ' + services + '.')
    expect(guide).toContain('Use the root ' + lock + ' and `' + install + '`')
    expect(guide.includes('## PostgreSQL in Compose')).toBe(db === 'postgres')
    expect(guide.includes('## Full-stack containers')).toBe(full)
    expect(guide.includes('at build time for Next rewrites')).toBe(pm === 'bun')
    expect(guide.includes('Copy the production Nitro')).toBe(pm === 'pnpm')
    const readme = await readFile(path.join(dir, 'README.md'), 'utf8')
    expect(readme).toContain(
      'docker compose --env-file ' +
        (full ? 'apps/api/.env' : '.env') +
        ' up --build -d',
    )
    expect(runCli(root, 'resume', 'demo', '--handoff').status).toBe(0)
    const verify = spawnSync(
      process.execPath,
      ['.better-nest/verify.mjs', '--finish'],
      { cwd: dir, encoding: 'utf8' },
    )
    expect(verify.stderr).toContain('Unexpected Docker layout')
  },
)

it.each([
  ['npm', 'standalone', 'oxfmt'],
  ['pnpm', 'fullstack', 'prettier'],
  ['bun', 'standalone', 'oxfmt'],
])(
  'configures a single root %s hook for %s with %s',
  async (pm, setup, formatter) => {
    const root = await workspace()
    const result = run(
      root,
      'demo',
      '--pm',
      pm,
      '--setup',
      setup,
      '--formatter',
      formatter,
      '--hooks',
      'yes',
      '--no-install',
      '--yes',
    )
    expect(result.status, result.stderr).toBe(0)
    const dir = path.join(root, 'demo')
    const manifest = async (base: string) =>
      JSON.parse(await readFile(path.join(dir, base, 'package.json'), 'utf8'))
    const pkg = await manifest('.')
    expect(pkg.scripts.prepare).toContain('node .husky/install.mjs')
    expect(pkg.devDependencies).toHaveProperty('lint-staged')
    expect(pkg.devDependencies).toHaveProperty('husky')
    expect(await readFile(path.join(dir, '.husky/pre-commit'), 'utf8')).toBe(
      pm + ' run lint:staged\n',
    )
    const saved = JSON.parse(
      await readFile(path.join(dir, '.better-nest/better-nest.json'), 'utf8'),
    )
    expect(saved.addons).toContain('hooks')
    expect(saved.hooks).toBe('yes')
    expect(runCli(root, 'resume', 'demo', '--handoff').status).toBe(0)
    for (const app of setup === 'fullstack'
      ? ['apps/api', 'apps/web']
      : ['.']) {
      const appPkg = await manifest(app)
      expect(Object.values(appPkg['lint-staged'])).toContainEqual([
        'oxlint --fix --no-error-on-unmatched-pattern',
        formatter === 'prettier'
          ? 'prettier --write --ignore-unknown'
          : 'oxfmt --write --no-error-on-unmatched-pattern',
      ])
      if (app !== '.') {
        expect(appPkg.devDependencies.husky).toBeUndefined()
        expect(await readdir(path.join(dir, app))).not.toContain('.husky')
      }
    }
  },
)

it('commits the formatted index while preserving a partially staged file', async () => {
  const root = await workspace()
  const result = run(root, 'demo', '--hooks', 'yes', '--yes')
  expect(result.status, result.stderr).toBe(0)
  const cwd = path.join(root, 'demo')
  // Reuse the repository's installed hook tools for this offline regression test.
  await symlink(
    path.resolve(import.meta.dirname, '../../../node_modules'),
    path.join(cwd, 'node_modules'),
    'junction',
  )
  const env = {
    ...process.env,
    HUSKY: '1',
    NODE_ENV: 'development',
    GIT_AUTHOR_NAME: 'Hook test',
    GIT_COMMITTER_NAME: 'Hook test',
    GIT_AUTHOR_EMAIL: 'hook@example.test',
    GIT_COMMITTER_EMAIL: 'hook@example.test',
  }
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], {
      cwd,
      env,
      encoding: 'utf8',
      stdio: 'pipe',
    })
  git('init', '--quiet')
  execFileSync(process.execPath, ['.husky/install.mjs'], { cwd, env })
  const name = 'partial file.ts'
  const file = path.join(cwd, name)
  const spacer = '// unchanged\n'.repeat(12)
  await writeFile(file, 'export const value = 0;\n' + spacer)
  git('add', 'package.json', name)
  git('commit', '-qm', 'baseline')
  await writeFile(file, 'export const value={n:1};\n' + spacer)
  const skill = '.agents/skills/example/example.ts'
  const vendorSource = 'export const vendor={value:1}\n'
  await mkdir(path.join(cwd, path.dirname(skill)), { recursive: true })
  await writeFile(path.join(cwd, skill), vendorSource)
  await writeFile(path.join(cwd, 'compose.yaml'), 'services:   {}\n')
  git('add', name, skill, 'compose.yaml')
  await appendFile(file, '// unstaged only\n')
  git('commit', '-qm', 'update')
  expect(git('show', 'HEAD:' + skill)).toBe(vendorSource)
  expect(git('show', 'HEAD:compose.yaml')).toBe('services: {}\n')
  const committed = git('show', 'HEAD:' + name)
  expect(committed).toContain('value = { n: 1 }')
  expect(committed).not.toContain('unstaged only')
  expect(await readFile(file, 'utf8')).toBe(committed + '// unstaged only\n')
}, 15000)

it('skips pre-commit checks with --no-git in both modes', async () => {
  const root = await workspace()
  const fields = (...args: string[]) =>
    JSON.parse(run(root, '--choices-json', ...args).stdout).fields
  expect(fields().hooks).toMatchObject({ default: 'no', when: { git: true } })
  expect(fields('--no-git').hooks).toBeUndefined()
  expect(fields('--mode', 'fixed').hooks).toEqual(fields().hooks)
  expect(
    runCli(root, 'bad', '--hooks', 'yes', '--no-git', '--yes').stderr,
  ).toContain('--hooks yes requires Git')
  expect(
    run(root, 'bad', '--hooks', 'yes', '--no-git', '--yes').stderr,
  ).toContain('--hooks yes requires Git')
  expect(await readdir(root)).toEqual(['test-tools'])
  for (const [name, ...flags] of [['without-git', '--no-git'], ['default']]) {
    expect(run(root, name, ...flags, '--yes').status).toBe(0)
    const dir = path.join(root, name)
    const pkg = JSON.parse(
      await readFile(path.join(dir, 'package.json'), 'utf8'),
    )
    expect(await readdir(dir)).not.toContain('.husky')
    expect(pkg['lint-staged']).toBeUndefined()
    expect(pkg.devDependencies.husky).toBeUndefined()
    expect(pkg.devDependencies['lint-staged']).toBeUndefined()
    expect(pkg.scripts.prepare).toBeUndefined()
    expect(
      await readFile(path.join(dir, '.better-nest/BUILD.md'), 'utf8'),
    ).not.toContain('## Pre-commit checks')
  }
})

it('isolates a no-database full-stack build after a PostgreSQL and auth build', async () => {
  const root = await workspace()
  const catalog = JSON.parse(run(root, '--choices-json').stdout).fields
  expect(catalog.db.default).toBe('postgres')
  expect(catalog.auth.when).toEqual({ db: 'postgres' })
  expect(catalog.orm.when).toEqual({ db: 'postgres' })
  expect(catalog.posts.when).toEqual({ db: 'postgres' })
  expect(catalog.docker.default).toBe('no')
  expect(catalog.docker.when).toBeUndefined()
  expect(catalog.posts.default).toBe('no')
  expect(catalog.bearer.when).toEqual({ auth: 'better-auth' })
  expect(catalog.bearer.default).toBe('no')
  expect(catalog.admin.when).toEqual({ auth: 'better-auth' })
  expect(catalog.admin.default).toBe('no')
  expect(catalog.jwt.when).toEqual({ auth: 'better-auth' })
  expect(catalog.jwt.default).toBe('no')
  expect(catalog['cross-subdomain-cookies']).toMatchObject({
    when: { auth: 'better-auth' },
    default: 'no',
  })
  const sessions = run(
    root,
    'sessions',
    '--cross-subdomain-cookies',
    'yes',
    '--jwt',
    'yes',
    '--admin',
    'yes',
    '--bearer',
    'yes',
    '--posts',
    'yes',
    '--organization',
    'yes',
    '--yes',
    '--agent',
    'codex',
    '--handoff',
  )
  expect(sessions.status, sessions.stderr).toBe(0)
  const first = await readFile(
    path.join(root, 'sessions/.better-nest/BUILD.md'),
    'utf8',
  )
  expect(first).toContain('createAuth(database, env)')
  expect(first).not.toContain('@SkipTransform()')
  expect(first).toContain('better-auth/plugins')
  expect(first).toContain('set-auth-token')
  expect(first).toContain('disableSettingJwtHeader: true')
  expect(first).not.toContain('jwtClient()')
  expect(first).toContain('crossSubDomainCookies: { enabled: true')
  expect(first).toContain('admin()')
  expect(first).not.toContain('adminClient()')
  expect(
    await readFile(path.join(root, 'sessions/README.md'), 'utf8'),
  ).toContain('Grant the first admin role')
  expect(first).toContain('src/posts/dto/create-post.dto.ts')
  expect(first).toContain('src/database/schema/posts.schema.ts')
  expect(first).not.toContain('prisma/models/post.prisma')
  expect(runCli(root, 'resume', 'sessions', '--handoff').status).toBe(0)
  const second = run(
    root,
    'plain',
    '--yes',
    '--db',
    'none',
    '--setup',
    'fullstack',
    '--agent',
    'codex',
    '--handoff',
  )
  expect(second.status, second.stderr).toBe(0)
  const dir = path.join(root, 'plain')
  const read = (file: string) => readFile(path.join(dir, file), 'utf8')
  expect(JSON.parse(await read('.better-nest/better-nest.json'))).toMatchObject(
    {
      db: 'none',
      orm: 'none',
      auth: 'none',
      responses: 'native',
      posts: 'no',
      bearer: 'no',
      admin: 'no',
      jwt: 'no',
      crossSubdomainCookies: 'no',
      addons: [],
    },
  )
  expect(await read('.better-nest/BUILD.md')).toContain('public liveness check')
  for (const file of [
    'README.md',
    '.better-nest/BUILD.md',
    'turbo.json',
    '.codex/config.toml',
  ])
    expect(await read(file)).not.toMatch(
      /BETTER_AUTH_COOKIE_DOMAIN|BETTER_AUTH_TRUSTED_ORIGINS|jwks|jwtClient|Grant the first admin role|adminClient|set-auth-token|better-auth\/plugins|src\/posts|\/api\/posts|DATABASE_URL|BETTER_AUTH_SECRET|drizzle-kit|prisma migrate|better_auth_docs|db:migrate/,
    )
  const stale = path.join(dir, 'apps/api/.env')
  await writeFile(stale, 'DATABASE_URL=postgresql://localhost/leftover')
  const verify = spawnSync('node', ['.better-nest/verify.mjs'], {
    cwd: dir,
    encoding: 'utf8',
  })
  expect(verify.stderr).toContain(
    'Unselected setting DATABASE_URL in apps/api/.env',
  )
  await rm(stale)
  expect(runCli(root, 'resume', 'plain', '--handoff').status).toBe(0)
  for (const flags of [
    ['--orm', 'prisma'],
    ['--auth', 'better-auth'],
    ['--posts', 'yes'],
  ])
    expect(
      run(root, 'bad', '--yes', '--db', 'none', ...flags).stderr,
    ).toContain('require PostgreSQL')
  expect(await readdir(root)).not.toContain('bad')
})

it('saves full verification when requested for a standalone API', async () => {
  const root = await workspace()
  const result = run(
    root,
    'demo',
    '--yes',
    '--agent',
    'manual',
    '--full-verify',
  )
  expect(result.status, result.stderr).toBe(0)
  const handoff = path.join(root, 'demo/.better-nest')
  expect(
    JSON.parse(await readFile(path.join(handoff, 'better-nest.json'), 'utf8'))
      .fullVerify,
  ).toBe(true)
  expect(await readFile(path.join(handoff, 'BUILD.md'), 'utf8')).toContain(
    'Full verification uses a clean install',
  )
})

it.each([
  ['standalone', 'node', 'better-auth'],
  ['standalone', 'express', 'none'],
  ['fullstack', 'fastify', 'better-auth'],
  ['fullstack', 'node', 'none'],
])('isolates Prisma 7 in the %s %s %s handoff', async (setup, http, auth) => {
  const root = await workspace()
  const result = run(
    root,
    'demo',
    '--setup',
    setup,
    '--http',
    http,
    '--orm',
    'prisma',
    '--auth',
    auth,
    '--yes',
    '--no-install',
  )
  expect(result.status, result.stderr).toBe(0)
  const project = path.join(root, 'demo')
  const handoff = path.join(project, '.better-nest')
  const config = JSON.parse(
    await readFile(path.join(handoff, 'better-nest.json'), 'utf8'),
  )
  expect(config).toMatchObject({ orm: 'prisma', db: 'postgres', http, auth })
  const guide = await readFile(path.join(handoff, 'BUILD.md'), 'utf8')
  expect(guide).toContain('prisma migrate deploy')
  expect(guide).toContain('prisma/schema.prisma')
  expect(guide).toContain('prisma/migrations')
  expect(guide).toContain('src/database/prisma.service.ts')
  expect(guide).toContain('../src/database/generated')
  expect(guide).not.toMatch(/src\/database\/schema|createAuth\(database\.db/)
  expect(guide.includes('createAuth(prisma, env)')).toBe(auth === 'better-auth')
  expect(guide.includes('Better Auth on native Node HTTP')).toBe(
    http === 'node' && auth === 'better-auth',
  )
  expect(guide).not.toMatch(/drizzle/i)
  expect(guide.includes('better-auth/adapters/prisma')).toBe(
    auth === 'better-auth',
  )
  expect(guide.includes('prisma/models/auth.prisma')).toBe(
    auth === 'better-auth',
  )
  await writeFile(path.join(project, 'package-lock.json'), '{}')
  const finish = spawnSync('node', ['.better-nest/verify.mjs', '--finish'], {
    cwd: project,
    encoding: 'utf8',
  })
  expect(finish.status, finish.stderr).toBe(0)
  expect(await readdir(project)).not.toContain('.better-nest')
})

it('reports why verification cannot run in a directory without a confirmed project', async () => {
  const root = await workspace()
  const result = spawnSync('bun', [cli, 'verify'], {
    cwd: root,
    encoding: 'utf8',
  })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain(
    'Run bn verify from the generated Better Nest preview project',
  )
})

it('omits auth resources for an API without auth and preserves the first handoff on retry', async () => {
  const root = await workspace()
  const result = run(
    root,
    'demo',
    '--yes',
    '--auth',
    'none',
    '--no-install',
    '--no-git',
  )
  expect(result.status, result.stderr).toBe(0)
  const dir = path.join(root, 'demo/.better-nest')
  const plan = await readFile(path.join(dir, 'BUILD.md'), 'utf8')
  expect(plan).not.toContain('mcp.better-auth.com')
  expect(plan).not.toContain('--config src/auth/auth.cli.ts')
  expect(plan).toContain('Authentication is disabled.')
  expect(plan).not.toContain('@t3-oss/env-core')
  expect(plan).not.toContain('src/auth/auth.service.ts')
  expect(plan).toContain('./src/database/schema/*.schema.ts')
  expect(
    JSON.parse(await readFile(path.join(dir, 'better-nest.json'), 'utf8')),
  ).toMatchObject({
    auth: 'none',
    install: false,
    git: false,
  })
  expect(run(root, 'demo', '--yes').status).toBe(1)
  expect(await readFile(path.join(dir, 'BUILD.md'), 'utf8')).toBe(plan)
  expect(await readdir(dir)).toContain('verify.mjs')
})

it('can reuse a deleted project name with a leftover legacy handoff', async () => {
  const root = await workspace()
  const legacy = path.join(root, '.better-nest-demo')
  await mkdir(legacy)
  await writeFile(path.join(legacy, 'BUILD.md'), 'old notes')
  for (const auth of ['none', 'better-auth']) {
    const runResult = run(root, 'demo', '--yes', '--auth', auth)
    expect(runResult.status, runResult.stderr).toBe(0)
    expect(
      JSON.parse(
        await readFile(
          path.join(root, 'demo/.better-nest/better-nest.json'),
          'utf8',
        ),
      ).auth,
    ).toBe(auth)
    await rm(path.join(root, 'demo'), { recursive: true })
  }
  expect(await readFile(path.join(legacy, 'BUILD.md'), 'utf8')).toBe(
    'old notes',
  )
})

it('keeps a failed manual finish recoverable and clears Git-ignored setup on retry', async () => {
  const root = await workspace()
  expect(
    run(root, 'demo', '--yes', '--auth', 'none', '--no-install', '--no-git')
      .status,
  ).toBe(0)
  const cwd = path.join(root, 'demo')
  expect(spawnSync('git', ['init', '--quiet'], { cwd }).status).toBe(0)
  const handoff = path.join(cwd, '.better-nest')
  for (const file of await readdir(handoff))
    expect(
      spawnSync('git', ['check-ignore', '--quiet', '.better-nest/' + file], {
        cwd,
      }).status,
    ).toBe(0)
  const finish = () =>
    spawnSync('node', ['.better-nest/verify.mjs', '--finish'], {
      cwd,
      encoding: 'utf8',
    })
  expect(finish().status).toBe(1)
  expect(await readdir(handoff)).toContain('BUILD.md')
  await writeFile(path.join(cwd, 'package-lock.json'), '{}')
  const completed = finish()
  expect(completed.status, completed.stderr).toBe(0)
  expect(await readdir(root)).not.toContain('.better-nest.setup.demo')
  expect(await readdir(cwd)).not.toContain('.better-nest')
  expect(await readdir(cwd)).not.toContain('better-nest.json')
})

it('launches Codex in the target with the selected documentation MCP and handoff', async () => {
  const root = await realpath(await workspace())
  const bin = path.join(root, 'bin')
  await mkdir(bin)
  await writeFile(
    path.join(bin, 'codex'),
    `#!/usr/bin/env node
console.log(JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) }))
`,
    { mode: 0o755 },
  )
  const result = spawnSync(
    'bun',
    [cli, 'preview', 'demo', '--agent', 'codex', '--yes'],
    {
      cwd: root,
      env: {
        ...process.env,
        CODEX_THREAD_ID: '',
        CLAUDECODE: '',
        CURSOR_AGENT: '',
        PATH: [bin, path.join(root, 'test-tools'), process.env.PATH].join(
          path.delimiter,
        ),
      },
      encoding: 'utf8',
    },
  )
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('Missing npm script')
  const launch = JSON.parse(
    result.stdout
      .trim()
      .split('\n')
      .find((line) => line.startsWith('{'))!,
  )
  expect(launch.cwd).toBe(path.join(root, 'demo'))
  expect(launch.args).toContain('exec')
  expect(launch.args).toContain(
    'mcp_servers.better_auth_docs.url="https://mcp.better-auth.com/mcp"',
  )
  expect(launch.args.at(-1)).toContain(
    path.join(root, 'demo/.better-nest', 'BUILD.md'),
  )
})

it('rejects a generated manifest that drops the confirmed auth choice', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--yes').status).toBe(0)
  const plan = JSON.parse(
    await readFile(
      path.join(root, 'demo/.better-nest/better-nest.json'),
      'utf8',
    ),
  )
  const project = path.join(root, 'demo')
  await writeFile(
    path.join(project, 'better-nest.json'),
    JSON.stringify({ ...plan, auth: 'none' }),
  )
  const result = spawnSync('bun', [cli, 'verify'], {
    cwd: project,
    encoding: 'utf8',
  })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('settings differ from the confirmed handoff')
})

it('preserves an existing empty target and permits a retry after upstream generation fails', async () => {
  const root = await workspace()
  const target = path.join(root, 'demo')
  await mkdir(target)
  const npm = path.join(root, 'test-tools', 'npm')
  const working = await readFile(npm, 'utf8')
  await writeFile(npm, '#!/usr/bin/env node\nprocess.exit(1)\n')
  expect(run(root, 'demo', '--yes').status).toBe(1)
  expect(await readdir(target)).toEqual([])
  expect(await readdir(root)).not.toContain('.better-nest-demo')
  await writeFile(npm, working)
  expect(run(root, 'demo', '--yes').status).toBe(0)
  expect(await readdir(target)).toContain('package.json')
  expect(await readdir(target)).not.toContain('better-nest.json')
})

it('resumes a saved preview manually and rejects conflicting project settings', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--no-install', '--yes').status).toBe(0)
  const args = [cli, 'resume', 'demo', '--agent', 'manual']
  const invoke = () => spawnSync('bun', args, { cwd: root, encoding: 'utf8' })
  const result = invoke()
  expect(result.status, result.stderr).toBe(0)
  expect(result.stdout).toContain(
    path.join(root, 'demo/.better-nest', 'BUILD.md'),
  )
  expect(result.stdout).toContain('Resume in place')
  const manifest = path.join(root, 'demo', 'better-nest.json')
  const settings = JSON.parse(
    await readFile(
      path.join(root, 'demo/.better-nest/better-nest.json'),
      'utf8',
    ),
  )
  await writeFile(manifest, JSON.stringify({ ...settings, install: true }))
  const changed = invoke()
  expect(changed.status).toBe(1)
  expect(changed.stderr).toContain(
    'does not match its saved Better Nest handoff',
  )
})

it('keeps legacy add-ons and retired generator commands out of preview projects', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--yes', '--auth', 'none').status).toBe(0)
  const project = path.join(root, 'demo')
  const manifest = path.join(root, 'demo/.better-nest/better-nest.json')
  const before = await readFile(manifest, 'utf8')
  const files = await readdir(project)
  for (const command of [
    ['add', 'cache'],
    ['g', 'resource', 'item'],
    ['generate', 'controller', 'item'],
  ]) {
    const result = spawnSync('bun', [cli, ...command], {
      cwd: project,
      encoding: 'utf8',
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(
      /legacy command|resource generation was removed/,
    )
  }
  expect(await readFile(manifest, 'utf8')).toBe(before)
  expect(await readdir(project)).toEqual(files)
})

it('rejects leftovers in the generated app even when the saved choices are correct', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--yes', '--auth', 'none').status).toBe(0)
  const project = path.join(root, 'demo')
  const handoff = path.join(root, 'demo/.better-nest')
  const verify = () =>
    spawnSync('node', [path.join(handoff, 'verify.mjs')], {
      cwd: project,
      encoding: 'utf8',
    })
  const scripts = Object.fromEntries(
    [
      'build',
      'lint',
      'test',
      'test:e2e',
      'start:dev',
      'start:prod',
      'env:init',
      'db:generate',
      'db:migrate',
    ].map((name) => [name, name]),
  )
  const dependencies = {
    '@nestjs/platform-fastify': '1',
    'drizzle-orm': '1',
    'drizzle-kit': '1',
    zod: '1',
  }
  const manifest = (extra: Record<string, string>) =>
    writeFile(
      path.join(project, 'package.json'),
      JSON.stringify({
        name: 'demo',
        betterNest: 'agent-first',
        scripts,
        dependencies: { ...dependencies, ...extra },
      }),
    )
  for (const extra of [
    '@nestjs/platform-express',
    '@nestjs/cache-manager',
    '@t3-oss/env-core',
    '@prisma/client',
    'better-auth',
  ]) {
    await manifest({ [extra]: '1' })
    const result = verify()
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(
      extra === 'better-auth'
        ? 'Unexpected auth package: better-auth'
        : 'Unselected dependency ' + extra + ' in package.json',
    )
  }
  await manifest({})
  expect(verify().stderr).toContain(
    'Missing runtime dependency: @nestjs/config',
  )
  await manifest({ '@nestjs/config': '1' })
  await writeFile(path.join(project, 'pnpm-lock.yaml'), '')
  expect(verify().stderr).toContain(
    'Unselected workspace or package manager file: pnpm-lock.yaml',
  )
  await rm(path.join(project, 'pnpm-lock.yaml'))
  await writeFile(
    path.join(project, '.env.example'),
    'NEXT_PUBLIC_API_URL=http://localhost:3001',
  )
  expect(verify().stderr).toContain(
    'Unselected setting NEXT_PUBLIC_API_URL in .env.example',
  )
})

it('builds each handoff from its own auth choice across successive runs', async () => {
  const root = await workspace()
  const choices = [
    ['first', 'better-auth'],
    ['second', 'none'],
    ['third', 'better-auth'],
  ]
  for (const [name, auth] of choices) {
    const result = run(root, name, '--yes', '--auth', auth)
    expect(result.status, result.stderr).toBe(0)
  }
  for (const [name, auth] of choices) {
    const handoff = path.join(root, name, '.better-nest')
    const plan = await readFile(path.join(handoff, 'BUILD.md'), 'utf8')
    const saved = await readFile(path.join(handoff, 'better-nest.json'), 'utf8')
    expect(JSON.parse(saved)).toMatchObject({
      projectName: name,
      auth,
      addons: [],
    })
    expect(await readdir(path.join(root, name))).not.toContain(
      'better-nest.json',
    )
    expect(plan.includes('mcp.better-auth.com')).toBe(auth === 'better-auth')
    expect(plan.includes('Authentication is disabled.')).toBe(auth === 'none')
  }
})

it.each(['express', 'fastify', 'node'])(
  'selects only the %s HTTP recipe and automatically registers the selected MCPs',
  async (http) => {
    const root = await workspace()
    for (const auth of ['none', 'better-auth']) {
      const result = run(
        root,
        auth,
        '--http',
        http,
        '--auth',
        auth,
        '--agent',
        'claude',
        '--yes',
      )
      expect(result.status, result.stderr).toBe(0)
      const project = path.join(root, auth)
      expect(
        JSON.parse(
          await readFile(
            path.join(root, auth, '.better-nest', 'better-nest.json'),
            'utf8',
          ),
        ).http,
      ).toBe(http)
      const guide = await readFile(
        path.join(root, auth, '.better-nest', 'BUILD.md'),
        'utf8',
      )
      expect(guide).toContain('`async function bootstrap()`')
      expect(guide).toContain('`await bootstrap()`')
      expect(
        guide.includes(
          'NestFactory.create(AppModule, new NodeAdapter(), { bufferLogs: true })',
        ),
      ).toBe(http === 'node')
      expect(guide).not.toContain('NestNodeApplication')
      for (const adapter of ['express', 'fastify', 'node'])
        expect(guide.includes('http/performance#' + adapter + '-adapter')).toBe(
          http === adapter,
        )
      const config = await readFile(path.join(project, '.mcp.json'), 'utf8')
      expect(config).toContain('https://mcp.inkeep.com/zod/mcp')
      expect(config.includes('https://mcp.better-auth.com/mcp')).toBe(
        auth === 'better-auth',
      )
    }
  },
)

it('keeps layout-specific workspaces, guidance and MCPs isolated across setups', async () => {
  const root = await workspace()
  for (const setup of ['fullstack', 'standalone']) {
    const result = run(
      root,
      setup,
      '--setup',
      setup,
      '--agent',
      'cursor',
      '--auth',
      'none',
      '--yes',
      '--no-git',
      '--no-install',
    )
    expect(result.status, result.stderr).toBe(0)
    const project = path.join(root, setup)
    const config = JSON.parse(
      await readFile(
        path.join(root, setup, '.better-nest', 'better-nest.json'),
        'utf8',
      ),
    )
    const fullstack = setup === 'fullstack'
    expect(config.arch).toBe(fullstack ? 'monorepo' : 'standalone')
    expect(config.fullVerify).toBe(fullstack)
    expect(config.frontend).toBe(fullstack ? 'next' : 'none')
    expect((await readdir(project)).includes('apps')).toBe(fullstack)
    expect((await readdir(project)).includes('turbo.json')).toBe(fullstack)
    const guide = await readFile(
      path.join(root, setup, '.better-nest', 'BUILD.md'),
      'utf8',
    )
    expect(guide.includes('Next CLI')).toBe(fullstack)
    expect(guide.includes('mcp.better-auth.com')).toBe(false)
    expect(
      (await readFile(path.join(project, '.cursor/mcp.json'), 'utf8')).includes(
        'next-devtools-mcp',
      ),
    ).toBe(fullstack)
    if (fullstack) {
      const pkg = JSON.parse(
        await readFile(path.join(project, 'package.json'), 'utf8'),
      )
      expect(pkg.workspaces).toEqual(['apps/api', 'apps/web'])
      expect(pkg.scripts.dev).toBe('turbo run dev')
      expect(await readdir(path.join(project, 'apps'))).toEqual(['api', 'web'])
      const resumed = spawnSync(
        'bun',
        [cli, 'resume', setup, '--agent', 'manual'],
        { cwd: root, encoding: 'utf8' },
      )
      expect(resumed.status, resumed.stderr).toBe(0)
    }
  }
  expect(
    run(root, 'demo', '--setup', 'frontend-only', '--db', 'postgres', '--yes')
      .status,
  ).toBe(1)
})

it('can retry the same workspace if Next initialization fails after Nest succeeds', async () => {
  const root = await workspace()
  const npm = path.join(root, 'test-tools', 'npm')
  const working = await readFile(npm, 'utf8')
  await writeFile(
    npm,
    working.replace(
      "if (args[0] === 'view')",
      "if (args.some(arg => arg.startsWith('shadcn@'))) process.exit(2)\nif (args[0] === 'view')",
    ),
  )
  const args = ['demo', '--setup', 'fullstack', '--yes']
  expect(run(root, ...args).status).toBe(1)
  expect(await readdir(root)).toEqual(['test-tools'])
  await writeFile(npm, working)
  const retry = run(root, ...args)
  expect(retry.status, retry.stderr).toBe(0)
})

it.each([
  ['codex', '.codex/config.toml'],
  ['claude', '.mcp.json'],
  ['cursor', '.cursor/mcp.json'],
  ['other', 'BUILD.md'],
])(
  'prepares a full-stack handoff specifically for %s',
  async (agent, destination) => {
    const root = await workspace()
    const result = run(
      root,
      'demo',
      '--setup',
      'fullstack',
      '--agent',
      agent,
      '--handoff',
      '--yes',
    )
    expect(result.status, result.stderr).toBe(0)
    const project = path.join(root, 'demo')
    const handoff = path.join(root, 'demo/.better-nest')
    const guide = await readFile(path.join(handoff, 'BUILD.md'), 'utf8')
    expect(guide).toContain(destination)
    expect(guide).toContain('next-devtools-mcp@latest')
    expect(result.stdout).toContain(destination)
    expect(await readdir(project)).not.toContain('better-nest.json')
    for (const file of [
      '.codex/config.toml',
      '.mcp.json',
      '.cursor/mcp.json',
    ]) {
      const contents = readFile(path.join(project, file), 'utf8')
      if (file !== destination)
        await expect(contents).rejects.toMatchObject({ code: 'ENOENT' })
      else {
        const config = await contents
        expect(config).toContain('mcp.better-auth.com')
        expect(config).toContain('next-devtools-mcp@latest')
        if (agent === 'claude')
          expect(JSON.parse(config).mcpServers.zod_docs.type).toBe('http')
      }
    }
  },
)

it.each([
  ['CODEX_THREAD_ID', 'session', '.codex/config.toml'],
  ['CLAUDECODE', '1', '.mcp.json'],
  ['CURSOR_AGENT', '1', '.cursor/mcp.json'],
])(
  'uses the active %s session without launching a nested agent',
  async (key, value, file) => {
    const root = await workspace()
    const env = {
      ...process.env,
      CODEX_THREAD_ID: '',
      CLAUDECODE: '',
      CURSOR_AGENT: '',
      [key]: value,
      PATH: path.join(root, 'test-tools') + path.delimiter + process.env.PATH,
    }
    const result = spawnSync('bun', [cli, 'preview', 'demo', '--yes'], {
      cwd: root,
      env,
      encoding: 'utf8',
    })
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(file)
    const resumed = spawnSync('bun', [cli, 'resume', 'demo'], {
      cwd: root,
      env: { ...env, [key]: '' },
      encoding: 'utf8',
    })
    expect(resumed.status, resumed.stderr).toBe(0)
    expect(resumed.stdout).toContain('Resume in place')
  },
)

it('resumes and verifies previews from before the client choice was recorded', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--yes').status).toBe(0)
  const target = path.join(root, 'demo')
  await rename(
    path.join(target, '.better-nest'),
    path.join(root, '.better-nest-demo'),
  )
  const handoff = path.join(root, '.better-nest-demo', 'better-nest.json')
  const legacy = JSON.parse(await readFile(handoff, 'utf8'))
  legacy.recipeVersion = 14
  delete legacy.agent
  delete legacy.handoffOnly
  for (const file of [handoff, path.join(target, 'better-nest.json')])
    await writeFile(file, JSON.stringify(legacy))
  const result = spawnSync(
    'bun',
    [cli, 'resume', 'demo', '--agent', 'manual'],
    { cwd: root, encoding: 'utf8' },
  )
  expect(result.status, result.stderr).toBe(0)
  await rm(handoff)
  const verified = spawnSync('bun', [cli, 'verify'], {
    cwd: target,
    encoding: 'utf8',
  })
  expect(verified.stderr).toContain('Missing npm script')
})

it.each([
  ['codex', '.codex/config.toml'],
  ['claude', '.mcp.json'],
  ['cursor', '.cursor/mcp.json'],
])(
  'detects MCP configuration drift in %s before installing dependencies',
  async (agent, file) => {
    const root = await workspace()
    expect(
      run(root, 'demo', '--agent', agent, '--handoff', '--yes').status,
    ).toBe(0)
    const project = path.join(root, 'demo')
    const verify = () =>
      spawnSync('node', [path.join(root, 'demo/.better-nest/verify.mjs')], {
        cwd: project,
        encoding: 'utf8',
      })
    const config = path.join(project, file)
    const content = await readFile(config, 'utf8')
    expect(verify().stderr).toContain('Missing npm script')
    await writeFile(
      config,
      content.replace(
        'https://mcp.better-auth.com/mcp',
        'https://example.invalid',
      ),
    )
    expect(verify().stderr).toContain('Incorrect better_auth_docs.url')
    await rm(config)
    expect(verify().stderr).toContain(file)
  },
)

it('keeps legacy add-ons out of a preview clone after its handoff is gone', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--yes').status).toBe(0)
  await rm(path.join(root, 'demo/.better-nest'), { recursive: true })
  const cwd = path.join(root, 'demo')
  const add = spawnSync('bun', [cli, 'add', 'docker'], {
    cwd,
    encoding: 'utf8',
  })
  expect(add.stderr).toContain('legacy command')
  expect(await readdir(cwd)).not.toContain('better-nest.json')
})

it.each(['none', 'better-auth'])(
  'isolates full-stack API environment for %s',
  async (auth) => {
    const root = await workspace()
    expect(
      run(root, 'demo', '--setup', 'fullstack', '--auth', auth, '--yes').status,
    ).toBe(0)
    const guide = await readFile(
      path.join(root, 'demo/.better-nest/BUILD.md'),
      'utf8',
    )
    expect(guide.includes('apps/web/src/lib/auth-client.ts')).toBe(
      auth === 'better-auth',
    )
    for (const file of [
      'apps/web/src/proxy.ts',
      'apps/web/src/app/dashboard/page.tsx',
    ])
      expect(guide.includes(file)).toBe(auth === 'better-auth')
    const { tasks } = JSON.parse(
      await readFile(path.join(root, 'demo/turbo.json'), 'utf8'),
    )
    for (const task of ['dev', 'start:prod']) {
      const api = tasks['@app/api#' + task].passThroughEnv
      expect(api).toContain('DATABASE_URL')
      expect(api).toEqual(
        expect.arrayContaining([
          'API_PORT',
          'NODE_ENV',
          'RATE_LIMIT_MAX',
          'RATE_LIMIT_TTL_MS',
        ]),
      )
      expect(api).not.toContain('ENABLE_DOCS')
      for (const key of ['BETTER_AUTH_SECRET', 'BETTER_AUTH_URL'])
        expect(api.includes(key)).toBe(auth === 'better-auth')
      expect(tasks['@app/web#' + task].passThroughEnv).toEqual([
        'API_ORIGIN',
        'PORT',
      ])
    }
  },
)

it.each(['absent', 'empty'])(
  'recovers an interrupted official starter in an %s target and preserves user files',
  async (state) => {
    const root = await workspace()
    const npm = path.join(root, 'test-tools', 'npm')
    const working = await readFile(npm)
    await writeFile(
      npm,
      "#!/usr/bin/env node\nprocess.kill(process.ppid, 'SIGKILL')\n",
    )
    expect(
      run(
        root,
        'demo',
        '--agent',
        'cursor',
        '--setup',
        'fullstack',
        '--auth',
        'none',
        '--no-git',
        '--yes',
      ).signal,
    ).toBe('SIGKILL')
    const guide = path.join(root, '.better-nest.setup.demo', 'BUILD.md')
    const original = await readFile(guide, 'utf8')
    const resume = () =>
      spawnSync('bun', [cli, 'resume', 'demo', '--handoff'], {
        cwd: root,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH:
            path.join(root, 'test-tools') + path.delimiter + process.env.PATH,
        },
      })
    await writeFile(npm, working)
    const target = path.join(root, 'demo')
    await mkdir(target)
    await writeFile(path.join(target, 'notes.md'), 'local work')
    expect(resume().stderr).toContain('contains files')
    expect(await readFile(path.join(target, 'notes.md'), 'utf8')).toBe(
      'local work',
    )
    await rm(path.join(target, 'notes.md'))
    if (state === 'absent') await rm(target, { recursive: true })
    const result = resume()
    expect(result.status, result.stderr).toBe(0)
    expect(await readdir(target)).toContain('apps')
    expect(
      await readFile(path.join(target, '.better-nest', 'BUILD.md'), 'utf8'),
    ).toBe(original)
    expect(
      await readFile(path.join(target, '.cursor/mcp.json'), 'utf8'),
    ).not.toContain('better_auth_docs')
  },
)

it('flags a missing quickstart and stray Better Nest MCP settings without blocking unrelated servers', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--agent', 'other', '--yes').status).toBe(0)
  const cwd = path.join(root, 'demo')
  const verify = () =>
    spawnSync('node', [path.join(root, 'demo/.better-nest/verify.mjs')], {
      cwd,
      encoding: 'utf8',
    }).stderr
  await mkdir(path.join(cwd, '.codex'))
  const config = path.join(cwd, '.codex/config.toml')
  await writeFile(
    config,
    '[mcp_servers.zod_docs]\nurl = "https://example.invalid"',
  )
  expect(verify()).toContain(
    'Unexpected Better Nest MCP configuration in .codex/config.toml',
  )
  await writeFile(
    config,
    '[mcp_servers.custom]\nurl = "https://example.invalid/zod_docs"',
  )
  expect(verify()).toContain('Missing npm script')
  await writeFile(path.join(cwd, 'README.md'), '# Placeholder')
  expect(verify()).toContain('Missing from root README.md')
  await rm(path.join(cwd, 'README.md'))
  expect(verify()).toContain('README.md')
})

it('refuses to resume an initializer while it still owns the stage', async () => {
  const root = await workspace()
  const npm = path.join(root, 'test-tools', 'npm')
  const original = await readFile(npm, 'utf8')
  const probe = `const resumed = require('node:child_process').spawnSync('bun', [${JSON.stringify(cli)}, 'resume','demo','--handoff'], {cwd:${JSON.stringify(root)},encoding:'utf8',timeout:5000});
    if (!resumed.stderr?.includes('Scaffolding is already running')) process.exit(3)`
  await writeFile(
    npm,
    original.replace(
      "if (args[0] === 'view') console.log(args[1] === 'nitro@latest' ? '3.0.261103-rc' : '12.0.15')",
      `if (args[0] === 'view') { ${probe}; console.log('12.0.15') }`,
    ),
  )
  const result = run(root, 'demo', '--agent', 'other', '--yes')
  expect(result.status, result.stderr).toBe(0)
  expect(await readFile(path.join(root, 'demo/README.md'), 'utf8')).toContain(
    'npm run db:migrate',
  )
})

it('checks the delivered full-stack workspaces for Git, dependency and environment leftovers', async () => {
  const root = await workspace()
  expect(
    run(root, 'demo', '--setup', 'fullstack', '--auth', 'none', '--yes').status,
  ).toBe(0)
  const project = path.join(root, 'demo')
  const verify = () =>
    spawnSync('node', [path.join(root, 'demo/.better-nest/verify.mjs')], {
      cwd: project,
      encoding: 'utf8',
    }).stderr
  const staleFormatter = path.join(project, '.prettierrc')
  await writeFile(staleFormatter, '{}')
  expect(verify()).toContain(
    'Unselected tooling configuration in ./.prettierrc',
  )
  await rm(staleFormatter)
  const nested = path.join(project, 'apps/web/.git')
  await mkdir(nested)
  expect(verify()).toContain('apps/web/.git')
  await rm(nested, { recursive: true })
  const manifest = path.join(project, 'package.json')
  const original = await readFile(manifest, 'utf8')
  await writeFile(
    manifest,
    JSON.stringify({
      ...JSON.parse(original),
      optionalDependencies: { 'better-auth': '1' },
    }),
  )
  expect(verify()).toContain('better-auth in package.json')
  await writeFile(manifest, original)
  for (const leftover of ['@orpc/client', 'swagger-ui-express']) {
    const file = 'apps/web/package.json'
    const manifest = path.join(project, file)
    const original = await readFile(manifest, 'utf8')
    const pkg = JSON.parse(original)
    pkg.dependencies = { ...pkg.dependencies, [leftover]: '1' }
    await writeFile(manifest, JSON.stringify(pkg))
    expect(verify()).toContain(leftover + ' in ' + file)
    await writeFile(manifest, original)
  }
  for (const file of [
    '.env.example',
    'apps/web/.env.example',
    'apps/api/.env.production.sample',
  ]) {
    await writeFile(
      path.join(project, file),
      'NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost\n',
    )
    expect(verify()).toContain('NEXT_PUBLIC_BETTER_AUTH_URL in ' + file)
    await rm(path.join(project, file))
  }
})

it('keeps new and historical handoffs usable when the parent directory changes', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--yes').status).toBe(0)
  const guide = path.join(root, '.better-nest-demo/BUILD.md')
  await rename(
    path.join(root, 'demo/.better-nest'),
    path.join(root, '.better-nest-demo'),
  )
  const fresh = await readFile(guide, 'utf8')
  expect(fresh).not.toContain(root)
  const oldRoot = '/original/location'
  await writeFile(
    guide,
    [
      '# Better Nest build plan',
      'Project directory: ' + JSON.stringify(oldRoot + '/demo'),
      'Copy the confirmed settings from ' +
        JSON.stringify(oldRoot + '/.better-nest-demo/better-nest.json') +
        ' into the project after running the generator.',
      'User note to keep.',
      'From the generated project, run bn verify or invoke Node with this verifier file as its argument: ' +
        JSON.stringify(oldRoot + '/.better-nest-demo/verify.mjs') +
        '.',
    ].join('\n\n'),
  )
  const res = spawnSync('bun', [cli, 'resume', 'demo', '--handoff'], {
    cwd: root,
    encoding: 'utf8',
  })
  expect(res.status, res.stderr).toBe(0)
  const moved = await readFile(guide, 'utf8')
  expect(moved).not.toContain(oldRoot)
  expect(moved).toContain('../demo')
  expect(moved).toContain('node ../.better-nest-demo/verify.mjs')
  expect(moved).toContain('User note to keep.')
})

it.each(['better-auth', 'none'])(
  'isolates the TanStack Start handoff with %s',
  async (auth) => {
    const root = await workspace()
    const result = run(
      root,
      'demo',
      '--setup',
      'fullstack',
      '--frontend',
      'tanstack-start',
      '--agent',
      'cursor',
      '--auth',
      auth,
      '--yes',
    )
    expect(result.status, result.stderr).toBe(0)
    const guide = await readFile(
      path.join(root, 'demo/.better-nest/BUILD.md'),
      'utf8',
    )
    expect(guide).toContain('TanStack CLI')
    expect(guide).not.toMatch(/Next\.js|next-devtools|next\.config/)
    expect(guide.includes('apps/web/src/routes/dashboard.tsx')).toBe(
      auth === 'better-auth',
    )
    const web = JSON.parse(
      await readFile(path.join(root, 'demo/apps/web/package.json'), 'utf8'),
    )
    expect(web.scripts['start:prod']).toBe('node .output/server/index.mjs')
    expect(web.dependencies.nitro).toBe('3.0.261103-rc')
    const settings = JSON.parse(
      await readFile(
        path.join(root, 'demo/.better-nest/better-nest.json'),
        'utf8',
      ),
    )
    expect(settings.frontend).toBe('tanstack-start')
    expect(settings.mcpServers).not.toHaveProperty('next_devtools')
  },
)

it('keeps consecutive Start and Next projects isolated and rejects a standalone frontend', async () => {
  const root = await workspace()
  const invalid = run(
    root,
    'api',
    '--setup',
    'standalone',
    '--frontend',
    'tanstack-start',
    '--yes',
  )
  expect(invalid.status).toBe(1)
  expect(await readdir(root)).toEqual(['test-tools'])
  for (const frontend of ['tanstack-start', 'next']) {
    const result = run(
      root,
      frontend,
      '--setup',
      'fullstack',
      '--frontend',
      frontend,
      '--agent',
      'cursor',
      '--yes',
    )
    expect(result.status, result.stderr).toBe(0)
    const config = JSON.parse(
      await readFile(path.join(root, frontend, '.cursor/mcp.json'), 'utf8'),
    )
    const guide = await readFile(
      path.join(root, frontend, '.better-nest', 'BUILD.md'),
      'utf8',
    )
    expect(Boolean(config.mcpServers.next_devtools)).toBe(frontend === 'next')
    expect(guide.includes('apps/web/src/proxy.ts')).toBe(frontend === 'next')
    expect(guide.includes('TanStack Intent')).toBe(
      frontend === 'tanstack-start',
    )
  }
})

it('carries full-stack tooling and API add-ons into the handoff and quickstart', async () => {
  const root = await workspace()
  const result = run(
    root,
    'custom',
    '--frontend',
    'next',
    '--pm',
    'pnpm',
    '--formatter',
    'prettier',
    '--validation',
    'class-validator',
    '--docs',
    'scalar',
    '--organization',
    'yes',
    '--yes',
  )
  expect(result.status, result.stderr).toBe(0)
  const read = (file: string) => readFile(path.join(root, file), 'utf8')
  expect(
    JSON.parse(await read('custom/.better-nest/better-nest.json')),
  ).toMatchObject({
    pm: 'pnpm',
    formatter: 'prettier',
    validation: 'class-validator',
    docs: 'scalar',
    responses: 'native',
    addons: ['scalar', 'organization'],
    lint: 'oxlint',
  })
  expect(await read('custom/README.md')).toContain(
    'pnpm install --frozen-lockfile',
  )
  expect(await read('custom/pnpm-workspace.yaml')).toContain('apps/')
  expect(await read('custom/apps/web/components.json')).toContain(
    'src/app/globals.css',
  )
  expect(await readdir(path.join(root, 'custom/apps/web'))).not.toContain(
    'pnpm-workspace.yaml',
  )
  const api = JSON.parse(await read('custom/apps/api/package.json'))
  expect(api.scripts['format:check']).toBe('prettier --check .')
  const plan = await read('custom/.better-nest/BUILD.md')
  expect(plan).not.toContain('@SkipTransform()')
  expect(plan).not.toContain('body.data.email')
  expect(await read('custom/README.md')).not.toContain('data.email')
  expect(plan).toContain("env.NODE_ENV !== 'production' || env.ENABLE_DOCS")
  expect(await read('custom/README.md')).toContain('ENABLE_DOCS=true')
  const tasks = JSON.parse(await read('custom/turbo.json')).tasks
  for (const task of ['dev', 'start:prod']) {
    expect(tasks['@app/api#' + task].passThroughEnv).toContain('ENABLE_DOCS')
    expect(tasks['@app/web#' + task].passThroughEnv).not.toContain(
      'ENABLE_DOCS',
    )
  }
  expect(plan).toContain('src/common/openapi/')
  expect(plan).toContain('disableDefaultReference: true')
  expect(plan).toContain('Swagger CLI plugin')
  expect(plan).toContain('ApiUnauthorizedResponse')
  expect(plan).toContain('Pass the selected adapter constructor directly')
  expect(plan).toContain('Better Auth options reference')
  expect(plan).toContain('ValidationPipe')
  expect(plan).not.toContain('StandardSchemaValidationPipe')
})

it.each([
  ['pnpm', 'pnpm-lock.yaml'],
  ['bun', 'bun.lock'],
])(
  'finishes and removes temporary setup after --no-install using the %s lockfile',
  async (pm, lockfile) => {
    const dir = await workspace()
    await writeFile(
      path.join(dir, 'test-tools', 'codex'),
      "#!/usr/bin/env node\nrequire('node:fs').writeFileSync(" +
        JSON.stringify(lockfile) +
        ",'')",
      { mode: 0o755 },
    )
    const result = run(
      dir,
      'demo',
      '--agent',
      'codex',
      '--no-install',
      '--pm',
      pm,
      '--yes',
    )
    expect(result.status, result.stderr).toBe(0)
    const resume = spawnSync(
      'bun',
      [cli, 'resume', 'demo', '--agent', 'codex'],
      {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          CODEX_THREAD_ID: '',
          PATH:
            path.join(dir, 'test-tools') + path.delimiter + process.env.PATH,
        },
      },
    )
    expect(result.stdout).toContain('pending (--no-install)')
    expect(await readdir(path.join(dir, 'demo'))).not.toContain('.better-nest')
    expect(resume.stderr).toContain('No unfinished Better Nest setup')
  },
)

it('installs the packaged skill and preserves a customized copy on reinstall', async () => {
  const root = await workspace()
  const { skill } = await import('../src/skill')
  const install = () => skill(['install', 'codex'], root)
  await install()
  await install()
  const file = path.join(root, '.agents/skills/better-nest/SKILL.md')
  const shipped = await readFile(
    path.join(import.meta.dirname, '../agent/SKILL.md'),
    'utf8',
  )
  expect(await readFile(file, 'utf8')).toBe(shipped)
  await writeFile(file, 'Local instructions')
  await expect(install()).rejects.toThrow('Use --force')
  expect(await readFile(file, 'utf8')).toBe('Local instructions')
  await skill(['install', 'codex', '--force'], root)
  expect(await readFile(file, 'utf8')).toBe(shipped)
})

it.each(['standalone', 'fullstack'])(
  'accepts confirmed skill choices for %s with closed stdin',
  async (setup) => {
    const root = await workspace()
    const result = runCli(root, '--mode', 'agent', '--choices-json')
    expect(result.status, result.stderr).toBe(0)
    expect(await readdir(root)).toEqual(['test-tools'])
    const catalog = JSON.parse(result.stdout)
    expect(catalog.fields.frontend.when).toEqual({
      setup: ['fullstack', 'frontend-only'],
    })
    const overrides: Record<string, string> = {
      setup,
      docker: 'yes',
      frontend: 'tanstack-start',
      http: 'node',
      orm: 'prisma',
      auth: setup === 'fullstack' ? 'better-auth' : 'none',
      'cross-subdomain-cookies': 'yes',
      jwt: 'yes',
      admin: 'yes',
      bearer: 'no',
      posts: 'yes',
      validation: 'class-validator',
      formatter: 'prettier',
      pm: 'pnpm',
      docs: 'scalar',
    }
    const values: Record<string, string> = {}
    for (const [key, field] of Object.entries<{
      when?: Record<string, string | string[]>
      options: { value: string }[]
      default: string
    }>(catalog.fields)) {
      if (
        Object.entries(field.when ?? {}).some(([k, v]) =>
          Array.isArray(v) ? !v.includes(values[k]) : values[k] !== v,
        )
      )
        continue
      const value = overrides[key] ?? field.default
      expect(field.options.map((option) => option.value)).toContain(value)
      values[key] = value
    }
    await writeFile(
      path.join(root, 'test-tools/codex'),
      '#!/bin/sh\nexit 71\n',
      { mode: 0o755 },
    )
    const confirmed = runCli(
      root,
      '--mode',
      'agent',
      'demo',
      '--agent',
      'codex',
      '--handoff',
      '--yes',
      catalog.flags.git.disable,
      ...Object.entries(values).flatMap(([key, value]) => ['--' + key, value]),
    )
    expect(confirmed.status, confirmed.stderr).toBe(0)
    expect(confirmed.stdout).not.toContain('Review your choices')
    const saved = JSON.parse(
      await readFile(
        path.join(root, 'demo/.better-nest/better-nest.json'),
        'utf8',
      ),
    )
    const guide = await readFile(
      path.join(root, 'demo/.better-nest/BUILD.md'),
      'utf8',
    )
    expect(guide).not.toContain('set-auth-token')
    expect(guide.includes('jwtClient()')).toBe(setup === 'fullstack')
    expect(guide.includes('adminClient()')).toBe(setup === 'fullstack')
    expect(guide).toContain('prisma/models/post.prisma')
    expect(guide).toContain('Export concrete CreatePostDto and UpdatePostDto')
    expect(guide).not.toContain('src/database/schema/posts.schema.ts')
    const {
      setup: layout,
      'cross-subdomain-cookies': cookies,
      ...stack
    } = values
    expect(saved.crossSubdomainCookies).toBe(cookies ?? 'no')
    expect(guide.includes('BETTER_AUTH_COOKIE_DOMAIN')).toBe(
      setup === 'fullstack',
    )
    expect(saved).toMatchObject({
      ...stack,
      arch: layout === 'fullstack' ? 'monorepo' : 'standalone',
      frontend: values.frontend ?? 'none',
      agent: 'codex',
      handoffOnly: true,
      git: false,
    })
  },
)

it('isolates fixed database-free layouts after generating PostgreSQL and Better Auth', async () => {
  const root = await workspace()
  const generate = (name: string, ...args: string[]) =>
    runCli(
      root,
      name,
      '--mode',
      'fixed',
      '--yes',
      '--no-install',
      '--no-git',
      '--agent',
      'codex',
      ...args,
    )
  const sessions = generate(
    'sessions',
    '--db',
    'postgres',
    '--orm',
    'drizzle',
    '--auth',
    'better-auth',
  )
  expect(sessions.status, sessions.stderr).toBe(0)
  for (const flags of [
    ['--orm', 'prisma'],
    ['--auth', 'better-auth'],
  ])
    expect(generate('invalid', '--db', 'none', ...flags).stderr).toContain(
      'require PostgreSQL',
    )
  expect(await readdir(root)).not.toContain('invalid')
  for (const [name, ...args] of [
    ['api'],
    ['next-app', '--frontend', 'next'],
    ['start-app', '--frontend', 'tanstack-start'],
  ]) {
    const result = generate(name, '--db', 'none', ...args)
    expect(result.status, result.stderr).toBe(0)
    const project = path.join(root, name)
    const api = args.length ? 'apps/api/' : ''
    const entries = await readdir(project, {
      recursive: true,
      withFileTypes: true,
    })
    const excluded =
      /postgres|database_url|better[-_]auth|drizzle|prisma|db:(?:generate|migrate)|auth:generate|\/api\/auth/i
    for (const entry of entries) {
      const file = path.join(entry.parentPath, entry.name)
      expect(path.relative(project, file)).not.toMatch(
        /(?:^|[/\\])(?:database|auth|drizzle|prisma|migrations|dashboard)(?:[/\\]|$)|env\.cli\.ts/,
      )
      if (entry.isFile())
        expect(await readFile(file, 'utf8'), file).not.toMatch(excluded)
    }
    const env = await readFile(path.join(project, api + '.env'), 'utf8')
    expect(env.trim().split('\n')).toEqual([
      args.length ? 'API_PORT=3001' : 'PORT=3000',
      'RATE_LIMIT_MAX=100',
      'RATE_LIMIT_TTL_MS=60000',
    ])
    const pkg = JSON.parse(
      await readFile(path.join(project, api + 'package.json'), 'utf8'),
    )
    expect({ ...pkg.dependencies, ...pkg.devDependencies }).not.toHaveProperty(
      'pg',
    )
    expect({ ...pkg.dependencies, ...pkg.devDependencies }).not.toHaveProperty(
      '@types/pg',
    )
    expect(
      await readFile(
        path.join(project, api + 'src/health/health.controller.ts'),
        'utf8',
      ),
    ).toContain("status: 'ok'")
  }
  expect(
    await readdir(path.join(root, 'sessions/src/database/schema')),
  ).toContain('auth.schema.ts')
})

it('keeps fixed templates isolated across repeated layout, ORM, auth and tooling choices', async () => {
  const root = await workspace()
  const fixed = JSON.parse(runCli(root, '--choices-json').stdout).fields
  const agent = JSON.parse(
    runCli(root, '--mode', 'agent', '--choices-json').stdout,
  ).fields
  expect(fixed).toEqual(agent)
  expect(fixed.responses).toBeUndefined()
  for (const mode of ['fixed', 'agent']) {
    for (const flag of [
      '--organization',
      '--admin',
      '--bearer',
      '--jwt',
      '--cross-subdomain-cookies',
    ])
      for (const unavailable of [
        ['--auth', 'none'],
        ['--db', 'none'],
      ])
        expect(
          runCli(
            root,
            'bad',
            '--mode',
            mode,
            flag,
            'yes',
            '--yes',
            ...unavailable,
          ).stderr,
        ).toMatch(/requires? Better Auth/)
    expect(
      runCli(
        root,
        'bad',
        '--mode',
        mode,
        '--db',
        'none',
        '--posts',
        'yes',
        '--yes',
      ).stderr,
    ).toMatch(/require.*PostgreSQL/)
  }
  for (const [name, args] of [
    [
      'sessions',
      [
        '--setup',
        'fullstack',
        '--frontend',
        'next',
        '--http',
        'node',
        '--orm',
        'prisma',
        '--docs',
        'swagger',
      ],
    ],
    [
      'plain',
      [
        '--mode',
        'fixed',
        '--auth',
        'none',
        '--http',
        'express',
        '--validation',
        'class-validator',
        '--formatter',
        'prettier',
      ],
    ],
    [
      'start',
      ['--frontend', 'tanstack-start', '--auth', 'none', '--docs', 'scalar'],
    ],
  ] as const) {
    const result = runCli(
      root,
      name,
      '--yes',
      '--no-git',
      '--no-install',
      ...args,
    )
    expect(result.status, result.stderr).toBe(0)
    const dir = path.join(root, name)
    const api = name === 'plain' ? dir : path.join(dir, 'apps/api')
    const rootFiles = await readdir(dir)
    expect(rootFiles).toContain('package-lock.json')
    expect(rootFiles).not.toContain('.better-nest')
    expect(rootFiles).not.toContain('node_modules')
    const pkg = JSON.parse(
      await readFile(path.join(api, 'package.json'), 'utf8'),
    )
    const files = await readdir(path.join(api, 'src'))
    expect(files.includes('auth')).toBe(name === 'sessions')
    expect(
      Object.keys(pkg.dependencies).filter((k) =>
        k.startsWith('@nestjs/platform-'),
      ),
    ).toEqual([
      '@nestjs/platform-' +
        (name === 'sessions'
          ? 'node'
          : name === 'plain'
            ? 'express'
            : 'fastify'),
    ])
    const nest = JSON.parse(
      await readFile(path.join(api, 'nest-cli.json'), 'utf8'),
    )
    expect(nest.compilerOptions.plugins).toEqual(
      name === 'plain'
        ? undefined
        : [{ name: '@nestjs/swagger', options: { esmCompatible: true } }],
    )
    const main = await readFile(path.join(api, 'src/main.ts'), 'utf8')
    expect(main).toContain('Application: ')
    expect(main.includes('API docs: ')).toBe(name !== 'plain')
    expect(main.includes('Better Auth docs: ')).toBe(name === 'sessions')
    const controller = await readFile(
      path.join(api, 'src/app.controller.ts'),
      'utf8',
    )
    expect(controller.includes('@ApiOperation')).toBe(name !== 'plain')
    if (name === 'sessions') {
      const auth = await readFile(path.join(api, 'src/auth/auth.ts'), 'utf8')
      expect(auth).toContain('openAPI(')
      expect(auth).toContain('env.ENABLE_DOCS')
    }
    expect('better-auth' in pkg.dependencies).toBe(name === 'sessions')
    expect('drizzle-orm' in pkg.dependencies).toBe(name !== 'sessions')
    expect('@prisma/client' in pkg.dependencies).toBe(name === 'sessions')
    expect('class-validator' in pkg.dependencies).toBe(name === 'plain')
    expect('prettier' in pkg.devDependencies).toBe(name === 'plain')
    expect(rootFiles.includes('apps')).toBe(name !== 'plain')
    if (name !== 'plain') {
      const web = await readdir(path.join(dir, 'apps/web/src'))
      expect(web.includes('proxy.ts')).toBe(name === 'sessions')
      expect(web.includes('routes')).toBe(name === 'start')
    }
  }
  const failed = runCli(root, 'plain', '--mode', 'fixed', '--yes')
  expect(failed.status).toBe(1)
  expect(failed.stderr).toContain('empty project directory')
})

it.each([
  { orm: 'drizzle', admin: true, jwt: false, posts: true },
  { orm: 'drizzle', admin: false, jwt: true, posts: false },
  { orm: 'prisma', admin: true, jwt: true, posts: true },
  { orm: 'prisma', admin: false, jwt: false, posts: false },
])(
  'renders only the selected fixed integrations for $orm admin=$admin jwt=$jwt posts=$posts',
  async ({ orm, admin, jwt, posts }) => {
    const root = await workspace()
    const toggle = (value: boolean) => (value ? 'yes' : 'no')
    const result = runCli(
      root,
      'demo',
      '--yes',
      '--no-install',
      '--frontend',
      'tanstack-start',
      '--validation',
      'class-validator',
      '--orm',
      orm,
      '--auth',
      'better-auth',
      '--bearer',
      toggle(jwt),
      '--admin',
      toggle(admin),
      '--jwt',
      toggle(jwt),
      '--cross-subdomain-cookies',
      toggle(admin),
      '--posts',
      toggle(posts),
      '--organization',
      toggle(posts),
      '--docker',
      toggle(posts),
      '--hooks',
      toggle(posts),
    )
    expect(result.status, result.stderr).toBe(0)
    const project = path.join(root, 'demo')
    const api = path.join(project, 'apps/api')
    const web = path.join(project, 'apps/web')
    const read = (dir: string, file: string) =>
      readFile(path.join(dir, file), 'utf8')
    const app = await read(api, 'src/app.module.ts')
    expect(
      app.match(/from ['"]\.\/config\/env\.validation\.js['"]/g),
    ).toHaveLength(1)
    const main = await read(api, 'src/main.ts')
    expect(main).toMatch(
      /from ['"]nestjs-pino['"];?\n\nimport .*['"]\.\/app.module.js/,
    )
    const authTests = await read(api, 'test/auth.e2e-spec.ts')
    expect(authTests.includes("it('accepts session cookies")).toBe(true)
    expect(authTests.includes("it('accepts the issued bearer")).toBe(jwt)
    expect(authTests.includes("it('issues a session JWT")).toBe(jwt)
    expect(authTests.includes("it('denies admin access")).toBe(admin)
    const rootPkg = JSON.parse(await read(project, 'package.json'))
    expect(rootPkg.scripts['format:check']).toBe('oxfmt --check .')
    if (posts) {
      const service = await read(api, 'src/posts/posts.service.ts')
      expect(service).toMatch(/constructor[^\n]+\{\}\n\n  (async )?create/)
      expect(service).toMatch(/\n  }\n\n  list\(/)
      for (const file of ['create', 'update']) {
        const dto = await read(api, 'src/posts/dto/' + file + '-post.dto.ts')
        expect(dto).toMatch(/@IsString\(\)\n  @Length\(1, 120\)\n  title/)
        expect(dto).toMatch(/string;?\n\n  @/)
      }
      expect(await read(api, 'src/dto/greeting-query.dto.ts')).toMatch(
        /@IsOptional\(\)\n  @IsString\(\)\n  @Length\(1, 80\)\n  name/,
      )
      expect(await read(project, 'compose.yaml')).toContain(
        '- -e\n        - >-\n',
      )
      if (orm === 'prisma') {
        expect(await read(api, 'src/database/prisma.service.ts')).toMatch(
          /\n  }\n\n  async checkReadiness/,
        )
      }
    }
    const auth = await read(api, 'src/auth/auth.ts')
    expect(auth.includes('organization()')).toBe(posts)
    expect(authTests.includes('limits organization membership')).toBe(posts)
    expect(auth.includes('jwt({')).toBe(jwt)
    expect(auth.includes('bearer()')).toBe(jwt)
    expect(auth.includes('admin()')).toBe(admin)
    expect(auth.includes('crossSubDomainCookies')).toBe(admin)
    const client = await read(web, 'src/lib/auth-client.ts')
    expect(client.includes('organizationClient()')).toBe(posts)
    expect(client.includes('jwtClient()')).toBe(jwt)
    expect(client.includes('adminClient()')).toBe(admin)
    expect((await readdir(path.join(api, 'src'))).includes('posts')).toBe(posts)
    expect(
      (await read(api, 'src/app.module.ts')).includes('TransformInterceptor'),
    ).toBe(false)
    expect(
      (await readdir(path.join(web, 'src/routes'))).includes(
        'api.posts.$id.ts',
      ),
    ).toBe(posts)
    if (orm === 'drizzle') {
      const { tables } = JSON.parse(
        await read(api, 'drizzle/meta/0000_snapshot.json'),
      )
      expect(Boolean(tables['public.user'].columns.role)).toBe(admin)
      expect(Boolean(tables['public.jwks'])).toBe(jwt)
      expect(Boolean(tables['public.posts'])).toBe(posts)
      expect(Boolean(tables['public.organization'])).toBe(posts)
    } else {
      const models = await read(api, 'prisma/models/auth.prisma')
      expect(models.includes('impersonatedBy')).toBe(admin)
      expect(models.includes('model Jwks')).toBe(jwt)
      expect(models.includes('model Organization')).toBe(posts)
      expect(
        (await readdir(path.join(api, 'prisma/models'))).includes(
          'post.prisma',
        ),
      ).toBe(posts)
    }
    const files = await readdir(project)
    expect(files.includes('.husky')).toBe(posts)
    expect(files.includes('compose.yaml')).toBe(posts)
    if (posts) {
      expect(await read(project, 'compose.yaml')).toContain(
        'condition: service_completed_successfully',
      )
      expect(await read(api, 'Dockerfile')).toContain(
        'npm ci --omit=dev --workspace @app/api',
      )
      expect(await read(web, 'Dockerfile')).toContain(
        '.output/server/index.mjs',
      )
      expect(await read(project, '.husky/pre-commit')).toContain(
        'npm run lint:staged',
      )
    }
  },
)

it('renders a public Posts migration without any auth tables', async () => {
  const root = await workspace()
  const result = runCli(
    root,
    'public-api',
    '--yes',
    '--no-install',
    '--no-git',
    '--orm',
    'drizzle',
    '--auth',
    'none',
    '--posts',
    'yes',
  )
  expect(result.status, result.stderr).toBe(0)
  const dir = path.join(root, 'public-api/drizzle')
  const snapshot = JSON.parse(
    await readFile(path.join(dir, 'meta/0000_snapshot.json'), 'utf8'),
  )
  expect(Object.keys(snapshot.tables)).toEqual(['public.posts'])
  expect(snapshot._meta.tables).toEqual({})
  const sql = await readFile(path.join(dir, '0000_baseline.sql'), 'utf8')
  expect(sql.match(/CREATE TABLE "[^"]+"/g)).toEqual(['CREATE TABLE "posts"'])
})

it.each(['fixed', 'agent'])(
  'scaffolds both frontend-only frameworks without an upstream in %s mode',
  async (mode) => {
    const root = await workspace()
    for (const frontend of ['next', 'tanstack-start']) {
      const result = runCli(
        root,
        frontend,
        '--mode',
        mode,
        '--setup',
        'frontend-only',
        '--frontend',
        frontend,
        '--docker',
        'yes',
        '--no-git',
        '--no-install',
        '--yes',
        '--agent',
        'codex',
        ...(mode === 'agent' ? ['--handoff'] : []),
      )
      expect(result.status, result.stderr).toBe(0)
      const dir = path.join(root, frontend)
      const read = (file: string) => readFile(path.join(dir, file), 'utf8')
      const files = await readdir(dir)
      expect(files).not.toContain('apps')
      expect(files).not.toContain('turbo.json')
      expect(files).not.toContain('.git')
      const pkg = JSON.parse(await read('package.json'))
      expect(pkg.workspaces).toBeUndefined()
      expect(pkg.devDependencies.turbo).toBeUndefined()
      expect(await read('components.json')).toContain('css')
      expect(await read('compose.yaml')).not.toMatch(/API_ORIGIN|apps\/api/)
      expect(await read('Dockerfile')).not.toMatch(/API_ORIGIN|apps\/api/)
      if (frontend === 'next')
        expect(await read('next.config.ts')).not.toContain('rewrites')
      else
        expect(await readdir(path.join(dir, 'src/routes'))).toEqual([
          '__root.tsx',
          'index.tsx',
        ])
      if (mode === 'agent') {
        expect(runCli(root, 'resume', frontend, '--handoff').status).toBe(0)
        expect(await read('.better-nest/BUILD.md')).toContain('repository root')
        await writeFile(path.join(dir, 'package-lock.json'), '{}')
        const verify = spawnSync(
          process.execPath,
          ['.better-nest/verify.mjs', '--finish'],
          { cwd: dir, encoding: 'utf8' },
        )
        expect(verify.status, verify.stderr).toBe(0)
        expect(await readdir(dir)).not.toContain('.better-nest')
      }
    }
  },
)

it.each(['fixed', 'agent'])(
  'keeps separate repositories independently movable in %s mode',
  async (mode) => {
    const root = await workspace()
    const catalog = JSON.parse(
      runCli(root, '--mode', mode, '--choices-json').stdout,
    )
    expect(catalog.fields.layout.when).toEqual({ setup: 'fullstack' })
    expect(
      runCli(
        root,
        'wrong',
        '--setup',
        'frontend-only',
        '--layout',
        'separate',
        '--yes',
      ).status,
    ).toBe(1)
    for (const git of [true, false]) {
      const name = git ? 'shop' : 'other'
      const result = runCli(
        root,
        name,
        '--mode',
        mode,
        '--setup',
        'fullstack',
        '--layout',
        'separate',
        '--frontend',
        'next',
        '--agent',
        'codex',
        '--yes',
        '--no-install',
        '--organization',
        'yes',
        '--docker',
        'yes',
        ...(git ? ['--hooks', 'yes'] : ['--no-git']),
        ...(mode === 'agent' ? ['--handoff'] : []),
      )
      expect(result.status, result.stderr).toBe(0)
      const parent = path.join(root, name)
      const names = [name + '-api', name + '-web']
      expect(await readdir(parent)).toEqual(names)
      if (mode === 'agent') {
        expect(result.stdout).toContain(names[0] + '/.better-nest/BUILD.md')
        expect(result.stdout).toContain(names[1] + '/.better-nest/BUILD.md')
        const resumed = runCli(root, 'resume', name, '--handoff')
        expect(resumed.status, resumed.stderr).toBe(0)
      }
      for (const [index, repo] of names.entries()) {
        const dest = path.join(root, 'relocated-' + repo)
        await mkdir(dest)
        await rename(path.join(parent, repo), path.join(dest, repo))
        const dir = path.join(dest, repo)
        const read = (file: string) => readFile(path.join(dir, file), 'utf8')
        const files = await readdir(dir)
        expect(files.includes('.git')).toBe(git)
        expect(files.includes('.husky')).toBe(git)
        expect(files).not.toContain('turbo.json')
        const manifest = JSON.parse(await read('package.json'))
        expect(manifest.name).toBe(repo)
        expect(manifest.workspaces).toBeUndefined()
        if (mode === 'fixed') expect(files).toContain('package-lock.json')
        if (index === 1) {
          expect(await read('src/lib/auth-client.ts')).toContain(
            'organizationClient',
          )
          expect(await read('.env.example')).toBe(
            'API_ORIGIN=http://localhost:3001\n',
          )
          expect(await read('Dockerfile')).not.toMatch(/apps\/|--workspace/)
          expect(await read('compose.yaml')).toContain('DOCKER_API_ORIGIN')
        } else if (mode === 'fixed') {
          expect(await read('.env.example')).toContain('PORT=3001')
          expect(await read('compose.yaml')).toContain('APP_PORT:-3001}:3001')
        }
        if (mode === 'agent') {
          const resumed = runCli(dest, 'resume', repo, '--handoff')
          expect(resumed.status, resumed.stderr).toBe(0)
          expect(await read('.better-nest/BUILD.md')).toContain('3001')
        }
      }
    }
  },
)
