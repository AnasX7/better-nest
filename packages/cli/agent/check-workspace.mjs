// Direct dependencies describe a workspace's choices; transitive tooling can use other stacks.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFile, writeFile, rm } from 'node:fs/promises'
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
    'mongoose',
    '@nestjs/mongoose',
    'better-sqlite3',
    'class-validator',
    '@nestjs/swagger',
    '@scalar/nestjs-api-reference',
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
    'husky',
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
  if (config.auth === 'none') {
    for (const name of [
      'auth',
      'better-auth',
      '@thallesp/nestjs-better-auth',
      '@better-auth/drizzle-adapter',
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
      ((scope === 'web' || key.startsWith('NEXT_PUBLIC_')) &&
        ['DATABASE_URL', 'BETTER_AUTH_SECRET'].includes(name))
    assert.ok(!unselected, `Unselected setting ${key} in ${file}`)
  }
}

// npm is a command shim on Windows. Arguments are fixed CLI literals.
export function runNpm(
  args,
  env = process.env,
  stdio = 'inherit',
  cwd = process.cwd(),
  timeout,
) {
  const options = { env, stdio, cwd, timeout }
  if (process.platform === 'win32')
    execFileSync('cmd.exe', ['/d', '/c', 'npm', ...args], options)
  else execFileSync('npm', args, options)
}

// Exercise the saved root scripts and Turbo configuration inside the scratch checkout.
// Each short-lived task reports only presence and equality with disposable values.
export async function checkTaskEnvironment(root, config) {
  const scratch = path.dirname(root)
  const probe = path.join(scratch, 'check-task-env.cjs')
  const values = {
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
      runNpm(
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
            (key === 'DATABASE_URL' || config.auth === 'better-auth')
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
