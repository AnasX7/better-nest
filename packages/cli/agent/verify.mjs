// Run from a generated project. All database writes go to a fresh local test container.
import assert from 'node:assert/strict'
import { lockfileFor, apiScript, frozenInstall } from './package-manager.mjs'
import {
  runManager,
  checkPackage,
  checkPreCommit,
  checkTooling,
  checkToolingFiles,
  checkEnvironmentExample,
  checkTaskEnvironment,
} from './check-workspace.mjs'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import {
  appendFile,
  cp,
  mkdtemp,
  lstat,
  readFile,
  readdir,
  rm,
  symlink,
  stat,
  writeFile,
} from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { parseEnv } from 'node:util'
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

async function checkApiDefaults(startScript, startEnv, greetingPath, standard) {
  // Boot only the API for this probe, including in a Turbo workspace.
  const probePort = String(await availablePort())
  const probeEnv = {
    ...startEnv,
    NODE_ENV: 'production',
    PORT: probePort,
    API_PORT: probePort,
    RATE_LIMIT_MAX: '2',
    RATE_LIMIT_TTL_MS: '60000',
  }
  delete probeEnv.ENABLE_DOCS
  let output = ''
  const ready = startScript('start:prod', probeEnv, {
    cwd: process.cwd(),
    onOutput(chunk) {
      output = (output + chunk).slice(-131072)
    },
  })
  const probe = 'http://127.0.0.1:' + probePort
  await ready(probe + '/health')
  const secret = randomBytes(16).toString('hex')
  const request = (route, headers) =>
    fetch(probe + route, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    })
  for (const status of [200, 200, 429]) {
    const response = await request(greetingPath, {
      authorization: 'Bearer ' + secret,
      cookie: 'session=' + secret,
    })
    assert.equal(
      response.status,
      status,
      'Expected configured global request limit',
    )
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.ok(
      response.headers.get('content-security-policy'),
      'Expected Helmet CSP',
    )
    if (standard && status === 429) checkError(await response.json())
    else await response.arrayBuffer()
  }
  for (const route of [
    '/docs',
    '/openapi.json',
    '/docs/swagger-ui.css',
    '/api/auth/reference',
    '/api/auth/open-api/generate-schema',
    '/docs-yaml',
    '/docs-json',
  ])
    assert.equal(
      (await request(route)).status,
      404,
      'Production docs must be disabled by default: ' + route,
    )
  await waitUntil('Pino JSON request completion with status 429', () =>
    output.split('\n').some((line) => {
      if (!line.startsWith('{')) return false
      try {
        const record = JSON.parse(line)
        return (
          typeof record.level === 'number' &&
          record.req?.method === 'GET' &&
          record.res?.statusCode === 429
        )
      } catch {
        return false
      }
    }),
  )
  assert.ok(!output.includes(secret), 'Request credentials appeared in logs')
}

function checkSuccess(body, message) {
  assert.deepEqual(Object.keys(body).sort(), ['data', 'message'])
  assert.equal(body.message, message)
  assert.notEqual(body.data, undefined)
}

function checkError(body) {
  assert.deepEqual(Object.keys(body), ['message'])
  assert.ok(typeof body.message === 'string' && body.message.length > 0)
}

function checkValidation(body) {
  assert.deepEqual(Object.keys(body).sort(), ['errors', 'message'])
  assert.ok(typeof body.message === 'string' && body.message.trim().length > 0)
  assert.ok(
    Array.isArray(body.errors) &&
      body.errors.some((issue) => issue.field === 'name'),
  )
  for (const issue of body.errors) {
    assert.deepEqual(Object.keys(issue).sort(), ['field', 'message'])
    assert.equal(typeof issue.field, 'string')
    assert.ok(typeof issue.message === 'string' && issue.message.length > 0)
  }
}

function sessionCookie(response) {
  return response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0])
    .join('; ')
}

