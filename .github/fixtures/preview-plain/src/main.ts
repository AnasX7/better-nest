import { StandardSchemaValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify'
import { AppModule } from './app.module.js'
import { loadEnv } from './config/env.js'

const { PORT } = loadEnv()
const app = await NestFactory.create<NestFastifyApplication>(
  AppModule,
  new FastifyAdapter(),
)
app.useGlobalPipes(new StandardSchemaValidationPipe())
app.enableShutdownHooks()
await app.listen(PORT, '0.0.0.0')
