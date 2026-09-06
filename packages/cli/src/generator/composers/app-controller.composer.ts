import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig } from '../types'

export function composeAppControllerContent(config: ProjectConfig): string {
  const hasAuth = config.auth !== 'none'
  const isClassValidator = config.validation === 'class-validator'

  const imports: string[] = [
    "import { Body, Controller, Get, Logger, Post } from '@nestjs/common'",
  ]

  if (hasAuth) {
    imports.push(
      "import { AllowAnonymous, Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth'",
    )
  }

  if (isClassValidator) {
    imports.push("import { IsString, MinLength } from 'class-validator'")
  } else {
    imports.push("import { z } from 'zod'")
  }

  if (hasAuth) {
    imports.push("import { AuthService } from '@/auth/auth.service'")
  }
  imports.push("import { AppService } from '@/app.service'")

  const echoDtoDefinition = isClassValidator
    ? `class EchoDto {
  @IsString()
  @MinLength(3, { message: 'Message must be at least 3 characters' })
  message!: string
}`
    : `const echoSchema = z.object({
  message: z.string().min(3, 'Message must be at least 3 characters'),
})

type EchoDto = z.infer<typeof echoSchema>`

  const constructorParams = hasAuth
    ? `  constructor(
    private readonly appService: AppService,
    private readonly authService: AuthService,
  ) {}`
    : `  constructor(private readonly appService: AppService) {}`

  const allowAnonDecorator = hasAuth ? '  @AllowAnonymous()\n' : ''

  const echoBodyDecorator = isClassValidator
    ? '@Body() body: EchoDto'
    : '@Body({ schema: echoSchema }) body: EchoDto'

  const authEndpoints = hasAuth
    ? `\n  @Get('me')
  getProfile(@Session() session: UserSession) {
    this.logger.log(\`Fetching profile for user: \${session.user.id}\`)
    return session
  }

  @Roles(['admin'])
  @Get('admin/dashboard')
  getAdminDashboard(@Session() session: UserSession) {
    this.logger.log(\`Admin accessed dashboard: \${session.user.id}\`)
    return {
      message: 'Welcome to the admin dashboard',
      adminUser: session.user,
    }
  }`
    : ''

  return `${imports.join('\n')}

${echoDtoDefinition}

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name)

${constructorParams}

${allowAnonDecorator}  @Get()
  getHello(): string {
    this.logger.log('Executing getHello endpoint')
    return this.appService.getHello()
  }

${allowAnonDecorator}  @Post('echo')
  echo(${echoBodyDecorator}) {
    this.logger.log(\`Echoing message: \${body.message}\`)
    return { echo: body.message }
  }${authEndpoints}
}
`
}

export async function writeAppControllerTs(
  targetDir: string,
  config: ProjectConfig,
): Promise<void> {
  const controllerPath =
    config.arch === 'monorepo'
      ? path.join(targetDir, 'apps/server/src/app.controller.ts')
      : path.join(targetDir, 'src/app.controller.ts')

  if (await fs.pathExists(path.dirname(controllerPath))) {
    await fs.writeFile(
      controllerPath,
      composeAppControllerContent(config),
      'utf8',
    )
  }
}
