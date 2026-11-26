// Run from a generated project. All database writes go to a fresh local test container.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'

async function availablePort() {
  const server = createServer()
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  )
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function waitUntil(description, check) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await check()) return
    await delay(500)
  }
  throw new Error(`Timed out waiting for ${description}`)
}

async function checkSession(origin) {
  const request = (route, options) =>
    fetch(origin + route, {
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
      ...options,
    })
  assert.equal((await request('/me')).status, 401, 'anonymous GET /me')
  const email = `preview-${randomBytes(8).toString('hex')}@example.org`
  const password = randomBytes(24).toString('hex')
  const credentials = { email, password, name: 'Preview user' }
  for (const operation of ['sign-up', 'sign-in']) {
    const response = await request(`/api/auth/${operation}/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(credentials),
    })
    assert.ok(response.ok, `${operation} returned HTTP ${response.status}`)
    if (operation === 'sign-in') {
      const cookie = response.headers
        .getSetCookie()
        .map((header) => header.split(';')[0])
        .join('; ')
      assert.ok(cookie, 'sign-in must issue a session cookie')
      const me = await request('/me', { headers: { cookie } })
      assert.equal(me.status, 200, 'authenticated GET /me')
      assert.equal(
        (await me.json()).email,
        email,
        'GET /me must identify the signed-in user',
      )
    }
  }
  return email
}

async function verify() {
  const config = JSON.parse(
    await readFile('better-nest.json', 'utf8').catch(() => {
      throw new Error(
        'Run bn verify from the generated Better Nest preview project.',
      )
    }),
  )
  if (
    config.recipeVersion !== 1 ||
    config.pm !== 'npm' ||
    config.db !== 'postgres' ||
    !['better-auth', 'none'].includes(config.auth)
  )
    throw new Error('Unsupported Better Nest preview configuration.')

  // The standalone verifier travels alongside the confirmed plan. The CLI can
  // find the same plan beside a freshly scaffolded project.
  const manifests = [
    path.join(import.meta.dirname, 'better-nest.json'),
    path.resolve(
      '..',
      '.better-nest-' + path.basename(process.cwd()),
      'better-nest.json',
    ),
  ]
  for (const file of new Set(manifests)) {
    const original = await readFile(file, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (original !== undefined) {
      const expected = JSON.parse(original)
      for (const key of Object.keys(expected))
        assert.deepEqual(
          config[key],
          expected[key],
          `Project settings differ from the confirmed handoff (${key}).`,
        )
      break
    }
  }

  // npm is a command shim on Windows. Every argument here is a fixed CLI literal.
  const runNpm = (args, env = process.env, stdio = 'inherit') => {
    if (process.platform === 'win32')
      execFileSync('cmd.exe', ['/d', '/c', 'npm', ...args], { env, stdio })
    else execFileSync('npm', args, { env, stdio })
  }
  runNpm(['ci', '--strict-peer-deps', '--engine-strict'])
  runNpm(['ls', '--all'], process.env, ['ignore', 'ignore', 'inherit'])
  runNpm(['run', 'build'])

  const password = randomBytes(24).toString('hex')
  const pgEnv = { ...process.env, POSTGRES_PASSWORD: password }
  const docker = (args, opts = {}) =>
    execFileSync('docker', args, {
      encoding: 'utf8',
      env: pgEnv,
      ...opts,
    }).trim()
  const container = docker([
    'run',
    '--detach',
    '--env',
    'POSTGRES_PASSWORD',
    '--publish',
    '127.0.0.1::5432',
    'postgres:17-alpine',
  ])
  let app
  const cleanup = () => {
    app?.kill()
    docker(['rm', '--force', container])
  }
  const interrupt = () => {
    try {
      cleanup()
    } finally {
      process.exit(1)
    }
  }
  process.once('SIGINT', interrupt)
  process.once('SIGTERM', interrupt)
  try {
    await waitUntil('PostgreSQL', () => {
      try {
        docker(
          [
            'exec',
            container,
            'pg_isready',
            '-h',
            '127.0.0.1',
            '-U',
            'postgres',
          ],
          { stdio: ['ignore', 'pipe', 'ignore'] },
        )
        return true
      } catch {
        return false
      }
    })
    const address = docker(['port', container, '5432/tcp'])
    assert.match(address, /^127\.0\.0\.1:\d+$/)
    const port = await availablePort()
    const origin = `http://127.0.0.1:${port}`
    const env = {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: `postgres://postgres:${password}@${address}/postgres`,
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      BETTER_AUTH_URL: origin,
    }
    runNpm(['run', 'db:migrate'], env)
    const tableCount = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-Atc',
      "SELECT count(*) FROM pg_tables WHERE schemaname !~ '^pg_' AND schemaname <> 'information_schema'",
    ])
    assert.ok(
      Number(tableCount) > 0,
      'Migration did not create any application or migration tables',
    )
    app = spawn('node', ['dist/main.js'], { env, stdio: 'inherit' })
    let startError
    app.on('error', (error) => {
      startError = error
    })
    await waitUntil('GET /health', async () => {
      if (startError) throw startError
      if (app.exitCode !== null || app.signalCode)
        throw new Error('Application exited before becoming healthy')
      return fetch(origin + '/health', {
        redirect: 'error',
        signal: AbortSignal.timeout(1000),
      }).then(
        (response) => response.status === 200,
        () => false,
      )
    })
    if (config.auth === 'better-auth') {
      const email = await checkSession(origin)
      const rows = docker([
        'exec',
        container,
        'pg_dump',
        '-U',
        'postgres',
        '--data-only',
        'postgres',
      ])
      assert.ok(
        rows.includes(email),
        'The signed-up account was not persisted in the test database',
      )
    }
    docker(['stop', '--time', '1', container])
    const offline = await fetch(origin + '/health', {
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    })
    assert.ok(
      offline.status >= 500,
      `GET /health returned ${offline.status} with PostgreSQL stopped`,
    )
    console.log(
      'Verified clean install, dependency tree, build, migration and database health' +
        (config.auth === 'better-auth'
          ? ', including anonymous and authenticated requests.'
          : '.'),
    )
  } finally {
    process.off('SIGINT', interrupt)
    process.off('SIGTERM', interrupt)
    cleanup()
  }
}

verify().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
