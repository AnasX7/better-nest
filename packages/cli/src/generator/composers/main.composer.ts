import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig } from '../types'

export function composeMainContent(config: ProjectConfig): string {
  const isMonorepo = config.arch === 'monorepo'
  const isFastify = config.http === 'fastify'
  const docs = config.docs || 'scalar'
  const isClassValidator = config.validation === 'class-validator'

  // Imports
  const imports: string[] = ["import { NestFactory } from '@nestjs/core'"]

  if (config.http === 'node')
    imports.push("import {NodeAdapter} from '@nestjs/platform-node'")
  if (isFastify) {
    imports.push(
      "import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'",
      "import fastifyCompress from '@fastify/compress'",
      "import fastifyHelmet from '@fastify/helmet'",
    )
  } else {
    imports.push(
      "import compression from 'compression'",
      "import helmet from 'helmet'",
    )
  }

  if (docs !== 'none') {
    imports.push(
      "import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'",
    )
    if (docs === 'scalar') {
      imports.push(
        "import { apiReference } from '@scalar/nestjs-api-reference'",
      )
    }
  }

  if (isClassValidator) {
    imports.push("import { ValidationPipe } from '@nestjs/common'")
  } else {
    imports.push(
      "import { StandardSchemaValidationPipe } from '@nestjs/common'",
    )
  }

  imports.push(
    "import { Logger } from 'nestjs-pino'",
    "import { HttpExceptionFilter } from '@/common/filters/http-exception.filter'",
  )

  if (isMonorepo) {
    imports.push("import { ConfigService } from '@/config/config.service'")
  } else {
    imports.push("import { AppConfigService } from '@/config/config.service'")
  }

  imports.push("import { AppModule } from '@/app.module'")

  // Application Factory Creation
  const appCreation = isFastify
    ? `  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
    {
      bufferLogs: true,
      bodyParser: ${config.auth === 'none'},
    },
  )`
    : `  const app = await NestFactory.create(AppModule, ${config.http === 'node' ? 'new NodeAdapter(), ' : ''}{
    bufferLogs: true,
    bodyParser: ${config.auth === 'none'},
  })`

  // Middleware Registration
  const middleware = isFastify
    ? `  await app.register(fastifyCompress, {
    encodings: ['gzip', 'deflate'],
  })

  await app.register(fastifyHelmet, {
    contentSecurityPolicy: false,
  })`
    : `  app.use(compression())
  app.use(helmet({ contentSecurityPolicy: false }))`

  // Docs Exclude Prefix
  const excludePrefix = docs !== 'none' ? "['health', 'docs']" : "['health']"

  const globalPipe = isClassValidator
    ? '  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))'
    : '  app.useGlobalPipes(new StandardSchemaValidationPipe())'

  // Config Service & CORS
  const configResolution = isMonorepo
    ? `  const config = app.get(ConfigService)
  const trustedOrigins = config
    .get('TRUSTED_ORIGINS')
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean) || ['http://localhost:3000']

  app.enableCors({
    origin: trustedOrigins,
    credentials: true,
  })`
    : `  const config = app.get(AppConfigService)

  app.enableCors({
    origin: config.trustedOrigins,
    credentials: true,
  })`

  // Documentation Block
  let docsBlock = ''
  if (docs === 'scalar') {
    const scalarFastifyParam = isFastify ? '\n        withFastify: true,' : ''
    docsBlock = `\n  if (!config.isProduction || config.get('ENABLE_DOCS')) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('NestJS v12 API')
      .setDescription('NestJS v12 API Reference')
      .setVersion('1.0')
      .addBearerAuth()
      .build()

    const document = SwaggerModule.createDocument(app, swaggerConfig)

    app.use(
      '/docs',
      apiReference({${scalarFastifyParam}
        spec: {
          content: document,
        },
      }),
    )
  }\n`
  } else if (docs === 'swagger') {
    docsBlock = `\n  if (!config.isProduction || config.get('ENABLE_DOCS')) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('NestJS v12 API')
      .setDescription('NestJS v12 API Reference')
      .setVersion('1.0')
      .addBearerAuth()
      .build()

    const document = SwaggerModule.createDocument(app, swaggerConfig)
    SwaggerModule.setup('docs', app, document)
  }\n`
  }

  // Listen Block
  const listenBlock = isFastify
    ? `  const port = config.get('PORT')

  await app.listen({
    port,
    host: '0.0.0.0',
  })`
    : `  const port = config.get('PORT')

  await app.listen(port, '0.0.0.0')`

  return `${imports.join('\n')}

async function bootstrap() {
${appCreation}

  app.useLogger(app.get(Logger))
  app.enableShutdownHooks()

${middleware}

  app.setGlobalPrefix('api', {
    exclude: ${excludePrefix},
  })

${globalPipe}
  app.useGlobalFilters(new HttpExceptionFilter())

${configResolution}
${docsBlock}
${listenBlock}
}
await bootstrap()
`
}

export async function writeMainTs(
  targetDir: string,
  config: ProjectConfig,
): Promise<void> {
  const mainPath =
    config.arch === 'monorepo'
      ? path.join(targetDir, 'apps/server/src/main.ts')
      : path.join(targetDir, 'src/main.ts')

  if (await fs.pathExists(path.dirname(mainPath))) {
    await fs.writeFile(mainPath, composeMainContent(config), 'utf8')
  }
}
