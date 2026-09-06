import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig } from '../types'

export function composeAppModuleContent(config: ProjectConfig): string {
  const isMonorepo = config.arch === 'monorepo'
  const hasDb = config.db !== 'none'
  const hasAuth = config.auth !== 'none'
  const isOrpc = config.api === 'orpc'

  const configModuleName = isMonorepo ? 'ConfigModule' : 'AppConfigModule'
  const configServiceName = isMonorepo ? 'ConfigService' : 'AppConfigService'

  const imports: string[] = [
    `import { ${isOrpc ? 'Logger, ' : ''}Module } from '@nestjs/common'`,
    "import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'",
    "import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'",
    "import { LoggerModule } from 'nestjs-pino'",
    "import { TransformInterceptor } from './common/interceptors/transform.interceptor'",
  ]

  if (isOrpc) {
    imports.push(
      "import { ORPCModule } from '@orpc/nest'",
      "import { onError, ORPCError } from '@orpc/server'",
      "import { RethrowHandlerPlugin } from '@orpc/server/plugins'",
    )
  }

  if (hasAuth) {
    imports.push("import { AuthModule } from './auth/auth.module'")
  }

  imports.push(
    `import { ${configModuleName} } from './config/config.module'`,
    `import { ${configServiceName} } from './config/config.service'`,
  )

  if (hasDb) {
    imports.push("import { DatabaseModule } from './database/database.module'")
  }

  imports.push("import { HealthModule } from './health/health.module'")

  if (hasDb) {
    imports.push("import { PostsModule } from './posts/posts.module'")
  }

  imports.push(
    "import { AppController } from './app.controller'",
    "import { AppService } from './app.service'",
  )

  if (isOrpc) {
    imports.push("\nconst orpcLogger = new Logger('oRPC')")
  }

  // Module imports array elements
  const moduleImports: string[] = [
    `    LoggerModule.forRootAsync({
      imports: [${configModuleName}],
      providers: [],
      inject: [${configServiceName}],
      useFactory: (config: ${configServiceName}) => ({
        pinoHttp: {
          level: config.isProduction ? 'info' : 'debug',
          transport: config.isProduction
            ? undefined
            : {
                target: 'pino-pretty',
                options: {
                  colorize: true,
                  singleLine: true,
                  translateTime: 'HH:MM:ss Z',
                },
              },
          autoLogging: {
            ignore: (req) => Boolean(req.url && req.url.startsWith('/health')),
          },
          redact: ['req.headers.authorization', 'req.headers.cookie'],
        },
      }),
    }),`,
    `    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),`,
  ]

  if (isOrpc) {
    moduleImports.push(`    ORPCModule.forRoot({
      plugins: [
        new RethrowHandlerPlugin({
          filter: (error) => !(error instanceof ORPCError),
        }),
      ],
      interceptors: [
        onError((error: any) => {
          orpcLogger.error(\`[oRPC Error]: \${error.message}\`, error.stack)
        }),
      ],
    }),`)
  }

  moduleImports.push(`    ${configModuleName},`)

  if (hasDb) {
    moduleImports.push('    DatabaseModule,')
  }

  if (hasAuth) {
    moduleImports.push('    AuthModule,')
  }

  moduleImports.push('    HealthModule,')

  if (hasDb) {
    moduleImports.push('    PostsModule,')
  }

  return `${imports.join('\n')}

@Module({
  imports: [
${moduleImports.join('\n')}
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
  ],
})
export class AppModule {}
`
}

export async function writeAppModuleTs(
  targetDir: string,
  config: ProjectConfig,
): Promise<void> {
  const appModulePath =
    config.arch === 'monorepo'
      ? path.join(targetDir, 'apps/server/src/app.module.ts')
      : path.join(targetDir, 'src/app.module.ts')

  if (await fs.pathExists(path.dirname(appModulePath))) {
    await fs.writeFile(appModulePath, composeAppModuleContent(config), 'utf8')
  }
}
