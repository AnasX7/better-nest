// Direct dependencies describe a workspace's choices; transitive tooling can use other stacks.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { access, readdir, readFile, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'

export function checkPackage(pkg, config, scope, file) {
  const dependencies = {
    ...pkg.dependencies,
    ...pkg.devDependencies,
    ...(config.recipeVersion >= 6 && pkg.optionalDependencies),
    ...(config.recipeVersion >= 6 && pkg.peerDependencies),
  }
  const excluded = [
    ...['express', 'fastify', 'node']
      .filter((adapter) => adapter !== config.http)
      .map((adapter) => '@nestjs/platform-' + adapter),
    ...(config.recipeVersion >= 16 &&
    (config.orm !== 'prisma' || scope !== 'api')
      ? [
          'prisma',
          '@prisma/client',
          '@prisma/adapter-pg',
          '@better-auth/prisma-adapter',
        ]
      : []),
    ...(config.recipeVersion >= 16 &&
    (config.orm !== 'drizzle' || scope !== 'api')
      ? ['drizzle-orm', 'drizzle-kit', '@better-auth/drizzle-adapter']
      : []),
    ...(config.db === 'none'
      ? ['pg', '@types/pg', 'postgres', '@nestjs/drizzle']
      : []),
    'mongoose',
    '@nestjs/mongoose',
    'better-sqlite3',
    ...(scope === 'api' &&
    config.validation === 'class-validator' &&
    config.recipeVersion >= 14
      ? []
      : ['class-validator']),
    ...(scope === 'api' && config.docs !== 'none' && config.recipeVersion >= 14
      ? []
      : ['@nestjs/swagger']),
    ...(scope === 'api' &&
    config.docs === 'scalar' &&
    config.recipeVersion >= 14
      ? []
      : ['@scalar/nestjs-api-reference']),
    ...(config.recipeVersion >= 14
      ? [
          'eslint',
          'eslint-config-next',
          config.formatter === 'oxfmt' ? 'prettier' : 'oxfmt',
        ]
      : []),
    '@t3-oss/env-nextjs',
    ...(config.recipeVersion >= 12 ? ['@t3-oss/env-core'] : []),
    ...(scope === 'web' && config.frontend === 'tanstack-start'
      ? ['next', 'next-devtools-mcp']
      : ['@tanstack/react-router', '@tanstack/react-start']),
    '@orpc/server',
    '@orpc/contract',
    '@nestjs/bullmq',
    '@nestjs/cache-manager',
    '@aws-sdk/client-s3',
    ...(config.recipeVersion >= 31
      ? config.hooks === 'yes' &&
        (scope === 'root' || config.arch === 'standalone')
        ? []
        : ['husky', 'lint-staged']
      : ['husky']),
    ...(config.recipeVersion >= 6
      ? [
          'mongodb',
          'sqlite3',
          'bullmq',
          'redis',
          'ioredis',
          'cache-manager',
          'swagger-ui-express',
          '@types/swagger-ui-express',
          ...Object.keys(dependencies).filter((name) =>
            name.startsWith('@orpc/'),
          ),
        ]
      : []),
    ...(scope === 'api' ? ['next', 'turbo'] : []),
    ...(scope === 'root' && config.frontend === 'tanstack-start'
      ? ['next']
      : []),
  ]
  for (const name of excluded)
    assert.ok(
      !Object.hasOwn(dependencies, name),
      `Unselected dependency ${name} in ${file}`,
    )
  if (config.db === 'none')
    for (const name of Object.keys(pkg.scripts ?? {}))
      assert.ok(
        !name.startsWith('db:'),
        `Unexpected database script ${name} in ${file}`,
      )
  if (config.auth === 'none') {
    for (const name of [
      'auth',
      'better-auth',
      '@thallesp/nestjs-better-auth',
      '@better-auth/drizzle-adapter',
      '@better-auth/prisma-adapter',
    ])
      assert.ok(
        !Object.hasOwn(dependencies, name),
        `Unexpected auth package: ${name} in ${file}`,
      )
    assert.ok(
      !pkg.scripts?.['auth:generate'],
      `Unexpected auth:generate in ${file}`,
    )
  }
}

