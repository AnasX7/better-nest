import { start } from './application.js'
import { randomUUID } from 'node:crypto'
import { readCliEnv } from '../src/config/env.cli.js'
it('signs up and authenticates a session cookie', async () => {
  const app = await start()
  try {
    const url = await app.getUrl()
    expect((await fetch(url + '/me')).status).toBe(401)
    const email = randomUUID() + '@example.org'
    const password = randomUUID()
    for (const action of ['sign-up', 'sign-in']) {
      const res = await fetch(url + '/api/auth/' + action + '/email', {
        method: 'POST',
        headers: {
          origin: readCliEnv().BETTER_AUTH_URL,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email, name: 'Test', password }),
      })
      expect(res.status).toBe(200)
      const cookie = res.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; ')
      const me = await fetch(url + '/me', { headers: { cookie } })
      expect((await me.json()).email).toBe(email)
    }
  } finally {
    await app.close()
  }
})
