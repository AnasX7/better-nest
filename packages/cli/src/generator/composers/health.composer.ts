import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig } from '../types'

export function composeHealthControllerContent(config: ProjectConfig): string {
  const hasDb = config.db !== 'none'
  const isMongo = config.db === 'mongodb'
  const hasAuth = config.auth !== 'none'
  const isSqlite = config.db === 'sqlite'

  const terminusImports = ['HealthCheck', 'HealthCheckService']
  if (isMongo) {
    terminusImports.push('MongooseHealthIndicator')
  }

  const imports: string[] = [
    "import { Controller, Get } from '@nestjs/common'",
    `import { ${terminusImports.join(', ')} } from '@nestjs/terminus'`,
    "import { SkipThrottle } from '@nestjs/throttler'",
  ]

  if (hasDb && !isMongo) {
    imports.push("import { sql } from 'drizzle-orm'")
  }

  if (hasAuth) {
    imports.push(
      "import { AllowAnonymous } from '@thallesp/nestjs-better-auth'",
    )
  }

  imports.push(
    "import { BypassTransform } from '@/common/decorators/bypass-transform.decorator'",
  )

  if (hasDb && !isMongo) {
    imports.push(
      "import { DatabaseService } from '@/database/database.service'",
    )
  }

  const constructorParams = isMongo
    ? `  constructor(
    private readonly health: HealthCheckService,
    private readonly mongoose: MongooseHealthIndicator,
  ) {}`
    : hasDb
      ? `  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseService,
  ) {}`
      : `  constructor(private readonly health: HealthCheckService) {}`

  const allowAnonDecorator = hasAuth ? '  @AllowAnonymous()\n' : ''

  const dbPingCall = isSqlite
    ? 'await this.database.db.run(sql`SELECT 1`)'
    : 'await this.database.db.execute(sql`SELECT 1`)'

  const healthCheckLogic = isMongo
    ? `    return this.health.check([
      () => this.mongoose.pingCheck('database'),
    ])`
    : hasDb
      ? `    return this.health.check([
      async () => {
        try {
          ${dbPingCall}
          return {
            database: { status: 'up' },
          }
        } catch (error) {
          return {
            database: {
              status: 'down',
              message: error instanceof Error ? error.message : 'Unknown error',
            },
          }
        }
      },
    ])`
      : '    return this.health.check([])'

  return `${imports.join('\n')}

@SkipThrottle()
@Controller('health')
export class HealthController {
${constructorParams}

${allowAnonDecorator}  @BypassTransform()
  @Get()
  @HealthCheck()
  check() {
${healthCheckLogic}
  }
}
`
}

export async function writeHealthControllerTs(
  targetDir: string,
  config: ProjectConfig,
): Promise<void> {
  const healthPath =
    config.arch === 'monorepo'
      ? path.join(targetDir, 'apps/server/src/health/health.controller.ts')
      : path.join(targetDir, 'src/health/health.controller.ts')

  if (await fs.pathExists(path.dirname(healthPath))) {
    await fs.writeFile(
      healthPath,
      composeHealthControllerContent(config),
      'utf8',
    )
  }
}
