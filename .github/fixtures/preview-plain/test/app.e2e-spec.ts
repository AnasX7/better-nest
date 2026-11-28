import { StandardSchemaValidationPipe } from '@nestjs/common'
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { AppModule } from '../src/app.module.js'

describe('AppController (e2e)', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile()
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    )
    app.useGlobalPipes(new StandardSchemaValidationPipe())
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('serves the public greeting', async () => {
    const response = await app.inject({ method: 'GET', url: '/' })
    expect(response.statusCode).toBe(200)
    expect(response.payload).toBe('Hello World!')
  })

  it('validates and trims the name query', async () => {
    expect((await app.inject('/?name=%20Ada%20')).payload).toBe('Hello Ada!')
    expect((await app.inject('/?name=%20')).statusCode).toBe(400)
  })
})
