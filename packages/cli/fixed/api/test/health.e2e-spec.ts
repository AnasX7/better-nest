import { start } from './application.js'

it('serves /health', async () => {
  const app = await start()
  try {
    const response = await fetch((await app.getUrl()) + '/health')

    expect(response.status).toBe(200)
  } finally {
    await app.close()
  }
})