export function checkEnvironmentExample(config, scope, file, settings) {
  for (const key of Object.keys(settings)) {
    const name = key.replace(/^NEXT_PUBLIC_/, '')
    const unselected =
      /^(REDIS_|S3_|VITE_)/.test(name) ||
      (config.recipeVersion >= 6 && /^(MONGO(?:DB)?_|SQLITE_)/.test(name)) ||
      (scope === 'api' && key.startsWith('NEXT_PUBLIC_')) ||
      (config.auth === 'none' && name.startsWith('BETTER_AUTH_')) ||
      (config.db === 'none' &&
        (name === 'DATABASE_URL' || name.startsWith('POSTGRES_'))) ||
      ((scope === 'web' || key.startsWith('NEXT_PUBLIC_')) &&
        ['DATABASE_URL', 'BETTER_AUTH_SECRET'].includes(name))
    assert.ok(!unselected, `Unselected setting ${key} in ${file}`)
  }
}

// npm is a command shim on Windows. Arguments are fixed CLI literals.
export function runManager(
  pm,
  args,
  env = process.env,
  stdio = 'inherit',
  cwd = process.cwd(),
  timeout,
) {
  const options = { env, stdio, cwd, timeout }
  if (process.platform === 'win32')
    execFileSync('cmd.exe', ['/d', '/c', pm, ...args], options)
  else execFileSync(pm, args, options)
}

// Exercise the saved root scripts and Turbo configuration inside the scratch checkout.
// Each short-lived task reports only presence and equality with disposable values.
export async function checkTaskEnvironment(root, config) {
  const scratch = path.dirname(root)
  const probe = path.join(scratch, 'check-task-env.cjs')
  const cookieSettings =
    config.recipeVersion >= 29
      ? {
          BETTER_AUTH_COOKIE_DOMAIN: 'example.test',
          BETTER_AUTH_TRUSTED_ORIGINS: 'https://admin.example.test',
        }
      : {}
  const values = {
    ...cookieSettings,
    DATABASE_URL: 'postgresql://localhost/' + randomBytes(12).toString('hex'),
    BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    BETTER_AUTH_URL: 'http://localhost/' + randomBytes(12).toString('hex'),
  }
  await writeFile(
    probe,
    `const fs = require('node:fs')
const path = require('node:path')
const states = {}
for (const [key, expected] of Object.entries(${JSON.stringify(values)})) {
  states[key] = process.env[key] === undefined ? 'absent' : process.env[key] === expected ? 'forwarded' : 'overridden'
}
fs.writeFileSync(path.join(__dirname, process.argv[2] + '.json'), JSON.stringify(states))
`,
  )
  const originals = new Map()
  try {
    for (const scope of ['api', 'web']) {
      const file = path.join(root, 'apps', scope, 'package.json')
      const original = await readFile(file, 'utf8')
      originals.set(file, original)
      const pkg = JSON.parse(original)
      for (const script of ['dev', 'start:prod'])
        pkg.scripts[script] = 'node ../../../check-task-env.cjs ' + scope
      await writeFile(file, JSON.stringify(pkg))
    }
    for (const task of ['dev', 'start']) {
      runManager(
        config.pm ?? 'npm',
        ['run', task],
        { ...process.env, ...values, CI: 'true', TURBO_FORCE: 'true' },
        'inherit',
        root,
        60_000,
      )
      for (const scope of ['api', 'web']) {
        const report = path.join(scratch, scope + '.json')
        const states = JSON.parse(await readFile(report, 'utf8'))
        await rm(report)
        for (const key of Object.keys(values)) {
          const needed =
            scope === 'api' &&
            (key === 'DATABASE_URL'
              ? config.db !== 'none'
              : Object.hasOwn(cookieSettings, key)
                ? config.crossSubdomainCookies === 'yes'
                : config.auth === 'better-auth')
          assert.equal(
            states[key],
            needed ? 'forwarded' : 'absent',
            `${scope} task ${task} must ${needed ? 'receive' : 'exclude'} ${key}`,
          )
        }
      }
    }
  } finally {
    for (const [file, original] of originals) await writeFile(file, original)
    await rm(probe, { force: true })
  }
}

