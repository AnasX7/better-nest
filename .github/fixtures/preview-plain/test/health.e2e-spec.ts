import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { HealthModule } from '../src/health/health.module.js'

describe('Database readiness (e2e)', () => {
  let app: NestFastifyApplication

  async function createApp() {
    const module = await Test.createTestingModule({
      imports: [HealthModule],
    }).compile()
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    )
    await app.init()
  }

  afterEach(async () => {
    vi.unstubAllEnvs()
    await app.close()
  })

  it('succeeds with the configured database online', async () => {
    await createApp()
    expect((await app.inject('/health')).statusCode).toBe(200)
  })

  it('reports HTTP 503 for an unreachable database', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost:1/offline')
    await createApp()
    expect((await app.inject('/health')).statusCode).toBe(503)
  })
})
