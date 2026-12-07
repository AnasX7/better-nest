import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'path'
import fs from 'fs-extra'
import os from 'os'
import { executeGenerator } from '../src/generator/index'
import type { ProjectConfig } from '../src/generator/types'

describe('create-better-nest Generator Engine', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'better-nest-test-'))
  })

  afterEach(async () => {
    if (await fs.pathExists(tempDir)) {
      await fs.remove(tempDir)
    }
  })

  it('scaffolds Standalone default (Fastify + Postgres + Better Auth + Scalar)', async () => {
    const config: ProjectConfig = {
      projectName: 'test-standalone-default',
      targetDir: tempDir,
      arch: 'standalone',
      frontend: 'none',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: ['docker'],
    }

    await executeGenerator(config)

    // Check main files
    expect(await fs.pathExists(path.join(tempDir, 'src/main.ts'))).toBe(true)
    expect(await fs.pathExists(path.join(tempDir, 'src/auth/auth.ts'))).toBe(
      true,
    )
    expect(
      await fs.pathExists(path.join(tempDir, 'src/database/schema/index.ts')),
    ).toBe(true)
    expect(await fs.pathExists(path.join(tempDir, 'docker-compose.yml'))).toBe(
      true,
    )
    expect(await fs.pathExists(path.join(tempDir, '.mcp.json'))).toBe(true)

    // Verify Fastify and Scalar in main.ts
    const mainContent = await fs.readFile(
      path.join(tempDir, 'src/main.ts'),
      'utf8',
    )
    expect(mainContent).toContain('FastifyAdapter')
    expect(mainContent).toContain('withFastify: true')
    expect(mainContent).toContain('bodyParser: false')

    // Verify package.json dependencies
    const pkg = await fs.readJson(path.join(tempDir, 'package.json'))
    expect(pkg.dependencies).toHaveProperty('@nestjs/platform-fastify')
    expect(pkg.dependencies).toHaveProperty('better-auth')
    expect(pkg.dependencies).toHaveProperty('drizzle-orm')
    expect(pkg.dependencies).toHaveProperty('@scalar/nestjs-api-reference')

    // Verify docker-compose
    const composeContent = await fs.readFile(
      path.join(tempDir, 'docker-compose.yml'),
      'utf8',
    )
    expect(composeContent).toContain('postgres:')
    expect(composeContent).toContain('pgdata:')
  })

  it('scaffolds Standalone minimal (Express + DB None + Auth None + Docs None)', async () => {
    const config: ProjectConfig = {
      projectName: 'test-standalone-minimal',
      targetDir: tempDir,
      arch: 'standalone',
      frontend: 'none',
      http: 'express',
      db: 'none',
      orm: 'none',
      auth: 'none',
      docs: 'none',
      pm: 'bun',
      git: false,
      install: false,
      addons: [],
    }

    await executeGenerator(config)

    // Check that stripped directories are removed
    expect(await fs.pathExists(path.join(tempDir, 'src/auth'))).toBe(false)
    expect(await fs.pathExists(path.join(tempDir, 'src/database'))).toBe(false)
    expect(await fs.pathExists(path.join(tempDir, 'src/posts'))).toBe(false)
    expect(await fs.pathExists(path.join(tempDir, 'docker-compose.yml'))).toBe(
      false,
    )
    expect(await fs.pathExists(path.join(tempDir, '.mcp.json'))).toBe(true)

    // Verify Express in main.ts
    const mainContent = await fs.readFile(
      path.join(tempDir, 'src/main.ts'),
      'utf8',
    )
    expect(mainContent).not.toContain('FastifyAdapter')
    expect(mainContent).toContain('app.use(compression())')
    expect(mainContent).toContain(
      'app.use(helmet({ contentSecurityPolicy: false }))',
    )
    expect(mainContent).not.toContain('apiReference')

    // Verify decoupled controllers
    const appController = await fs.readFile(
      path.join(tempDir, 'src/app.controller.ts'),
      'utf8',
    )
    expect(appController).not.toContain('AuthService')
    expect(appController).not.toContain('@Session')
    expect(appController).not.toContain('@Roles')

    const healthController = await fs.readFile(
      path.join(tempDir, 'src/health/health.controller.ts'),
      'utf8',
    )
    expect(healthController).not.toContain('DatabaseService')
    expect(healthController).not.toContain('@AllowAnonymous')

    // Verify package.json cleanup
    const pkg = await fs.readJson(path.join(tempDir, 'package.json'))
    expect(pkg.dependencies).toHaveProperty('@nestjs/platform-express')
    expect(pkg.dependencies).not.toHaveProperty('@nestjs/platform-fastify')
    expect(pkg.dependencies).not.toHaveProperty('better-auth')
    expect(pkg.dependencies).not.toHaveProperty('drizzle-orm')
    expect(pkg.dependencies).not.toHaveProperty('@scalar/nestjs-api-reference')
  })

  it.each(['standalone', 'monorepo'] as const)(
    'uses native Node in %s bootstrap, tests and exception filters',
    async (arch) => {
      await executeGenerator({
        projectName: 'native',
        targetDir: tempDir,
        arch,
        frontend: 'none',
        http: 'node',
        db: 'postgres',
        orm: 'drizzle',
        auth: 'better-auth',
        docs: 'none',
        pm: 'npm',
        git: false,
        addons: [],
      })
      const server =
        arch === 'monorepo' ? path.join(tempDir, 'apps/server') : tempDir
      for (const file of ['src/main.ts', 'test/app.e2e-spec.ts'])
        expect(await fs.readFile(path.join(server, file), 'utf8')).toContain(
          'new NodeAdapter()',
        )
      expect(
        await fs.readFile(
          path.join(server, 'src/common/filters/http-exception.filter.ts'),
          'utf8',
        ),
      ).toContain('NodeResponse')
      const pkg = await fs.readJson(path.join(server, 'package.json'))
      expect(pkg.dependencies['@nestjs/platform-node']).toBeTruthy()
      expect(pkg.dependencies['@nestjs/platform-fastify']).toBeUndefined()
      expect(pkg.dependencies['@nestjs/platform-express']).toBeUndefined()
    },
  )

  it('scaffolds Standalone with TanStack Router client and PostgreSQL', async () => {
    const config: ProjectConfig = {
      projectName: 'test-standalone-tanstack',
      targetDir: tempDir,
      arch: 'standalone',
      frontend: 'tanstack-router',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'none',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: ['docker'],
    }

    await executeGenerator(config)

    // Check TanStack Router client
    expect(await fs.pathExists(path.join(tempDir, 'client/package.json'))).toBe(
      true,
    )
    expect(
      await fs.pathExists(path.join(tempDir, 'client/src/routes/__root.tsx')),
    ).toBe(true)
    expect(
      await fs.pathExists(path.join(tempDir, 'client/vite.config.ts')),
    ).toBe(true)

    const clientPkg = await fs.readJson(
      path.join(tempDir, 'client/package.json'),
    )
    expect(clientPkg.dependencies).toHaveProperty('@tanstack/react-router')
  })

  it('scaffolds Monorepo with Next.js 16 App Router', async () => {
    const config: ProjectConfig = {
      projectName: 'test-mono-next16',
      targetDir: tempDir,
      arch: 'monorepo',
      frontend: 'next',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: ['docker'],
    }

    await executeGenerator(config)

    // Check monorepo workspace apps
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/server/src/main.ts')),
    ).toBe(true)
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/package.json')),
    ).toBe(true)
    expect(
      await fs.pathExists(path.join(tempDir, 'packages/ui/package.json')),
    ).toBe(true)

    // Verify Next.js 16 version
    const webPkg = await fs.readJson(
      path.join(tempDir, 'apps/web/package.json'),
    )
    expect(webPkg.dependencies.next).toMatch(/\^16\./)

    // Verify docker-compose has both server and web
    const compose = await fs.readFile(
      path.join(tempDir, 'docker-compose.yml'),
      'utf8',
    )
    expect(compose).toContain('server:')
    expect(compose).toContain('web:')
    expect(compose).toContain('postgres:')
  })

  it('scaffolds Monorepo with TanStack Start', async () => {
    const config: ProjectConfig = {
      projectName: 'test-mono-tanstack-start',
      targetDir: tempDir,
      arch: 'monorepo',
      frontend: 'tanstack-start',
      http: 'express',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: ['docker'],
    }

    await executeGenerator(config)

    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/package.json')),
    ).toBe(true)
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/src/routes/__root.tsx')),
    ).toBe(true)

    const webPkg = await fs.readJson(
      path.join(tempDir, 'apps/web/package.json'),
    )
    expect(webPkg.dependencies).toHaveProperty('@tanstack/react-start')
    expect(webPkg.dependencies).toHaveProperty('@tanstack/react-router')

    // TanStack Start Dockerfile verification
    const webDockerfile = await fs.readFile(
      path.join(tempDir, 'apps/web/Dockerfile'),
      'utf8',
    )
    expect(webDockerfile).toContain('TanStack Start')
  })

  it('scaffolds Monorepo Pure Backend (frontend: none, db: none)', async () => {
    const config: ProjectConfig = {
      projectName: 'test-mono-backend-only',
      targetDir: tempDir,
      arch: 'monorepo',
      frontend: 'none',
      http: 'fastify',
      db: 'none',
      orm: 'none',
      auth: 'none',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: ['docker'],
    }

    await executeGenerator(config)

    // Verify apps/web and packages/ui were deleted
    expect(await fs.pathExists(path.join(tempDir, 'apps/web'))).toBe(false)
    expect(await fs.pathExists(path.join(tempDir, 'packages/ui'))).toBe(false)
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/server/src/main.ts')),
    ).toBe(true)

    // Verify docker-compose has ONLY server (no web, no postgres)
    const compose = await fs.readFile(
      path.join(tempDir, 'docker-compose.yml'),
      'utf8',
    )
    expect(compose).toContain('server:')
    expect(compose).not.toContain('web:')
    expect(compose).not.toContain('postgres:')
  })

  it('adapts Dockerfiles for pnpm package manager', async () => {
    const config: ProjectConfig = {
      projectName: 'test-pnpm-docker',
      targetDir: tempDir,
      arch: 'standalone',
      frontend: 'none',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'pnpm',
      git: false,
      install: false,
      addons: ['docker'],
    }

    await executeGenerator(config)

    const dockerfile = await fs.readFile(
      path.join(tempDir, 'Dockerfile'),
      'utf8',
    )
    expect(dockerfile).toContain(
      'corepack enable && corepack prepare pnpm@latest --activate',
    )
    expect(dockerfile).toContain('pnpm-lock.yaml')
    expect(dockerfile).toContain('pnpm install --frozen-lockfile')
    expect(dockerfile).toContain('pnpm run build')
  })

  it('correctly handles addon inclusions and exclusions', async () => {
    // Scaffold with no addons
    const noAddonsConfig: ProjectConfig = {
      projectName: 'test-no-addons',
      targetDir: tempDir,
      arch: 'standalone',
      frontend: 'none',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: [],
    }

    await executeGenerator(noAddonsConfig)

    expect(await fs.pathExists(path.join(tempDir, 'Dockerfile'))).toBe(false)
    expect(await fs.pathExists(path.join(tempDir, 'docker-compose.yml'))).toBe(
      false,
    )
    expect(await fs.pathExists(path.join(tempDir, '.mcp.json'))).toBe(true)
    expect(await fs.pathExists(path.join(tempDir, '.husky'))).toBe(false)
  })

  it('scaffolds Monorepo with api: "none" (feature-based frontend architecture and removes @repo/api)', async () => {
    const noneApiConfig: ProjectConfig = {
      projectName: 'test-monorepo-none-api',
      targetDir: tempDir,
      arch: 'monorepo',
      frontend: 'next',
      api: 'none',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: [],
    }

    await executeGenerator(noneApiConfig)

    // Verify packages/api was removed
    expect(await fs.pathExists(path.join(tempDir, 'packages/api'))).toBe(false)

    // Verify apps/web doesn't depend on @repo/api
    const webPkg = await fs.readJson(
      path.join(tempDir, 'apps/web/package.json'),
    )
    expect(webPkg.dependencies).not.toHaveProperty('@repo/api')

    // Verify feature-based architecture was scaffolded
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/src/features/posts')),
    ).toBe(true)
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/src/lib/api-client.ts')),
    ).toBe(true)
  })

  it('scaffolds Monorepo with api: "orpc" (configures contracts router and oRPC packages)', async () => {
    const orpcConfig: ProjectConfig = {
      projectName: 'test-monorepo-orpc',
      targetDir: tempDir,
      arch: 'monorepo',
      frontend: 'next',
      api: 'orpc',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: [],
    }

    await executeGenerator(orpcConfig)

    // Verify packages/contracts has @orpc/contract and postContract
    const contractsPkg = await fs.readJson(
      path.join(tempDir, 'packages/contracts/package.json'),
    )
    expect(contractsPkg.dependencies).toHaveProperty('@orpc/contract')
    expect(contractsPkg.dependencies).toHaveProperty('@orpc/openapi')

    const contractsPosts = await fs.readFile(
      path.join(tempDir, 'packages/contracts/src/posts.ts'),
      'utf8',
    )
    expect(contractsPosts).toContain('postContract')

    const contractsIndex = await fs.readFile(
      path.join(tempDir, 'packages/contracts/src/index.ts'),
      'utf8',
    )
    expect(contractsIndex).toContain('routerContract')

    // Verify packages/api has @orpc dependencies
    const apiPkg = await fs.readJson(
      path.join(tempDir, 'packages/api/package.json'),
    )
    expect(apiPkg.dependencies).toHaveProperty('@orpc/client')
    expect(apiPkg.dependencies).toHaveProperty('@orpc/contract')
    expect(apiPkg.dependencies).toHaveProperty('@orpc/openapi')
    expect(apiPkg.dependencies).toHaveProperty('@orpc/tanstack-query')

    // Verify packages/api/src/index.ts exports orpc and orpcClient with routerContract
    const apiIndex = await fs.readFile(
      path.join(tempDir, 'packages/api/src/index.ts'),
      'utf8',
    )
    expect(apiIndex).toContain('createORPCClient')
    expect(apiIndex).toContain('OpenAPILink')
    expect(apiIndex).toContain('routerContract')
    expect(apiIndex).toContain('createTanstackQueryUtils')
    expect(apiIndex).toContain('export const orpc')

    // Verify apps/server has @orpc dependencies and configuration
    const serverPkg = await fs.readJson(
      path.join(tempDir, 'apps/server/package.json'),
    )
    expect(serverPkg.dependencies).toHaveProperty('@orpc/nest')
    expect(serverPkg.dependencies).toHaveProperty('@orpc/server')
    expect(serverPkg.dependencies).toHaveProperty('@orpc/openapi')

    const appModule = await fs.readFile(
      path.join(tempDir, 'apps/server/src/app.module.ts'),
      'utf8',
    )
    expect(appModule).toContain('ORPCModule.forRoot')
    expect(appModule).toContain('RethrowHandlerPlugin')

    const postsController = await fs.readFile(
      path.join(tempDir, 'apps/server/src/posts/posts.controller.ts'),
      'utf8',
    )
    expect(postsController).toContain('@Implement')
  })
  it('scaffolds Standalone with class-validator (ValidationPipe, class DTOs, dependencies)', async () => {
    const cvConfig: ProjectConfig = {
      projectName: 'test-standalone-cv',
      targetDir: tempDir,
      arch: 'standalone',
      frontend: 'none',
      validation: 'class-validator',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: [],
    }

    await executeGenerator(cvConfig)

    // Verify package.json has class-validator & class-transformer
    const pkg = await fs.readJson(path.join(tempDir, 'package.json'))
    expect(pkg.dependencies).toHaveProperty('class-validator')
    expect(pkg.dependencies).toHaveProperty('class-transformer')

    // Verify main.ts uses ValidationPipe instead of StandardSchemaValidationPipe
    const mainContent = await fs.readFile(
      path.join(tempDir, 'src/main.ts'),
      'utf8',
    )
    expect(mainContent).toContain('ValidationPipe')
    expect(mainContent).not.toContain('StandardSchemaValidationPipe')

    // Verify posts DTOs use class-validator decorators
    const createDto = await fs.readFile(
      path.join(tempDir, 'src/posts/dto/create-post.dto.ts'),
      'utf8',
    )
    expect(createDto).toContain('class CreatePostDto')
    expect(createDto).toContain('@IsString()')
    expect(createDto).toContain('@MinLength(3')

    // Verify posts controller uses @Body() without schema
    const postsController = await fs.readFile(
      path.join(tempDir, 'src/posts/posts.controller.ts'),
      'utf8',
    )
    expect(postsController).toContain('@Body() body: CreatePostDto')
    expect(postsController).not.toContain('createPostSchema')

    // Verify app controller uses class-validator EchoDto
    const appController = await fs.readFile(
      path.join(tempDir, 'src/app.controller.ts'),
      'utf8',
    )
    expect(appController).toContain('class EchoDto')
    expect(appController).toContain('@IsString()')
    expect(appController).toContain('@Body() body: EchoDto')
  })

  it('scaffolds Monorepo with class-validator (contracts DTOs, enforces api: "none")', async () => {
    const cvMonorepoConfig: ProjectConfig = {
      projectName: 'test-monorepo-cv',
      targetDir: tempDir,
      arch: 'monorepo',
      frontend: 'next',
      validation: 'class-validator',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: [],
    }

    await executeGenerator(cvMonorepoConfig)

    // Verify apps/server has class-validator & class-transformer
    const serverPkg = await fs.readJson(
      path.join(tempDir, 'apps/server/package.json'),
    )
    expect(serverPkg.dependencies).toHaveProperty('class-validator')
    expect(serverPkg.dependencies).toHaveProperty('class-transformer')

    // Verify packages/contracts has class-validator
    const contractsPkg = await fs.readJson(
      path.join(tempDir, 'packages/contracts/package.json'),
    )
    expect(contractsPkg.dependencies).toHaveProperty('class-validator')

    // Verify main.ts uses ValidationPipe
    const mainContent = await fs.readFile(
      path.join(tempDir, 'apps/server/src/main.ts'),
      'utf8',
    )
    expect(mainContent).toContain('ValidationPipe')
    expect(mainContent).not.toContain('StandardSchemaValidationPipe')

    // Verify packages/contracts/src/posts.ts exports class CreatePostDto
    const contractsPosts = await fs.readFile(
      path.join(tempDir, 'packages/contracts/src/posts.ts'),
      'utf8',
    )
    expect(contractsPosts).toContain('class CreatePostDto')
    expect(contractsPosts).toContain('@IsString()')

    // Verify apps/server/src/posts/posts.controller.ts uses clean @Body()
    const postsController = await fs.readFile(
      path.join(tempDir, 'apps/server/src/posts/posts.controller.ts'),
      'utf8',
    )
    expect(postsController).toContain('@Body() body: CreatePostDto')

    // Verify api: "none" was enforced (packages/api removed)
    expect(await fs.pathExists(path.join(tempDir, 'packages/api'))).toBe(false)
  })
  it('scaffolds Monorepo with TanStack Router (Vite React SPA) and Nginx Docker', async () => {
    const monoRouterConfig: ProjectConfig = {
      projectName: 'test-mono-tanstack-router',
      targetDir: tempDir,
      arch: 'monorepo',
      frontend: 'tanstack-router',
      api: 'orpc',
      http: 'fastify',
      db: 'postgres',
      orm: 'drizzle',
      auth: 'better-auth',
      docs: 'scalar',
      pm: 'bun',
      git: false,
      install: false,
      addons: ['docker'],
    }

    await executeGenerator(monoRouterConfig)

    // Verify apps/web package.json
    const webPkg = await fs.readJson(
      path.join(tempDir, 'apps/web/package.json'),
    )
    expect(webPkg.name).toBe('@repo/web')
    expect(webPkg.dependencies).toHaveProperty('@tanstack/react-router')
    expect(webPkg.dependencies).toHaveProperty('@tanstack/react-query')
    expect(webPkg.dependencies).toHaveProperty('@repo/ui')
    expect(webPkg.dependencies).toHaveProperty('@repo/contracts')
    expect(webPkg.dependencies).toHaveProperty('@repo/api')
    expect(webPkg.devDependencies).toHaveProperty('@tanstack/router-plugin')
    expect(webPkg.devDependencies).toHaveProperty('@vitejs/plugin-react')

    // Verify routes and vite config
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/vite.config.ts')),
    ).toBe(true)
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/src/routes/__root.tsx')),
    ).toBe(true)
    expect(
      await fs.pathExists(path.join(tempDir, 'apps/web/src/routes/posts.tsx')),
    ).toBe(true)

    const postsContent = await fs.readFile(
      path.join(tempDir, 'apps/web/src/routes/posts.tsx'),
      'utf8',
    )
    expect(postsContent).toContain('orpc.posts.list.queryOptions()')

    // Verify Dockerfile uses Nginx runner for static SPA
    const dockerfile = await fs.readFile(
      path.join(tempDir, 'apps/web/Dockerfile'),
      'utf8',
    )
    expect(dockerfile).toContain('FROM nginx:alpine AS runner')
    expect(dockerfile).toContain(
      'COPY --from=builder /app/apps/web/dist /usr/share/nginx/html',
    )

    // Verify docker-compose.yml maps 3000:80
    const dockerCompose = await fs.readFile(
      path.join(tempDir, 'docker-compose.yml'),
      'utf8',
    )
    expect(dockerCompose).toContain("'3000:80'")
  })
})
