// Invoked only for a completed full-stack build, using a disposable tools directory.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const [origin, auth, tools] = process.argv.slice(2)
const require = createRequire(path.join(tools, 'package.json'))
const { chromium } = require('playwright-core')
const systemChromium = ['/usr/bin/chromium', '/usr/bin/chromium-browser'].find(
  existsSync,
)
const executablePath = process.env.BETTER_NEST_CHROMIUM || systemChromium
if (!executablePath)
  execFileSync(
    process.execPath,
    [
      path.join(
        path.dirname(require.resolve('playwright-core/package.json')),
        'cli.js',
      ),
      'install',
      'chromium',
      '--only-shell',
    ],
    { stdio: 'inherit' },
  )

const browser = await chromium.launch({ executablePath, headless: true })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(15000)
  const requests = []
  page.on('request', (request) =>
    requests.push(new URL(request.url()).pathname),
  )
  const responseFor = (route) =>
    page.waitForResponse(
      (response) => response.url() === origin + route && response.ok(),
    )
  await Promise.all([responseFor('/api/health'), page.goto(origin)])
  await page.getByText('API online', { exact: true }).waitFor()
  if (auth === 'better-auth') {
    const email = 'browser-' + randomBytes(12).toString('hex') + '@example.org'
    const password = randomBytes(24).toString('hex')
    for (const [action, label] of [
      ['sign-up', 'Sign up'],
      ['sign-in', 'Sign in'],
    ]) {
      if (action === 'sign-in') {
        await page.context().clearCookies()
        await page.reload()
      }
      await page.getByLabel('Email', { exact: true }).fill(email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      const [, identity] = await Promise.all([
        responseFor('/api/auth/' + action + '/email'),
        responseFor('/api/me'),
        page.getByRole('button', { name: label, exact: true }).click(),
      ])
      assert.equal((await identity.json()).email, email)
      await page.getByText(email).filter({ visible: true }).first().waitFor()
    }
  } else {
    assert.equal(
      await page.locator('input[type=password]').count(),
      0,
      'Unexpected password field',
    )
    for (const role of ['link', 'button']) {
      assert.equal(
        await page
          .getByRole(role, { name: /sign[ -]?(in|up)|log[ -]?in/i })
          .count(),
        0,
        'Unexpected authentication ' + role,
      )
    }
    assert.ok(
      !requests.some(
        (route) => route === '/api/me' || route.startsWith('/api/auth/'),
      ),
      'Unexpected authentication request',
    )
  }
  // Hold the response so the initial render cannot masquerade as an outage.
  let release
  const paused = new Promise((resolve) => {
    release = resolve
  })
  await page.route('**/api/health', async (route) => {
    await paused
    await route.fulfill({ status: 503, body: '{}' })
  })
  try {
    await Promise.all([
      page.waitForRequest(origin + '/api/health'),
      page.reload({ waitUntil: 'domcontentloaded' }),
    ])
    await page.getByText('Checking', { exact: true }).waitFor()
    const response = page.waitForResponse(
      (r) => r.url() === origin + '/api/health' && r.status() === 503,
    )
    release()
    await (await response).finished()
    await page.getByText('API offline', { exact: true }).waitFor()
  } finally {
    release()
  }
  console.log('Browser verified readiness and the selected session behavior.')
} finally {
  await browser.close()
}