async function checkSession(
  origin,
  meRoute,
  standard,
  bearer,
  apiOrigin = origin,
) {
  const request = (route, options) =>
    fetch(origin + route, {
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
      ...options,
    })
  const anonymous = await request(meRoute)
  assert.equal(anonymous.status, 401, 'anonymous GET ' + meRoute)
  if (standard) checkError(await anonymous.json())
  const email = `preview-${randomBytes(8).toString('hex')}@example.org`
  const password = randomBytes(24).toString('hex')
  const credentials = { email, password, name: 'Preview user' }
  let cookie
  for (const operation of ['sign-up', 'sign-in']) {
    const response = await request(`/api/auth/${operation}/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(credentials),
    })
    assert.ok(response.ok, `${operation} returned HTTP ${response.status}`)
    const auth =
      standard || (bearer === 'no' && operation === 'sign-in')
        ? await response.json()
        : undefined
    if (standard)
      assert.equal(
        auth.user?.email,
        email,
        'Expected the native Better Auth user',
      )
    if (operation === 'sign-in') {
      cookie = sessionCookie(response)
      assert.ok(cookie, 'sign-in must issue a session cookie')
      const me = await request(meRoute, { headers: { cookie } })
      assert.equal(me.status, 200, 'authenticated GET ' + meRoute)
      const body = await me.json()
      assert.equal(
        (standard ? body.data : body)?.email,
        email,
        meRoute + ' must identify the signed-in user',
      )
      if (bearer) {
        const issued = response.headers.get('set-auth-token')
        assert.equal(
          Boolean(issued),
          bearer === 'yes',
          'Token issuance must match the bearer selection',
        )
        // With bearer disabled, use the live session token from this sign-in as a negative control.
        const token = bearer === 'yes' ? issued : auth.token
        assert.ok(
          typeof token === 'string' && token.length,
          'Expected a sign-in session token',
        )
        for (const target of new Set([origin, apiOrigin])) {
          const identity = await fetch(target + meRoute, {
            headers: { authorization: 'Bearer ' + token },
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
          })
          assert.equal(
            identity.status,
            bearer === 'yes' ? 200 : 401,
            'Bearer-only GET ' + meRoute,
          )
          if (identity.ok) {
            const json = await identity.json()
            assert.equal((standard ? json.data : json)?.email, email)
          }
        }
        if (bearer === 'yes') {
          const invalid = await request(meRoute, {
            headers: {
              authorization: 'Bearer ' + randomBytes(32).toString('hex'),
            },
          })
          assert.equal(
            invalid.status,
            401,
            'Invalid bearer token must be rejected',
          )
        }
      }
    }
  }
  return { email, cookie, password }
}

async function checkJwt(origin, enabled, session, query, apiOrigin = origin) {
  const get = (route, cookie, target = origin) =>
    fetch(target + '/api/auth/' + route, {
      headers: cookie ? { cookie } : {},
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
  assert.equal(
    query("SELECT to_regclass('public.jwks') IS NOT NULL"),
    enabled ? 't' : 'f',
    'JWT migration must match the selection',
  )
  const keys = await get('jwks')
  const issued = await get('token', session.cookie)
  assert.equal(keys.status, enabled ? 200 : 404, 'Public JWKS endpoint')
  assert.equal(
    issued.status,
    enabled ? 200 : 404,
    'Session-authenticated JWT endpoint',
  )
  if (!enabled) return
  assert.equal(
    (await get('token')).status,
    401,
    'JWT issuance requires a session',
  )
  const identity = await get('get-session', session.cookie, apiOrigin)
  assert.equal(identity.status, 200)
  assert.ok(
    !identity.headers.has('set-auth-jwt'),
    'Issue JWTs only on explicit request',
  )
  const { user } = await identity.json()
  assert.equal(user.email, session.email)
  const jwks = await keys.json()
  assert.ok(
    jwks.keys.length > 0 &&
      jwks.keys.every(
        (key) =>
          ['OKP', 'EC', 'RSA'].includes(key.kty) &&
          !['d', 'k', 'p', 'q', 'dp', 'dq', 'qi', 'oth'].some(
            (name) => name in key,
          ),
      ),
    'JWKS must contain only public asymmetric keys',
  )
  const { token } = await issued.json()
  // Resolve jose from the API's Better Auth installation, including isolated pnpm layouts.
  const apiRequire = createRequire(path.resolve('package.json'))
  const authRequire = createRequire(apiRequire.resolve('better-auth'))
  const { createLocalJWKSet, jwtVerify } = await import(
    pathToFileURL(authRequire.resolve('jose')).href
  )
  const publicKeys = createLocalJWKSet(jwks)
  const options = {
    issuer: origin,
    audience: origin,
    subject: user.id,
    requiredClaims: ['exp', 'iat'],
  }
  const { payload } = await jwtVerify(token, publicKeys, options)
  assert.ok(
    Object.keys(payload).every((key) =>
      ['sub', 'iss', 'aud', 'exp', 'iat', 'nbf', 'jti'].includes(key),
    ),
    'JWT must contain only registered claims',
  )
  const [header, body, signature] = token.split('.')
  const damaged = Buffer.from(signature, 'base64url')
  damaged[0] ^= 1
  await assert.rejects(
    jwtVerify(
      [header, body, damaged.toString('base64url')].join('.'),
      publicKeys,
      options,
    ),
    { code: 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED' },
  )
  await assert.rejects(
    jwtVerify(token, publicKeys, { ...options, audience: origin + '/other' }),
    { code: 'ERR_JWT_CLAIM_VALIDATION_FAILED' },
  )
  await assert.rejects(
    jwtVerify(token, publicKeys, {
      ...options,
      currentDate: new Date((payload.exp + 1) * 1000),
    }),
    { code: 'ERR_JWT_EXPIRED' },
  )
}

async function checkOrganization(origin, enabled, session, query) {
  const tables = query(
    "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('organization','invitation','member')",
  )
  assert.equal(
    tables,
    enabled ? '3' : '0',
    'Organization tables must match the selection',
  )
  const endpoint = origin + '/api/auth/organization/'
  const headers = {
    cookie: session.cookie,
    origin,
    'content-type': 'application/json',
  }
  const created = await fetch(endpoint + 'create', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Studio', slug: randomUUID() }),
    redirect: 'error',
  })
  assert.equal(
    created.status,
    enabled ? 200 : 404,
    'Organization creation must match the selection',
  )
  if (enabled) {
    const org = await created.json()
    const list = await fetch(endpoint + 'list', { headers })
    assert.equal(list.status, 200)
    assert.ok(
      (await list.json()).some((item) => item.id === org.id),
      'Expected the new organization in the member’s list',
    )
  }
}

async function checkAdmin(origin, enabled, session, query) {
  const columns =
    query(`SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
    AND ((table_name = 'user' AND lower(replace(column_name, '_', '')) IN ('role', 'banned', 'banreason', 'banexpires'))
      OR (table_name = 'session' AND lower(replace(column_name, '_', '')) = 'impersonatedby'))`)
  assert.equal(
    columns,
    enabled ? '5' : '0',
    'Admin migration must match the selection',
  )
  const listUsers = (cookie) =>
    fetch(origin + '/api/auth/admin/list-users', {
      headers: { cookie },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
  const before = await listUsers(session.cookie)
  assert.equal(
    before.status,
    enabled ? 403 : 404,
    'Admin list-users for a regular user',
  )
  if (!enabled) return

  // checkSession generates this email for a single account in the disposable database.
  const id = query(
    `SELECT id FROM "user" WHERE email = '${session.email}' AND role = 'user'`,
  )
  assert.match(
    id,
    /^[a-zA-Z0-9_-]+$/,
    'Expected a new account with the user role',
  )
  query(`UPDATE "user" SET role = 'admin' WHERE id = '${id}'`)
  const login = await fetch(origin + '/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ email: session.email, password: session.password }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  assert.equal(login.status, 200, 'Sign in after granting the first admin role')
  const after = await listUsers(sessionCookie(login))
  assert.equal(after.status, 200, 'Admin list-users for a promoted account')
  assert.ok(
    (await after.json()).users.some(
      (user) => user.id === id && user.role === 'admin',
    ),
    'Expected the promoted account in the admin user list',
  )
}

async function checkPosts(origin, config, author, editor, query) {
  const enabled = config.posts === 'yes'
  if (config.db === 'postgres')
    assert.equal(
      query("SELECT to_regclass('public.posts') IS NOT NULL"),
      enabled ? 't' : 'f',
      'Posts migration must match the selection',
    )
  const payload = { title: 'First post', content: 'Hello' }
  const request = async (method, path, status, body, session) => {
    const response = await fetch(origin + '/api/posts' + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: {
        ...(body && { 'content-type': 'application/json' }),
        ...(session && { cookie: session.cookie }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    assert.equal(response.status, status, method + ' /api/posts' + path)
    if (status === 204) {
      assert.equal(await response.text(), '')
      return
    }
    if (!response.ok) return
    const json = await response.json()
    return config.responses === 'standard' ? json.data : json
  }
  if (!enabled || author) {
    const path = '/' + randomUUID()
    const status = enabled ? 401 : 404
    await request('GET', '', status)
    await request('POST', '', status, payload)
    await request('GET', path, status)
    await request('PATCH', path, status, payload)
    await request('DELETE', path, status)
  }
  if (!enabled) return
  await request('POST', '', 400, { ...payload, title: '' }, author)
  const post = await request('POST', '', 201, payload, author)
  assert.match(post.id, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i)
  assert.equal(post.title, payload.title)
  assert.equal(post.content, payload.content)
  const path = '/' + post.id
  assert.equal(
    query("SELECT title FROM posts WHERE id = '" + post.id + "'"),
    payload.title,
  )
  const list = await request('GET', '', 200, undefined, editor)
  assert.ok(list.some((item) => item.id === post.id))
  assert.deepEqual(await request('GET', path, 200, undefined, editor), post)
  for (const body of [{}, { title: null }, { title: 'ok', authorId: post.id }])
    await request('PATCH', path, 400, body, editor)
  const updated = await request(
    'PATCH',
    path,
    200,
    { title: 'Updated' },
    editor,
  )
  assert.equal(updated.title, 'Updated')
  assert.equal(updated.content, payload.content)
  await request('DELETE', path, 204, undefined, editor)
  await request('GET', path, 404, undefined, author)
  await request('PATCH', path, 404, payload, author)
  await request('DELETE', path, 404, undefined, author)
}

async function readManifest(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

async function checkClient(config, handoff) {
  const files = {
    codex: '.codex/config.toml',
    claude: '.mcp.json',
    cursor: '.cursor/mcp.json',
  }
  const require = createRequire(import.meta.url)
  const parseServers = (client, content) =>
    client === 'codex'
      ? require(
          import.meta.dirname === handoff ? './toml.cjs' : 'smol-toml',
        ).parse(content).mcp_servers
      : JSON.parse(content).mcpServers
  if (config.recipeVersion >= 6) {
    for (const [client, file] of Object.entries(files)) {
      if (client === config.agent) continue
      const content = await readFile(file, 'utf8').catch((error) => {
        if (error.code !== 'ENOENT') throw error
      })
      if (content === undefined) continue
      const servers = parseServers(client, content) ?? {}
      for (const name of [
        'zod_docs',
        'better_auth_docs',
        'next_devtools',
        'drizzle_kit',
        'prisma',
      ])
        assert.ok(
          !Object.hasOwn(servers, name),
          'Unexpected Better Nest MCP configuration in ' + file,
        )
    }
  }
  if (
    config.agent === 'other' ||
    (config.arch === 'frontend-only' && !Object.keys(config.mcpServers).length)
  )
    return
  assert.ok(Object.hasOwn(files, config.agent), 'Unsupported agent in handoff.')
  const file = files[config.agent]
  const servers = parseServers(config.agent, await readFile(file, 'utf8'))
  for (const [id, expected] of Object.entries(config.mcpServers)) {
    for (const [key, value] of Object.entries(expected))
      assert.deepEqual(
        servers?.[id]?.[key],
        value,
        `Incorrect ${id}.${key} in ${file}`,
      )
    if (config.agent === 'claude' && expected.url)
      assert.equal(
        servers[id].type,
        'http',
        `Incorrect ${id} transport in ${file}`,
      )
  }
  if (config.recipeVersion >= 16) {
    for (const [orm, id] of [
      ['prisma', 'prisma'],
      ['drizzle', 'drizzle_kit'],
    ])
      if (config.orm !== orm)
        assert.ok(!servers?.[id], 'Unselected ORM MCP server in ' + file)
  }
  for (const id of ['better_auth_docs', 'next_devtools'])
    if (!Object.hasOwn(config.mcpServers, id))
      assert.ok(!servers?.[id], `Unselected MCP server ${id} in ${file}`)
}

async function verify() {
  const project = process.cwd()
  const projectName = path.basename(project)
  const local = path.join(project, '.better-nest')
  const localConfig = await readManifest(path.join(local, 'better-nest.json'))
  const handoff = localConfig
    ? local
    : path.resolve('..', '.better-nest-' + projectName)
  if (
    path.basename(import.meta.dirname) === '.better-nest' ||
    path.basename(import.meta.dirname).startsWith('.better-nest-')
  )
    assert.equal(
      import.meta.dirname,
      handoff,
      'Run this handoff verifier from its matching project.',
    )
  let manifest = path.join(handoff, 'better-nest.json')
  const expected = localConfig ?? (await readManifest(manifest))
  const legacyFile = path.join(project, 'better-nest.json')
  const legacy = await readManifest(legacyFile)
  if (!expected) manifest = legacyFile
  const config = expected ?? legacy
  if (!config || (!expected && config.agent))
    throw new Error(
      'Run bn verify from the generated Better Nest preview project while setup is in progress.',
    )
  if (expected) {
    assert.equal(
      expected.projectName,
      projectName,
      'Project name differs from the confirmed handoff.',
    )
    if (expected.agent) {
      const pkg = JSON.parse(await readFile('package.json', 'utf8'))
      assert.equal(
        pkg.name,
        projectName,
        'Project package does not match the saved handoff.',
      )
      assert.equal(
        pkg.betterNest,
        'agent-first',
        'Missing preview workflow marker in package.json.',
      )
      await checkClient(expected, handoff)
    } else {
      assert.ok(legacy, 'The original preview project manifest is missing.')
    }
    if (legacy)
      for (const key of Object.keys(expected))
        assert.deepEqual(
          legacy[key],
          expected[key],
          `Project settings differ from the confirmed handoff (${key}).`,
        )
  }
  if (config.arch === 'frontend-only') {
    assert.ok([33, 34].includes(config.recipeVersion))
    assert.ok(['next', 'tanstack-start'].includes(config.frontend))
    assert.ok(
      (await lstat(lockfileFor(config.pm))).isFile(),
      'Missing selected lockfile',
    )
    const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
    const legacyWorkspace = config.recipeVersion === 33
    const manifest = await json('package.json')
    if (legacyWorkspace) {
      assert.deepEqual(manifest.workspaces, ['apps/web'])
      assert.deepEqual(await readdir('apps'), ['web'])
    } else {
      assert.equal(manifest.workspaces, undefined)
      assert.ok(!(await readdir('.')).includes('turbo.json'))
    }
    const web = legacyWorkspace ? path.resolve('apps/web') : process.cwd()
    const pkg = await json(path.join(web, 'package.json'))
    assert.ok(
      pkg.dependencies[
        config.frontend === 'next' ? 'next' : '@tanstack/react-start'
      ],
    )
    assert.ok(
      !pkg.dependencies['@nestjs/core'] &&
        Boolean(pkg.dependencies['better-auth']) ===
          Boolean(config.features?.sessions),
    )
    await json(path.join(web, 'components.json'))
    await lstat(path.join(web, 'src/components/ui/card.tsx'))
    if (config.install) {
      if (config.fullVerify || process.argv.includes('--full')) {
        const [manager, ...args] = frozenInstall(config.pm).split(' ')
        execFileSync(manager, args, { stdio: 'inherit' })
      }
      runManager(config.pm, ['run', 'lint'], process.env, 'inherit', web)
      runManager(config.pm, ['run', 'format:check'])
      runManager(config.pm, ['run', 'build'])
      const port = String(await availablePort())
      const next = config.frontend === 'next'
      const entry = next
        ? createRequire(path.join(web, 'package.json')).resolve(
            'next/dist/bin/next',
          )
        : '.output/server/index.mjs'
      const child = spawn(
        process.execPath,
        [entry, ...(next ? ['start', '-p', port] : [])],
        { cwd: web, env: { ...process.env, PORT: port }, stdio: 'inherit' },
      )
      try {
        await waitUntil('frontend homepage', async () => {
          if (child.exitCode !== null)
            throw new Error('Web server exited before serving the homepage')
          const r = await fetch('http://127.0.0.1:' + port).catch(() => null)
          return r?.ok && r.headers.get('content-type')?.includes('text/html')
        })
      } finally {
        child.kill()
      }
    } else
      console.log('Dependencies and runtime checks are pending (--no-install).')
    if (process.argv.includes('--finish')) await finishSetup()
    return
  }
  if (
    ![
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
      22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35,
    ].includes(config.recipeVersion) ||
    (config.recipeVersion >= 33 &&
      !(
        config.organization === 'no' ||
        (config.organization === 'yes' && config.auth === 'better-auth')
      )) ||
    (config.recipeVersion >= 31 &&
      !(
        config.hooks === 'no' ||
        (config.hooks === 'yes' && config.git === true)
      )) ||
    (config.recipeVersion >= 30 && !['yes', 'no'].includes(config.docker)) ||
    (config.recipeVersion >= 29 &&
      !(
        config.crossSubdomainCookies === 'no' ||
        (config.crossSubdomainCookies === 'yes' &&
          config.auth === 'better-auth')
      )) ||
    (config.recipeVersion >= 28 &&
      !(
        config.jwt === 'no' ||
        (config.jwt === 'yes' && config.auth === 'better-auth')
      )) ||
    (config.recipeVersion >= 27 &&
      !(
        config.admin === 'no' ||
        (config.admin === 'yes' && config.auth === 'better-auth')
      )) ||
    (config.recipeVersion >= 26 &&
      !(
        config.bearer === 'no' ||
        (config.bearer === 'yes' && config.auth === 'better-auth')
      )) ||
    (config.recipeVersion >= 25 &&
      !(
        config.posts === 'no' ||
        (config.posts === 'yes' && config.db === 'postgres')
      )) ||
    (config.recipeVersion >= 24 &&
      !['native', 'standard'].includes(config.responses)) ||
    (config.recipeVersion >= 19 && typeof config.fullVerify !== 'boolean') ||
    (config.recipeVersion < 14 && config.pm !== 'npm') ||
    (config.db !== 'postgres' &&
      !(
        config.recipeVersion >= 21 &&
        config.db === 'none' &&
        config.auth === 'none' &&
        config.orm === 'none'
      )) ||
    !['better-auth', 'none'].includes(config.auth)
  )
    throw new Error('Unsupported Better Nest preview configuration.')

  if (config.recipeVersion >= 3) {
    const stack = JSON.parse(
      await readFile(new URL('./standalone.json', import.meta.url), 'utf8'),
    )
    if (config.recipeVersion >= 21) delete stack.db
    if (config.recipeVersion >= 16) {
      assert.ok(
        config.db === 'none' || ['prisma', 'drizzle'].includes(config.orm),
        'Unsupported PostgreSQL ORM',
      )
      delete stack.orm
    }
    if (config.recipeVersion >= 14) {
      const tooling = JSON.parse(
        await readFile(new URL('./tooling.json', import.meta.url), 'utf8'),
      )
      for (const [key, choice] of Object.entries(tooling)) {
        assert.ok(
          Object.hasOwn(choice.options, config[key]),
          'Unsupported choice: ' + key,
        )
        delete stack[key]
      }
      assert.equal(config.lint, 'oxlint')
      stack.addons = config.docs === 'none' ? [] : [config.docs]
      if (config.recipeVersion >= 24 && config.responses === 'standard')
        stack.addons.push('standard-responses')
      if (config.recipeVersion >= 25 && config.posts === 'yes')
        stack.addons.push('posts')
      if (config.recipeVersion >= 26 && config.bearer === 'yes')
        stack.addons.push('bearer')
      if (config.recipeVersion >= 27 && config.admin === 'yes')
        stack.addons.push('admin')
      if (config.recipeVersion >= 28 && config.jwt === 'yes')
        stack.addons.push('jwt')
      if (config.recipeVersion >= 33 && config.organization === 'yes')
        stack.addons.push('organization')
      if (config.recipeVersion >= 29 && config.crossSubdomainCookies === 'yes')
        stack.addons.push('cross-subdomain-cookies')
      if (config.recipeVersion >= 30 && config.docker === 'yes')
        stack.addons.push('docker')
      if (config.recipeVersion >= 31 && config.hooks === 'yes')
        stack.addons.push('hooks')
    }
    if (config.recipeVersion >= 4) {
      assert.ok(
        ['express', 'fastify', 'node'].includes(config.http),
        'Unsupported Nest HTTP adapter',
      )
      delete stack.http
    }
    if (
      config.recipeVersion === 5 ||
      (config.recipeVersion >= 6 && config.arch === 'monorepo')
    )
      Object.assign(stack, {
        arch: 'monorepo',
        frontend:
          config.recipeVersion >= 10 && config.frontend === 'tanstack-start'
            ? 'tanstack-start'
            : 'next',
      })
    for (const [key, value] of Object.entries(stack))
      assert.deepEqual(
        config[key],
        value,
        'Unsupported standalone preview setting: ' + key,
      )
  }
  async function finishSetup() {
    if (handoff !== local || config.recipeVersion < 15) return
    assert.ok(
      typeof config.setupId === 'string' &&
        config.setupId.length > 0 &&
        (await lstat(local)).isDirectory() &&
        (await readManifest(manifest))?.setupId === config.setupId,
      'Setup changed during verification; preserving its files.',
    )
    await rm(local, { recursive: true })
    console.log('Setup complete. Removed the temporary .better-nest folder.')
  }
  if (config.recipeVersion >= 6) {
    const scopes =
      config.arch === 'monorepo'
        ? [
            ['root', '.'],
            ['api', 'apps/api'],
            ['web', 'apps/web'],
          ]
        : [['api', '.']]
    for (const [scope, directory] of scopes) {
      const files = await readdir(directory)
      if (config.recipeVersion >= 31)
        await checkPreCommit(config, directory, files)
      if (config.recipeVersion >= 30) {
        const expected = []
        if (config.docker === 'yes') {
          if (directory === '.') expected.push('compose.yaml', '.dockerignore')
          if (scope !== 'root') expected.push('Dockerfile')
        }
        const actual = files.filter((file) =>
          /^(?:Dockerfile(?:\..*)?|\.dockerignore|(?:docker-)?compose(?:\.[^.]+)*\.ya?ml)$/i.test(
            file,
          ),
        )
        assert.deepEqual(
          actual.sort(),
          expected.sort(),
          'Unexpected Docker layout in ' + directory,
        )
        for (const file of expected)
          assert.ok(
            (await lstat(path.join(directory, file))).isFile(),
            'Expected a file: ' + file,
          )
      }
      if (config.recipeVersion >= 14)
        checkToolingFiles(files, directory, config.formatter)
      if (config.db === 'none') {
        const manifest = path.join(directory, 'package.json')
        checkPackage(
          JSON.parse(await readFile(manifest, 'utf8')),
          config,
          scope,
          manifest,
        )
        for (const entry of files)
          assert.ok(
            !/^(?:migrations$|drizzle$|prisma$|(?:drizzle|prisma7?)\.config\.)/.test(
              entry,
            ),
            'Unselected database files in ' + directory + '/' + entry,
          )
        const src = await readdir(path.join(directory, 'src')).catch(
          (error) => {
            if (error.code === 'ENOENT') return []
            throw error
          },
        )
        assert.ok(
          !src.includes('database'),
          'Unexpected src/database in ' + directory,
        )
      }
      for (const name of files) {
        if (
          !/^\.env(?:\.[\w-]+)*\.(?:example|sample)$/.test(name) &&
          !(config.db === 'none' && /^\.env(?:\.[\w-]+)*$/.test(name))
        )
          continue
        const file = path.posix.join(directory, name)
        const settings = parseEnv(await readFile(file, 'utf8'))
        checkEnvironmentExample(config, scope, file, settings)
      }
    }
  }
  if (
    localConfig &&
    process.argv.includes('--finish') &&
    config.install === false
  ) {
    assert.ok(
      (await lstat(lockfileFor(config.pm))).isFile(),
      'Missing selected lockfile',
    )
    console.log('Dependencies and runtime checks are pending (--no-install).')
    await finishSetup()
    return
  }

  const focused =
    config.recipeVersion >= 19 &&
    config.arch === 'standalone' &&
    config.install &&
    !config.fullVerify &&
    !process.argv.includes('--full')
  if (config.recipeVersion === 1) return exercise(config, manifest)

  // Generator commands may rewrite source and migrations. Exercise a fresh
  // checkout without using, or modifying, the developer's local credentials.
  const source = process.cwd()
  const scratch = await mkdtemp(path.join(tmpdir(), 'bn-verify-'))
  const checkout = path.join(scratch, 'project')
  try {
    await cp(source, checkout, {
      recursive: true,
      filter(file) {
        if (file === local) return false
        const name = path.basename(file)
        if (
          config.recipeVersion >= 6 &&
          name === '.git' &&
          path.dirname(file) !== source
        )
          throw new Error(
            'Unexpected nested Git entry: ' +
              path.relative(source, file).split(path.sep).join('/'),
          )
        return (
          ![
            'node_modules',
            '.git',
            'dist',
            'coverage',
            '.next',
            '.output',
            '.nitro',
            '.tanstack',
            '.turbo',
          ].includes(name) &&
          !name.endsWith('.tsbuildinfo') &&
          (!name.startsWith('.env') || name === '.env.example')
        )
      },
    })
    if (focused) {
      // Only standalone APIs share installed packages: workspace links can point back into the original source.
      await symlink(
        path.join(source, 'node_modules'),
        path.join(checkout, 'node_modules'),
        'junction',
      )
    }
    process.chdir(checkout)
    if (config.recipeVersion >= 29) {
      // The disposable verifier uses localhost, regardless of the caller's deployment domain.
      delete process.env.BETTER_AUTH_COOKIE_DOMAIN
      delete process.env.BETTER_AUTH_TRUSTED_ORIGINS
    }
    await exercise(config, manifest, focused)
  } finally {
    process.chdir(source)
    await rm(scratch, { recursive: true, force: true })
  }
  await finishSetup()
}

async function migrationFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await migrationFiles(file)))
    else
      files.push(
        file +
          ':' +
          createHash('sha256')
            .update(await readFile(file))
            .digest('hex'),
      )
  }
  return files.sort()
}

async function exercise(config, manifest, focused = false) {
  const root = process.cwd()
  const pm = config.pm
  const postgres = config.db !== 'none'
  // pnpm 11 may implicitly reinstall before 'run' when its workspace has moved.
  // The focused checkout shares the original project's installed packages.
  if (focused && pm === 'pnpm')
    process.env.pnpm_config_verify_deps_before_run = 'false'
  const run = runManager.bind(null, pm)
  const lockfile = lockfileFor(pm)
  const fullstack = config.arch === 'monorepo' && config.recipeVersion >= 5
  if (config.recipeVersion >= 6) {
    const doc = await readFile('README.md', 'utf8')
    for (const item of [
      frozenInstall(pm),
      ...(config.docker === 'yes'
        ? [
            'docker compose --env-file ' +
              (fullstack ? 'apps/api/.env' : '.env') +
              ' up --build',
          ]
        : []),
      ...(postgres
        ? ['DATABASE_URL', 'PostgreSQL', apiScript(pm, fullstack, 'db:migrate')]
        : []),
      apiScript(pm, fullstack, 'env:init'),
      pm + (fullstack ? ' run dev' : ' run start:dev'),
      fullstack ? 'apps/api/.env' : '.env',
      ...(config.auth === 'better-auth'
        ? ['BETTER_AUTH_URL', 'BETTER_AUTH_SECRET']
        : []),
    ])
      assert.ok(
        doc.includes(item),
        'Missing from root README.md quickstart: ' + item,
      )
    if (!postgres)
      assert.doesNotMatch(doc, /DATABASE_URL|db:migrate|POSTGRES_PASSWORD/)
    if (config.auth === 'none')
      assert.doesNotMatch(
        doc,
        /BETTER_AUTH_(?:URL|SECRET)/,
        'Unexpected auth settings in root README.md',
      )
  }
  if (fullstack) {
    const start = config.frontend === 'tanstack-start'
    const pkg = JSON.parse(await readFile('package.json', 'utf8'))
    const web = JSON.parse(await readFile('apps/web/package.json', 'utf8'))
    if (config.recipeVersion >= 6) {
      checkPackage(pkg, config, 'root', 'package.json')
      checkPackage(web, config, 'web', 'apps/web/package.json')
    }
    assert.ok(
      pkg.private &&
        pkg.devDependencies?.turbo &&
        pkg.scripts?.dev &&
        pkg.scripts?.build &&
        pkg.scripts?.start,
      'Missing root Turborepo configuration',
    )
    assert.deepEqual(
      (await readdir('apps')).sort(),
      ['api', 'web'],
      'Expected the API and web workspaces',
    )
    assert.ok(
      web.dependencies?.[start ? '@tanstack/react-start' : 'next'] &&
        web.dependencies?.react,
      'Expected the selected React web framework',
    )
    if (config.auth === 'none')
      assert.ok(
        !web.dependencies['better-auth'] &&
          !web.devDependencies?.['better-auth'],
        'Unexpected web auth dependency',
      )
    if (config.recipeVersion >= 9) {
      const files = (await readdir('apps/web/src', { recursive: true })).map(
        (file) => file.split(path.sep).join('/'),
      )
      const sessions = config.auth === 'better-auth'
      for (const file of [
        ...(start
          ? ['routes/dashboard.tsx']
          : ['proxy.ts', 'app/dashboard/page.tsx']),
        'lib/auth-client.ts',
      ])
        assert.equal(
          files.includes(file),
          sessions,
          `Expected apps/web/src/${file} to be ${sessions ? 'present' : 'absent'}`,
        )
      if (config.recipeVersion >= 10 && !start) {
        assert.ok(
          !files.includes('routes/dashboard.tsx') &&
            !files.includes('routeTree.gen.ts'),
          'Unexpected TanStack routes in Next.js workspace',
        )
      }
      if (start) {
        assert.ok(
          !files.includes('proxy.ts') && !files.includes('app'),
          'Unexpected Next.js layout in TanStack Start workspace',
        )
        const webRoot = await readdir('apps/web')
        assert.ok(
          !webRoot.some((file) => file.startsWith('next.config.')),
          'Unexpected Next.js configuration',
        )
      }
      if (sessions)
        assert.ok(
          web.dependencies?.['better-auth'],
          'Missing Better Auth web dependency',
        )
    }
    for (const dir of ['.', 'apps/web', 'apps/api']) {
      const files = await readdir(dir)
      for (const lock of [
        'pnpm-lock.yaml',
        'yarn.lock',
        'bun.lock',
        'bun.lockb',
        'package-lock.json',
        ...(dir === '.' ? [] : ['.git']),
        ...(dir === '.' && pm === 'pnpm' ? [] : ['pnpm-workspace.yaml']),
      ].filter((name) => dir !== '.' || name !== lockfile))
        assert.ok(!files.includes(lock), 'Unexpected ' + dir + '/' + lock)
    }
    if (pm === 'npm') {
      const lock = JSON.parse(await readFile(lockfile, 'utf8'))
      for (const dir of ['apps/api', 'apps/web'])
        assert.ok(
          lock.packages?.[dir],
          'Missing npm workspace in the root lockfile: ' + dir,
        )
    }
    process.chdir('apps/api')
  }
  const prisma = config.orm === 'prisma'
  const rootPrisma = prisma && config.recipeVersion >= 17
  const upstream = config.recipeVersion >= 2
  if (upstream) {
    const pkg = JSON.parse(await readFile('package.json', 'utf8'))
    const required = [
      'build',
      'lint',
      'test',
      'test:e2e',
      'start:dev',
      'start:prod',
      'env:init',
      ...(postgres ? ['db:generate', 'db:migrate'] : []),
    ]
    if (prisma) required.push('db:check')
    if (config.auth === 'better-auth') required.push('auth:generate')
    for (const script of required)
      assert.ok(pkg.scripts?.[script], `Missing npm script: ${script}`)
    const dependencies = { ...pkg.dependencies, ...pkg.devDependencies }
    if (config.recipeVersion >= 3) {
      checkPackage(
        pkg,
        config,
        'api',
        fullstack ? 'apps/api/package.json' : 'package.json',
      )
      assert.ok(
        !pkg.workspaces,
        'Unexpected package workspaces in standalone preview',
      )
      const files = await readdir('.')
      if (config.recipeVersion >= 16) {
        const unwanted = prisma
          ? /^(?:drizzle$|drizzle\.config\.)/
          : /^(?:prisma$|prisma7?\.config\.)/
        assert.ok(
          !files.some((name) => unwanted.test(name)),
          'Found unselected ORM files in the API',
        )
      }
      for (const name of [
        'client',
        'apps',
        'turbo.json',
        ...(pm === 'pnpm' && !fullstack ? [] : ['pnpm-workspace.yaml']),
        'package-lock.json',
        'pnpm-lock.yaml',
        'yarn.lock',
        'bun.lock',
        'bun.lockb',
      ].filter((name) => name !== lockfile))
        assert.ok(
          !files.includes(name),
          'Unselected workspace or package manager file: ' + name,
        )
    }
    if (config.recipeVersion >= 8 && config.recipeVersion < 12)
      assert.ok(
        pkg.dependencies?.['@t3-oss/env-core'],
        'Missing runtime dependency: @t3-oss/env-core',
      )
    if (config.recipeVersion >= 11)
      assert.ok(
        pkg.dependencies?.['@nestjs/config'],
        'Missing runtime dependency: @nestjs/config',
      )
    if (config.recipeVersion >= 12)
      assert.ok(pkg.dependencies?.zod, 'Missing runtime dependency: zod')
    const selected = [
      '@nestjs/platform-' +
        (config.recipeVersion >= 4 ? config.http : 'fastify'),
      ...(!postgres
        ? []
        : prisma
          ? ['prisma', '@prisma/client', '@prisma/adapter-pg']
          : [
              'drizzle-orm',
              'drizzle-kit',
              ...(config.recipeVersion >= 33 ? ['@nestjs/drizzle'] : []),
            ]),
      'zod',
    ]
    if (prisma) {
      const versions = ['prisma', '@prisma/client', '@prisma/adapter-pg'].map(
        (name) => dependencies[name],
      )
      assert.match(versions[0], /^7\.\d+\.\d+$/)
      assert.ok(
        versions.every((version) => version === versions[0]),
        'Prisma packages must share a stable 7.x release',
      )
    }
    if (config.auth === 'better-auth') selected.push('better-auth', 'auth')
    for (const name of selected)
      assert.ok(dependencies[name], `Missing selected package: ${name}`)
    const example = await readFile('.env.example', 'utf8')
    const sample = parseEnv(example)
    if (config.recipeVersion >= 29) {
      for (const key of [
        'BETTER_AUTH_COOKIE_DOMAIN',
        'BETTER_AUTH_TRUSTED_ORIGINS',
      ]) {
        assert.ok(
          !Object.hasOwn(sample, key),
          'Leave ' + key + ' unset for local development',
        )
        assert.equal(
          new RegExp('^#\\s*' + key + '=', 'm').test(example),
          config.crossSubdomainCookies === 'yes',
          'Commented deployment example for ' + key,
        )
      }
    }
    if (config.recipeVersion >= 22) {
      assert.equal(
        sample.ENABLE_DOCS,
        config.docs === 'none' ? undefined : 'false',
        '.env.example must match the documentation choice',
      )
      for (const key of ['RATE_LIMIT_MAX', 'RATE_LIMIT_TTL_MS'])
        assert.ok(
          Object.hasOwn(sample, key),
          'Missing ' + key + ' in .env.example',
        )
    }
    if (config.recipeVersion >= 3 && config.recipeVersion < 6)
      checkEnvironmentExample(config, 'api', '.env.example', sample)
    for (const key of [
      'PORT',
      ...(postgres ? ['DATABASE_URL'] : []),
      ...(config.auth === 'better-auth'
        ? ['BETTER_AUTH_URL', 'BETTER_AUTH_SECRET']
        : []),
    ])
      assert.ok(Object.hasOwn(sample, key), `Missing ${key} in .env.example`)
  }

  if (config.recipeVersion >= 14) await checkTooling(root, config, lockfile)

  async function regenerateAuthSchema(file, env) {
    const schema = await readFile(file, 'utf8')
    await writeFile(file, schema + '\n// Better Nest regeneration probe\n')
    run(['run', 'auth:generate'], env)
    assert.equal(
      await readFile(file, 'utf8'),
      schema,
      'Better Auth regenerated a different schema',
    )
  }

  if (focused) {
    assert.ok(
      await stat('node_modules').then(
        (dir) => dir.isDirectory(),
        () => false,
      ),
      'Install the selected dependencies before focused verification, or use --full for a clean install.',
    )
  } else {
    run(
      pm === 'npm'
        ? ['ci', '--prefer-offline', '--strict-peer-deps', '--engine-strict']
        : [
            'install',
            '--frozen-lockfile',
            ...(pm === 'pnpm'
              ? ['--prefer-offline', '--strict-peer-dependencies']
              : []),
          ],
      process.env,
      'inherit',
      root,
    )
    run(
      pm === 'bun'
        ? ['pm', 'ls', '--all']
        : pm === 'pnpm'
          ? [
              ...(fullstack ? ['--recursive', '--include-workspace-root'] : []),
              'list',
              '--depth',
              'Infinity',
            ]
          : ['ls', '--all'],
      process.env,
      ['ignore', 'ignore', 'inherit'],
      root,
    )
  }
  if (fullstack && config.recipeVersion >= 6)
    await checkTaskEnvironment(root, config)
  if (upstream) {
    run(['run', 'env:init'])
    const initial = await readFile('.env', 'utf8')
    const settings = parseEnv(initial)
    if (!postgres) checkEnvironmentExample(config, 'api', '.env', settings)
    if (postgres)
      assert.match(
        settings.DATABASE_URL ?? '',
        /^postgres(ql)?:\/\//,
        'env:init must configure PostgreSQL',
      )
    if (postgres && config.docker === 'yes') {
      const example = parseEnv(await readFile('.env.example', 'utf8'))
      assert.ok(
        Object.hasOwn(example, 'POSTGRES_PASSWORD') &&
          !example.POSTGRES_PASSWORD,
        '.env.example should document POSTGRES_PASSWORD with an empty value',
      )
      assert.match(
        settings.POSTGRES_PASSWORD ?? '',
        /^[A-Za-z0-9_~-]+$/,
        'env:init must generate a URL-safe Compose database password',
      )
    }
    if (config.auth === 'better-auth') {
      const example = parseEnv(await readFile('.env.example', 'utf8'))
      assert.ok(
        settings.BETTER_AUTH_SECRET?.length >= 32 &&
          settings.BETTER_AUTH_SECRET !== example.BETTER_AUTH_SECRET,
        'env:init must generate a local auth secret',
      )
    }
    if (!focused) {
      run(['run', 'env:init'])
      assert.ok(
        (await readFile('.env', 'utf8')) === initial,
        'env:init overwrote an existing .env',
      )
    }
    if (
      !focused &&
      config.recipeVersion >= 3 &&
      config.auth === 'better-auth'
    ) {
      const offline = 'postgresql://unused:unused@127.0.0.1:1/offline'
      await appendFile('.env', '\nDATABASE_URL=' + offline + '\n')
      if (prisma) run(['run', 'db:generate'])
      await regenerateAuthSchema(
        rootPrisma
          ? 'prisma/models/auth.prisma'
          : prisma
            ? 'src/database/schema/auth.prisma'
            : 'src/database/schema/auth.schema.ts',
        {
          ...process.env,
          DATABASE_URL: offline,
          CI: 'true',
        },
      )
    }
  } else run(['run', 'build'])

  const password = randomBytes(24).toString('hex')
  const pgEnv = { ...process.env, POSTGRES_PASSWORD: password }
  const docker = (args, opts = {}) =>
    execFileSync('docker', args, {
      encoding: 'utf8',
      env: pgEnv,
      ...opts,
    }).trim()
  const container = postgres
    ? docker([
        'run',
        '--detach',
        '--env',
        'POSTGRES_PASSWORD',
        '--publish',
        '127.0.0.1::5432',
        'postgres:17-alpine',
      ])
    : undefined
  const apps = []
  const stopApp = (app) => {
    if (app?.pid && app.exitCode === null && !app.signalCode) {
      if (!upstream) app.kill()
      else if (process.platform === 'win32')
        spawnSync('taskkill', ['/pid', String(app.pid), '/T', '/F'])
      else {
        try {
          process.kill(-app.pid, 'SIGTERM')
        } catch (error) {
          if (error.code !== 'ESRCH') throw error
        }
      }
    }
  }
  const cleanup = () => {
    apps.forEach(stopApp)
    if (container) docker(['rm', '--force', '--volumes', container])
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
    let databaseUrl
    if (container) {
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
      databaseUrl = `postgres://postgres:${password}@${address}/postgres`
    }
    const port = await availablePort()
    const origin = `http://127.0.0.1:${port}`
    const webPort = fullstack ? await availablePort() : port
    const webOrigin = `http://127.0.0.1:${webPort}`
    const env = {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      BETTER_AUTH_URL: webOrigin,
    }
    let runtime = env
    if (upstream) {
      const keys = postgres ? ['DATABASE_URL', 'PORT'] : ['PORT']
      if (config.auth === 'better-auth')
        keys.push('BETTER_AUTH_SECRET', 'BETTER_AUTH_URL')
      await appendFile(
        '.env',
        '\n' + keys.map((key) => key + '=' + env[key]).join('\n') + '\n',
      )
      runtime = { ...process.env, CI: 'true' }
      for (const key of [
        'PORT',
        'DATABASE_URL',
        'BETTER_AUTH_SECRET',
        'BETTER_AUTH_URL',
      ])
        delete runtime[key]
      if (config.recipeVersion === 2 && config.auth === 'better-auth') {
        await regenerateAuthSchema('src/database/auth.schema.ts', runtime)
      }
      if (postgres) {
        const migrations = rootPrisma
          ? 'prisma/migrations'
          : prisma
            ? 'src/database/migrations'
            : 'drizzle'
        const before = await migrationFiles(migrations)
        if (prisma)
          assert.ok(
            before.some((file) => file.includes(path.sep + 'migration.sql:')),
            'Missing committed Prisma SQL migration',
          )
        if (!focused) {
          run(['run', 'db:generate'], runtime)
          assert.deepEqual(
            await migrationFiles(migrations),
            before,
            'Database generation modified committed migrations',
          )
        }
      }
      if (config.recipeVersion >= 32)
        run(['run', 'format:check'], runtime, 'inherit', root)
      else if (config.recipeVersion >= 14) run(['run', 'format:check'], runtime)
      run(['run', 'lint'], runtime)
      if (fullstack) {
        runtime.API_ORIGIN = origin
        if (config.recipeVersion >= 14 && config.recipeVersion < 32)
          run(
            ['run', 'format:check'],
            runtime,
            'inherit',
            path.join(root, 'apps/web'),
          )
        run(['run', 'lint'], runtime, 'inherit', path.join(root, 'apps/web'))
      }
      run(['run', 'build'], runtime, 'inherit', root)
      if (config.recipeVersion >= 3)
        execFileSync(
          'node',
          [
            '--env-file=.env',
            path.join(import.meta.dirname, 'check-layout.mjs'),
            manifest,
          ],
          { env: runtime, stdio: 'inherit' },
        )
    }
    if (postgres) run(['run', 'db:migrate'], runtime)
    if (prisma) run(['run', 'db:check'], runtime)
    if (upstream && !focused) {
      run(['run', 'test'], runtime)
      run(['run', 'test:e2e'], runtime)
    }
    if (container) {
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
    }
    let startEnv = fullstack ? { ...runtime, PORT: String(webPort) } : runtime
    if (fullstack && config.recipeVersion >= 6) {
      // The developer workflow above used the file. Exercise deployment with injected settings alone.
      await rm('.env')
      startEnv = {
        ...startEnv,
        ...(postgres ? { DATABASE_URL: databaseUrl } : {}),
        API_PORT: String(port),
      }
      if (config.auth === 'better-auth') {
        startEnv.BETTER_AUTH_SECRET = env.BETTER_AUTH_SECRET
        startEnv.BETTER_AUTH_URL = webOrigin
      }
    }
    const windows = process.platform === 'win32'
    function startScript(script, variables, { cwd = root, onOutput } = {}) {
      let startError
      const app = upstream
        ? spawn(
            windows ? 'cmd.exe' : pm,
            windows ? ['/d', '/c', pm, 'run', script] : ['run', script],
            {
              cwd,
              env: variables,
              detached: !windows,
              stdio: onOutput ? ['ignore', 'pipe', 'pipe'] : 'inherit',
            },
          )
        : spawn('node', ['dist/main.js'], { env, stdio: 'inherit' })
      if (onOutput) {
        for (const stream of [app.stdout, app.stderr])
          stream.setEncoding('utf8').on('data', onOutput)
      }
      apps.push(app)
      app.once('error', (error) => {
        startError = error
      })
      return (url) =>
        waitUntil(url, async () => {
          if (startError) throw startError
          if (app.exitCode !== null || app.signalCode)
            throw new Error('Application exited before becoming healthy')
          return fetch(url, {
            redirect: 'error',
            signal: AbortSignal.timeout(1000),
          }).then(
            (response) => response.status === 200,
            () => false,
          )
        })
    }
    const waitForRoute = startScript(
      fullstack ? 'start' : 'start:prod',
      config.recipeVersion >= 22
        ? {
            ...startEnv,
            NODE_ENV: 'production',
            ...(config.docs === 'none' ? {} : { ENABLE_DOCS: 'true' }),
          }
        : startEnv,
    )
    const standard = config.responses === 'standard'
    const prefixed = config.recipeVersion >= 23
    const greetingPath = prefixed ? '/api' : '/'
    const mePath = prefixed ? '/api/me' : '/me'
    await waitForRoute(origin + '/health')
    if (config.recipeVersion >= 3) {
      const request = (route) =>
        fetch(origin + route, {
          redirect: 'manual',
          signal: AbortSignal.timeout(5000),
        })
      const getStatus = async (route) => (await request(route)).status
      const greeting = await request(greetingPath)
      assert.equal(greeting.status, 200, 'public GET ' + greetingPath)
      if (standard) {
        checkSuccess(await greeting.json(), 'Greeting retrieved')
        const health = await (await request('/health')).json()
        assert.ok(
          !Object.hasOwn(health, 'data'),
          'Health must keep its native response',
        )
      }
      if (prefixed) {
        for (const path of [
          '/',
          '/me',
          '/api/api',
          '/api/api/me',
          '/api/health',
          '/api/docs',
          '/api/openapi.json',
          '/api/api/auth/get-session',
        ])
          assert.equal(
            await getStatus(path),
            404,
            'Unexpected API route ' + path,
          )
      }
      if (config.recipeVersion >= 14) {
        assert.equal(
          await getStatus(greetingPath + '?name=' + 'x'.repeat(80)),
          200,
        )
        const invalid = await request(greetingPath + '?name=')
        assert.equal(
          invalid.status,
          400,
          'Request validation must reject an empty name',
        )
        if (standard) checkValidation(await invalid.json())
        else if (config.recipeVersion >= 24)
          assert.equal(
            (await invalid.json()).statusCode,
            400,
            'Expected native Nest validation errors',
          )
        assert.equal(
          await getStatus(greetingPath + '?name=' + 'x'.repeat(81)),
          400,
          'Request validation must reject an oversized name',
        )
        if (config.validation === 'class-validator')
          assert.equal(await getStatus(greetingPath + '?unexpected=true'), 400)
        if (config.docs === 'none') {
          for (const route of ['/docs', '/openapi.json'])
            assert.equal(await getStatus(route), 404)
        } else {
          const spec = await fetch(origin + '/openapi.json')
          assert.equal(spec.status, 200)
          const doc = await spec.json()
          assert.ok(
            doc.openapi && doc.paths?.['/health']?.get,
            'Expected the generated OpenAPI document',
          )
          if (prefixed) {
            assert.ok(doc.paths['/api']?.get, 'Missing GET /api in OpenAPI')
            assert.equal(
              Boolean(doc.paths['/api/me']?.get),
              config.auth === 'better-auth',
              'Unexpected session route in OpenAPI',
            )
            for (const path of [
              '/',
              '/me',
              '/api/health',
              '/api/api',
              '/api/api/me',
            ])
              assert.ok(!doc.paths[path], 'Unexpected OpenAPI path ' + path)
          }
          if (config.recipeVersion >= 35) {
            for (const route of [
              '/api',
              '/health',
              ...(config.posts === 'yes'
                ? ['/api/posts', '/api/posts/{id}']
                : []),
              ...(config.auth === 'better-auth' ? ['/api/me'] : []),
            ]) {
              for (const method of ['get', 'post', 'patch', 'delete']) {
                const operation = doc.paths[route]?.[method]
                if (operation)
                  assert.ok(
                    operation.tags?.length && operation.summary,
                    'Label ' + method + ' ' + route,
                  )
              }
            }
            if (config.auth === 'better-auth') {
              const authSpec = await request(
                '/api/auth/open-api/generate-schema',
              )
              assert.equal(authSpec.status, 200)
              assert.ok(
                (await authSpec.json()).paths?.['/sign-in/email']?.post,
                'Missing Better Auth sign-in documentation',
              )
              assert.equal(
                await getStatus('/api/auth/reference'),
                config.docs === 'swagger' ? 200 : 404,
              )
            }
          }
          if (config.recipeVersion >= 34) {
            for (const route of [
              '/health',
              ...(config.auth === 'better-auth' ? ['/api/me'] : []),
            ])
              assert.ok(
                doc.paths[route].get.responses['200'],
                'Document the success response on ' + route,
              )
            const greeting = doc.paths['/api'].get
            assert.ok(
              greeting.parameters?.some(
                (p) => p.in === 'query' && p.name === 'name' && !p.required,
              ),
              'Document the optional greeting name query in the compiled OpenAPI document',
            )
            if (config.db !== 'none')
              assert.ok(
                doc.paths['/health'].get.responses['503'],
                'Document database readiness failures',
              )
            if (config.auth === 'better-auth')
              assert.ok(
                doc.paths['/api/me'].get.responses['401'],
                'Document the session requirement',
              )
            if (config.posts === 'yes') {
              for (const [route, method] of [
                ['/api/posts', 'post'],
                ['/api/posts/{id}', 'patch'],
              ]) {
                const operation = doc.paths[route]?.[method]
                const body =
                  operation?.requestBody?.content?.['application/json']?.schema
                const model = body?.$ref
                  ? doc.components?.schemas?.[body.$ref.split('/').pop()]
                  : body
                assert.ok(
                  model?.properties?.title && model.properties.content,
                  'Document the Posts request fields on ' +
                    method +
                    ' ' +
                    route,
                )
              }
            }
          }
          if (standard) {
            const example = (route, status) => {
              const media =
                doc.paths[route].get.responses[status]?.content?.[
                  'application/json'
                ]
              const value =
                media?.example ?? Object.values(media?.examples ?? {})[0]?.value
              assert.ok(
                value,
                'Missing JSON response example for ' + route + ' ' + status,
              )
              return value
            }
            checkSuccess(example('/api', '200'), 'Greeting retrieved')
            checkValidation(example('/api', '400'))
            if (config.auth === 'better-auth')
              assert.equal(
                typeof example('/api/me', '200').data?.email,
                'string',
              )
          }
          const ui = await fetch(origin + '/docs')
          assert.equal(ui.status, 200)
          const html = await ui.text()
          if (
            config.recipeVersion >= 35 &&
            config.docs === 'scalar' &&
            config.auth === 'better-auth'
          ) {
            for (const source of [
              '/openapi.json',
              '/api/auth/open-api/generate-schema',
            ])
              assert.ok(
                html.includes(source),
                'Missing Scalar source ' + source,
              )
          }
          if (config.recipeVersion >= 22) {
            assert.equal(
              ui.headers.get('x-content-type-options'),
              'nosniff',
              'Register Helmet before the documentation middleware',
            )
            const csp = ui.headers.get('content-security-policy')
            assert.ok(csp, 'Expected Helmet CSP on the documentation UI')
            if (config.docs === 'scalar') {
              const nonce = /<script\b[^>]*\bnonce=["']([^"']+)["']/i.exec(
                html,
              )?.[1]
              assert.ok(
                nonce && csp.includes("'nonce-" + nonce + "'"),
                'Expected a Scalar script nonce allowed by its CSP',
              )
            }
          }
          if (config.docs === 'swagger') {
            const css = await fetch(origin + '/docs/swagger-ui.css')
            assert.equal(css.status, 200)
            assert.match(css.headers.get('content-type') ?? '', /text\/css/i)
          }
          assert.match(
            html,
            config.docs === 'swagger' ? /swagger-ui/i : /scalar/i,
          )
        }
      }
      if (config.auth === 'none') {
        assert.equal(await getStatus(mePath), 404, 'auth-free GET ' + mePath)
        assert.equal(
          await getStatus('/api/auth/get-session'),
          404,
          'auth-free Better Auth session endpoint',
        )
      }
    }
    if (fullstack) {
      await waitForRoute(webOrigin + '/api/health')
      if (config.recipeVersion >= 6) {
        const browserTools = await mkdtemp(path.join(tmpdir(), 'bn-browser-'))
        try {
          await writeFile(
            path.join(browserTools, 'package.json'),
            '{"private":true}\n',
          )
          runManager(
            'npm',
            [
              'install',
              '--no-save',
              '--no-package-lock',
              '--no-audit',
              '--no-fund',
              '--ignore-scripts',
              'playwright-core@1.65.1',
            ],
            process.env,
            'inherit',
            browserTools,
          )
          execFileSync(
            process.execPath,
            [
              path.join(import.meta.dirname, 'check-web.mjs'),
              webOrigin,
              config.auth,
              browserTools,
              String(config.recipeVersion),
              config.frontend,
              config.responses ?? 'native',
            ],
            { stdio: 'inherit' },
          )
        } finally {
          await rm(browserTools, { recursive: true, force: true })
        }
      }
      const page = await fetch(webOrigin, {
        signal: AbortSignal.timeout(30000),
      })
      assert.equal(page.status, 200, 'Web home page')
      assert.match(
        page.headers.get('content-type') ?? '',
        /text\/html/,
        'Web app must serve HTML',
      )
      const proxied = await fetch(webOrigin + '/api/health')
      assert.equal(proxied.status, 200, 'Nest health through the web app')
      assert.ok(await proxied.json(), 'Expected a JSON readiness response')
      if (config.auth === 'none') {
        for (const route of ['/api/auth/get-session', '/api/me'])
          assert.equal(
            (await fetch(webOrigin + route)).status,
            404,
            'Unexpected web route ' + route,
          )
      }
    }
    const query = (sql) =>
      docker(['exec', container, 'psql', '-U', 'postgres', '-Atc', sql])
    let session
    if (config.auth === 'better-auth') {
      session = await checkSession(
        webOrigin,
        fullstack ? '/api/me' : mePath,
        config.responses === 'standard',
        config.bearer,
        origin,
      )
      if (config.recipeVersion >= 33)
        await checkOrganization(
          webOrigin,
          config.organization === 'yes',
          session,
          query,
        )
      if (config.recipeVersion >= 28)
        await checkJwt(webOrigin, config.jwt === 'yes', session, query, origin)
      if (config.recipeVersion >= 27)
        await checkAdmin(webOrigin, config.admin === 'yes', session, query)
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
        rows.includes(session.email),
        'The signed-up account was not persisted in the test database',
      )
    }
    if (config.recipeVersion >= 25) {
      const editor =
        config.posts === 'yes' && session
          ? await checkSession(webOrigin, '/api/me', standard)
          : undefined
      await checkPosts(origin, config, session, editor, query)
    }
    if (config.recipeVersion >= 22)
      await checkApiDefaults(startScript, startEnv, greetingPath, standard)
    if (focused) {
      console.log(
        'Verified installed API: production build, readiness, validation and selected integrations.',
      )
      return
    }
    if (config.recipeVersion >= 19 && !fullstack) {
      const devPort = await availablePort()
      const waitForDev = startScript('start:dev', {
        ...startEnv,
        PORT: String(devPort),
      })
      await waitForDev('http://127.0.0.1:' + devPort + '/health')
    }
    if (!container) {
      console.log(
        'Verified clean install, tests, production build and HTTP health without a database.',
      )
      return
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
    if (fullstack) {
      const response = await fetch(webOrigin + '/api/health', {
        signal: AbortSignal.timeout(7000),
      })
      assert.ok(
        response.status >= 500,
        'Web readiness must reflect the API database outage',
      )
    }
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