export async function checkPreCommit(config, directory, files) {
  const pkg = JSON.parse(
    await readFile(path.join(directory, 'package.json'), 'utf8'),
  )
  const enabled = config.hooks === 'yes'
  const owner = enabled && directory === '.'
  assert.equal(
    files.includes('.husky'),
    owner,
    'Unexpected Husky layout in ' + directory,
  )
  assert.equal(
    Boolean(pkg['lint-staged']),
    enabled,
    'Unexpected lint-staged configuration in ' + directory,
  )
  assert.equal(
    Boolean(pkg.scripts?.['lint:staged']),
    owner,
    'Unexpected lint:staged script in ' + directory,
  )
  assert.equal(
    /husky/.test(pkg.scripts?.prepare ?? ''),
    owner,
    'Unexpected Husky prepare script in ' + directory,
  )
  for (const tool of ['husky', 'lint-staged'])
    assert.equal(
      Boolean(pkg.devDependencies?.[tool]),
      owner,
      'Unexpected ' + tool + ' dev dependency in ' + directory,
    )
  if (owner) {
    assert.equal(
      (await readFile('.husky/pre-commit', 'utf8')).trim(),
      config.pm + ' run lint:staged',
      'Pre-commit must use the selected package manager',
    )
    if (
      config.install &&
      process.env.HUSKY !== '0' &&
      process.env.NODE_ENV !== 'production'
    ) {
      const hooksPath = execFileSync(
        'git',
        ['config', '--local', '--get', 'core.hooksPath'],
        { encoding: 'utf8' },
      ).trim()
      assert.equal(
        hooksPath,
        '.husky/_',
        'Install the project-local Husky hooks',
      )
      await access(path.join(hooksPath, 'pre-commit'))
    }
  }
}

export function checkToolingFiles(files, directory, formatter) {
  const unwanted =
    formatter === 'oxfmt'
      ? /^(?:\.prettier(?:rc|ignore)|prettier\.config)/
      : /^(?:\.oxfmt|oxfmt\.config)/
  for (const file of files)
    assert.ok(
      !/^(?:eslint\.config|\.eslint(?:rc|ignore))/.test(file) &&
        !unwanted.test(file),
      'Unselected tooling configuration in ' + directory + '/' + file,
    )
}

export async function checkTooling(root, config, lockfile) {
  const pm = config.pm
  const fullstack = config.arch === 'monorepo'
  const rootPkg = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8'),
  )
  assert.ok(
    rootPkg.packageManager?.startsWith(pm + '@'),
    'Root packageManager must match ' + pm,
  )
  await access(path.join(root, lockfile))
  if (fullstack && pm === 'pnpm')
    await readFile(path.join(root, 'pnpm-workspace.yaml'))
  for (const dir of fullstack ? ['apps/api', 'apps/web'] : ['.']) {
    const pkg = JSON.parse(
      await readFile(path.join(root, dir, 'package.json'), 'utf8'),
    )
    assert.ok(
      pkg.devDependencies?.oxlint && /\boxlint\b/.test(pkg.scripts?.lint),
      'Missing Oxlint in ' + dir,
    )
    const fmt = config.formatter
    assert.ok(
      pkg.devDependencies?.[fmt] &&
        ['format', 'format:check'].every((name) =>
          pkg.scripts?.[name]?.includes(fmt),
        ),
      'Missing ' + fmt + ' formatter scripts in ' + dir,
    )
  }
  const api = JSON.parse(await readFile('package.json', 'utf8'))
  const selected = [
    ...(config.recipeVersion >= 22
      ? [
          'nestjs-pino',
          'pino',
          'pino-http',
          '@nestjs/throttler',
          config.http === 'fastify' ? '@fastify/helmet' : 'helmet',
        ]
      : []),
    ...(config.validation === 'class-validator'
      ? ['class-validator', 'class-transformer']
      : []),
    ...(config.docs !== 'none' ? ['@nestjs/swagger'] : []),
    ...(config.docs === 'scalar' ? ['@scalar/nestjs-api-reference'] : []),
  ]
  for (const name of selected)
    assert.ok(api.dependencies?.[name], 'Missing runtime dependency: ' + name)
  const common = await readdir('src/common').catch((e) => {
    if (e.code === 'ENOENT') return []
    throw e
  })
  assert.equal(
    common.includes('openapi'),
    config.docs !== 'none',
    'src/common/openapi must match the docs choice',
  )
}
