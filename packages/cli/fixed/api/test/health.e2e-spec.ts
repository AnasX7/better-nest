import { start } from './application.js'
it('serves /health', async () => {
  const app = await start()
  try {
    expect((await fetch((await app.getUrl()) + '/health')).status).toBe(200)
  } finally {
    await app.close()
  }
})
