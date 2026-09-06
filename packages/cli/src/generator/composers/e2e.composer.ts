import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig } from '../types'

export function composeAppE2eSpecContent(config: ProjectConfig): string {
  const isFastify = config.http !== 'express'
  const hasDb = config.db !== 'none'
  const docs = config.docs || 'scalar'

  const excludePrefix = docs !== 'none' ? "['health', 'docs']" : "['health']"

  const imports: string[] = [
    "import { vi } from 'vitest'",
    "import { Test, TestingModule } from '@nestjs/testing'",
  ]

  if (isFastify) {
    imports.push(
      "import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'",
    )
  } else {
    imports.push(
      "import request from 'supertest'",
      "import type { INestApplication } from '@nestjs/common'",
    )
  }

  if (hasDb) {
    if (config.db === 'mongodb') {
      imports.push(
        "import { MongooseHealthIndicator } from '@nestjs/terminus'",
        "import { DatabaseModule } from '@/database/database.module'",
        "import { DatabaseService } from '@/database/database.service'",
        "import { PostsModule } from '@/posts/posts.module'",
      )
    } else {
      imports.push(
        "import { DatabaseService } from '@/database/database.service'",
      )
    }
  }

  imports.push("import { AppModule } from '@/app.module'")

  const appType = isFastify ? 'NestFastifyApplication' : 'INestApplication'

  const dbMock = hasDb
    ? config.db === 'mongodb'
      ? `\n      .overrideModule(DatabaseModule)
      .useModule({
        module: class MockDatabaseModule {},
        providers: [
          {
            provide: DatabaseService,
            useValue: { connection: { readyState: 1 } },
          },
        ],
        exports: [DatabaseService],
      })
      .overrideModule(PostsModule)
      .useModule({
        module: class MockPostsModule {},
      })
      .overrideProvider(MongooseHealthIndicator)
      .useValue({
        pingCheck: vi.fn().mockResolvedValue({ database: { status: 'up' } }),
      })`
      : `\n      .overrideProvider(DatabaseService)
      .useValue({
        db: {
          execute: vi.fn().mockResolvedValue([{ 1: 1 }]),
          run: vi.fn().mockReturnValue({ changes: 1 }),
        },
        client: {
          end: vi.fn().mockResolvedValue(undefined),
          close: vi.fn(),
        },
      })`
    : ''

  const appInit = isFastify
    ? `    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    )
    app.setGlobalPrefix('api', {
      exclude: ${excludePrefix},
    })
    await app.init()
    await app.getHttpAdapter().getInstance().ready()`
    : `    app = moduleFixture.createNestApplication()
    app.setGlobalPrefix('api', {
      exclude: ${excludePrefix},
    })
    await app.init()`

  const apiTest = isFastify
    ? `  it('/api (GET)', async () => {
    const result = await app.inject({
      method: 'GET',
      url: '/api',
    })
    expect(result.statusCode).toBe(200)
    const json = JSON.parse(result.payload)
    expect(json).toMatchObject({
      statusCode: 200,
      success: true,
      data: 'Hello World!',
    })
    expect(json.meta?.timestamp).toBeDefined()
  })`
    : `  it('/api (GET)', async () => {
    const result = await request(app.getHttpServer()).get('/api')
    expect(result.status).toBe(200)
    const json = result.body
    expect(json).toMatchObject({
      statusCode: 200,
      success: true,
      data: 'Hello World!',
    })
    expect(json.meta?.timestamp).toBeDefined()
  })`

  const healthDbCheck = hasDb
    ? `\n    expect(json.info?.database?.status).toBe('up')`
    : ''

  const healthTest = isFastify
    ? `  it('/health (GET)', async () => {
    const result = await app.inject({
      method: 'GET',
      url: '/health',
    })
    expect(result.statusCode).toBe(200)
    const json = JSON.parse(result.payload)
    expect(json.status).toBe('ok')${healthDbCheck}
  })`
    : `  it('/health (GET)', async () => {
    const result = await request(app.getHttpServer()).get('/health')
    expect(result.status).toBe(200)
    const json = result.body
    expect(json.status).toBe('ok')${healthDbCheck}
  })`

  return `${imports.join('\n')}

describe('AppController (e2e)', () => {
  let app: ${appType}

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })${dbMock}
      .compile()

${appInit}
  })

${apiTest}

${healthTest}

  afterEach(async () => {
    await app.close()
  })
})
`
}

export async function writeAppE2eSpec(
  targetDir: string,
  config: ProjectConfig,
): Promise<void> {
  const e2ePath =
    config.arch === 'monorepo'
      ? path.join(targetDir, 'apps/server/test/app.e2e-spec.ts')
      : path.join(targetDir, 'test/app.e2e-spec.ts')

  if (await fs.pathExists(path.dirname(e2ePath))) {
    await fs.writeFile(e2ePath, composeAppE2eSpecContent(config), 'utf8')
  }
}
