// Use --cli-only for the tarball check. The full app checks also require Docker.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { access, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

if (!process.argv[2]) throw new Error('Pass the npm pack tarball to check.')
const tarball = path.resolve(process.argv[2])
const dir = await mkdtemp(path.join(tmpdir(), 'bn-release-'))
const bin = path.join(dir, 'node_modules/.bin/bn')
const run = (cmd, args, cwd = dir, options = {}) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', ...options })
const output = (cmd, args) =>
  run(cmd, args, dir, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
const generate = (name, ...choices) =>
  run(bin, [
    name,
    '--mode',
    'fixed',
    '--yes',
    '--agent',
    'other',
    '--no-git',
    '--no-install',
    ...choices,
  ])
const npm = (cwd, ...args) => run('npm', args, cwd)
const origin = (port) => 'http://127.0.0.1:' + port

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  )
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function stopServer(child) {
  try {
    process.kill(-child.pid, 'SIGTERM')
  } catch (err) {
    if (err.code !== 'ESRCH') throw err
  }
  if (child.exitCode === null && child.signalCode === null)
    await new Promise((resolve) => child.once('exit', resolve))
}

async function withServer(cwd, script, env, health, check) {
  const child = spawn('npm', ['run', script], {
    cwd,
    env: { ...process.env, ...env },
    detached: true,
    stdio: 'inherit',
  })
  try {
    const deadline = Date.now() + 120_000
    while (true) {
      if (child.exitCode !== null || child.signalCode)
        throw new Error(script + ' exited before readiness')
      const result = await fetch(health, {
        signal: AbortSignal.timeout(2000),
      }).catch(() => null)
      if (result?.ok) break
      if (Date.now() >= deadline)
        throw new Error('Timed out waiting for ' + health)
      await delay(500)
    }
    await check()
  } finally {
    await stopServer(child)
  }
}

async function checkFullstack() {
  const app = path.join(dir, 'sessions')
  generate(
    'sessions',
    '--frontend',
    'next',
    '--db',
    'postgres',
    '--orm',
    'prisma',
    '--auth',
    'better-auth',
  )
  npm(app, 'ci')
  npm(app, 'run', 'env:init', '--workspace', '@app/api')
  const cid = output('docker', [
    'run',
    '-d',
    '--rm',
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_PASSWORD=local_dev',
    '-e',
    'POSTGRES_DB=app',
    'postgres:17-alpine',
  ])
  try {
    for (let i = 0; ; i++) {
      try {
        run(
          'docker',
          [
            'exec',
            cid,
            'pg_isready',
            '-h',
            '127.0.0.1',
            '-U',
            'postgres',
            '-d',
            'app',
          ],
          dir,
          { stdio: 'ignore' },
        )
        break
      } catch (error) {
        if (i >= 60) throw error
        await delay(500)
      }
    }
    const host = output('docker', ['port', cid, '5432/tcp'])
    const api = await freePort()
    let web = await freePort()
    while (web === api) web = await freePort()
    const base = origin(web)
    const env = {
      ...process.env,
      DATABASE_URL: 'postgresql://postgres:local_dev@' + host + '/app',
      API_PORT: String(api),
      PORT: String(web),
      API_ORIGIN: origin(api),
      BETTER_AUTH_URL: base,
    }
    run('npm', ['run', 'db:migrate', '--workspace', '@app/api'], app, { env })
    await withServer(app, 'dev', env, base + '/api/health', async () => {
      const user = {
        email: randomUUID() + '@example.org',
        password: randomUUID(),
        name: 'RC test',
      }
      let cookie
      for (const action of ['sign-up', 'sign-in']) {
        const result = await fetch(base + '/api/auth/' + action + '/email', {
          method: 'POST',
          headers: { origin: base, 'content-type': 'application/json' },
          body: JSON.stringify(user),
        })
        assert.equal(result.status, 200, action)
        cookie = result.headers
          .getSetCookie()
          .map((v) => v.split(';')[0])
          .join('; ')
        assert.ok(cookie)
      }
      const me = await fetch(base + '/api/me', { headers: { cookie } })
      assert.equal(me.status, 200)
      assert.equal((await me.json()).email, user.email)
    })
  } finally {
    run('docker', ['stop', cid])
  }
}

async function checkStandalone() {
  const app = path.join(dir, 'plain')
  generate('plain', '--setup', 'standalone', '--db', 'none')
  // Inspect the pristine scaffold, including its real lockfile, before npm adds dependencies.
  const leftover =
    /DATABASE_URL|BETTER_AUTH|better-auth|drizzle|prisma|postgres|db:(generate|migrate)|\/api\/auth/i
  for (const entry of await readdir(app, {
    recursive: true,
    withFileTypes: true,
  })) {
    const file = path.join(entry.parentPath, entry.name)
    assert.doesNotMatch(
      path.relative(app, file),
      /(^|\/)(auth|database|drizzle|prisma|migrations)(\/|$)/,
    )
    if (entry.isFile())
      assert.doesNotMatch(
        await readFile(file, 'utf8'),
        leftover,
        path.relative(app, file),
      )
  }
  npm(app, 'ci')
  npm(app, 'run', 'env:init')
  const port = await freePort()
  const health = origin(port) + '/health'
  await withServer(
    app,
    'start:dev',
    { PORT: String(port) },
    health,
    async () => {
      assert.deepEqual(await (await fetch(health)).json(), { status: 'ok' })
    },
  )
}

try {
  // Keep ambient development settings out of both generated applications.
  for (const key of Object.keys(process.env))
    if (
      /^(DATABASE_URL$|PG(?:HOST|PORT|DATABASE|USER|PASSWORD)$|BETTER_AUTH_|PRISMA_SCHEMA_ENGINE_BINARY$)/.test(
        key,
      )
    )
      delete process.env[key]
  npm(dir, 'install', '--no-save', tarball)
  const manifest = JSON.parse(
    await readFile(
      path.join(dir, 'node_modules/create-better-nest/package.json'),
      'utf8',
    ),
  )
  assert.equal(output(bin, ['--version']), manifest.version)
  const choices = (mode) =>
    JSON.parse(output(bin, ['--mode', mode, '--choices-json'])).fields
  const fields = choices('fixed')
  assert.ok(fields.setup && fields.http && fields.orm, 'Missing stack choices')
  assert.deepEqual(fields, choices('agent'))
  const installed = path.join(dir, 'node_modules/create-better-nest')
  for (const file of [
    'agent/SKILL.md',
    'agent/recipes/build.md',
    'fixed/versions.json',
    'fixed/api/src/main.ts.hbs',
  ]) {
    await access(path.join(installed, file))
  }
  const errors = []
  const apps = process.argv.includes('--cli-only')
    ? []
    : [checkFullstack, checkStandalone]
  for (const test of apps) {
    try {
      await test()
      console.log('Passed ' + test.name)
    } catch (error) {
      console.error('Failed ' + test.name + ': ' + error.message)
      errors.push(error)
    }
  }
  if (errors.length)
    throw new AggregateError(errors, 'Packed CLI release checks failed')
} finally {
  await rm(dir, { recursive: true, force: true })
}
