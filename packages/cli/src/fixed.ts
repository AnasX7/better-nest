import { execFileSync } from 'node:child_process'
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Handlebars from 'handlebars'
import { configureFormatting, formattingIgnores } from './formatting'
import { configurePreCommit } from './pre-commit'
import { configureFullstack } from './fullstack-scaffold'
import {
  installProjectSkills,
  writeProjectMcp,
  type Client,
  type Servers,
} from './agent-tools'
import { lockfileFor, frozenInstall } from '../agent/package-manager.mjs'
import { quickstart } from './quickstart'

interface FixedStack {
  projectName: string
  fullstack: boolean
  frontend: string
  http: string
  orm: string
  posts: boolean
  responses: string
  bearer: boolean
  admin: boolean
  jwt: boolean
  crossSubdomainCookies: boolean
  hooks: boolean
  docker: boolean
  auth: string
  agent: Client
  servers: Servers
  pm: string
  formatter: string
  validation: string
  docs: string
  git: boolean
  install: boolean
}

const templates = path.resolve(__dirname, '../fixed')

async function render(
  source: string,
  dest: string,
  context: Record<string, string | boolean>,
) {
  await mkdir(dest, { recursive: true })
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const input = path.join(source, entry.name)
    const output = path.join(
      dest,
      entry.name
        .replace(/\.hbs$/, '')
        .replace(/^env\.example$/, '.env.example')
        .replace(/^dockerignore$/, '.dockerignore'),
    )
    if (entry.isDirectory()) await render(input, output, context)
    else if (entry.name.endsWith('.hbs')) {
      const template = Handlebars.compile(await readFile(input, 'utf8'), {
        noEscape: true,
        strict: true,
      })
      await writeFile(output, template(context))
    } else await copyFile(input, output)
  }
}

export async function scaffoldFixed(target: string, stack: FixedStack) {
  const { pm, formatter, http, fullstack, projectName } = stack
  const sessions = stack.auth === 'better-auth'
  const postgres = stack.orm !== 'none'
  const prisma = stack.orm === 'prisma'
  const start = stack.frontend === 'tanstack-start'
  const openapi = stack.docs !== 'none'
  const zod = stack.validation === 'zod'
  const context = {
    posts: stack.posts,
    admin: stack.admin,
    jwt: stack.jwt,
    bearer: stack.bearer,
    crossSubdomainCookies: stack.crossSubdomainCookies,
    hooks: stack.hooks,
    docker: stack.docker,
    dockerDb: stack.docker && postgres,
    randomEnv: sessions || (stack.docker && postgres),
    standard: stack.responses === 'standard',
    fastify: http === 'fastify',
    plugins: stack.admin || stack.bearer || stack.jwt,
    clientPlugins: stack.admin || stack.jwt,
    sessions,
    postgres,
    prisma,
    fullstack,
    zod,
    http,
    openapi,
    express: http === 'express',
    adapter: { express: 'Express', fastify: 'Fastify', node: 'Node' }[http]!,
    provider: prisma ? 'PrismaService' : 'Database',
    providerFile: prisma ? 'prisma.service' : 'database',
    port: fullstack ? '3001' : '3000',
  }
  const versions: Record<string, string> = JSON.parse(
    await readFile(path.join(templates, 'versions.json'), 'utf8'),
  )
  const deps = (...names: string[]) =>
    Object.fromEntries(
      names.map((name) => {
        if (!versions[name])
          throw new Error('Missing fixed version for ' + name)
        return [name, versions[name]]
      }),
    )
  const stage = await mkdtemp(target + '.setup-')
  const api = fullstack ? path.join(stage, 'apps/api') : stage
  const web = path.join(stage, 'apps/web')
  const json = (dir: string, name: string, data: unknown) =>
    writeFile(path.join(dir, name), JSON.stringify(data, null, 2) + '\n')
  const run = (command: string, args: string[], cwd = stage) =>
    execFileSync(command, args, {
      cwd,
      stdio: 'inherit',
      shell: process.platform === 'win32' && command !== process.execPath,
    })
  const authVariant = sessions ? 'auth' : 'plain'
  try {
    const pmVersion = execFileSync(pm, ['--version'], {
      encoding: 'utf8',
      shell: process.platform === 'win32',
    }).trim()
    const manager = pm + '@' + pmVersion
    for (const layer of [
      'api',
      ...(postgres
        ? ['postgres', stack.orm, stack.orm + '-' + authVariant]
        : ['no-database']),
      ...(stack.responses === 'standard' ? ['responses'] : []),
      ...(stack.posts
        ? ['posts', 'posts-' + stack.orm, 'posts-' + stack.validation]
        : []),
      ...(sessions ? ['auth'] : []),
      ...(openapi ? [stack.docs] : []),
    ])
      await render(path.join(templates, layer), api, context)
    const gen = 'prisma generate --config prisma7.config.ts'
    const prismaFormat = 'prisma format --config prisma7.config.ts'
    const generateFirst = prisma ? gen + ' && ' : ''
    const pkg = {
      name: projectName,
      private: true,
      type: 'module',
      version: '0.1.0',
      ...(fullstack ? {} : { packageManager: manager, betterNest: 'fixed' }),
      scripts: {
        build: generateFirst + 'nest build',
        'start:dev': generateFirst + 'nest start --watch',
        'start:prod': 'node dist/main.js',
        lint: 'oxlint src test',
        test: 'vitest run',
        'test:e2e': 'vitest run --config vitest.config.e2e.ts',
        'env:init': 'node scripts/init-env.mjs',
        ...(postgres
          ? {
              'db:generate': prisma ? gen : 'drizzle-kit generate',
              'db:migrate': prisma
                ? 'prisma migrate deploy --config prisma7.config.ts'
                : 'drizzle-kit migrate',
            }
          : {}),
        ...(prisma
          ? {
              'db:format': prismaFormat,
              'db:check':
                'prisma migrate diff --config prisma7.config.ts --from-config-datasource --to-schema prisma --exit-code',
            }
          : {}),
        ...(sessions
          ? {
              'auth:generate': prisma
                ? [
                    gen,
                    'node scripts/generate-auth.mjs',
                    prismaFormat,
                    gen,
                  ].join(' && ')
                : 'auth generate --config src/auth/auth.cli.ts --output src/database/schema/auth.schema.ts --yes',
            }
          : {}),
      },
      dependencies: deps(
        '@nestjs/common',
        '@nestjs/core',
        '@nestjs/config',
        '@nestjs/platform-' + http,
        'nestjs-pino',
        'pino',
        'pino-http',
        '@nestjs/throttler',
        http === 'fastify' ? '@fastify/helmet' : 'helmet',
        'reflect-metadata',
        'rxjs',
        'zod',
        ...(postgres
          ? [
              'pg',
              ...(prisma
                ? ['@prisma/client', '@prisma/adapter-pg']
                : ['drizzle-orm']),
            ]
          : []),
        ...(sessions
          ? [
              'better-auth',
              '@thallesp/nestjs-better-auth',
              ...(http === 'node' ? ['express'] : []),
            ]
          : []),
        ...(!zod ? ['class-transformer', 'class-validator'] : []),
        ...(openapi ? ['@nestjs/swagger'] : []),
        ...(stack.docs === 'scalar' ? ['@scalar/nestjs-api-reference'] : []),
        ...(http === 'fastify' && stack.docs === 'swagger'
          ? ['@fastify/static']
          : []),
      ),
      devDependencies: deps(
        '@nestjs/cli',
        '@nestjs/schematics',
        '@nestjs/testing',
        '@types/node',
        'typescript',
        'vitest',
        'vite',
        'oxlint',
        formatter,
        ...(postgres ? ['@types/pg', prisma ? 'prisma' : 'drizzle-kit'] : []),
        ...(sessions ? ['auth'] : []),
      ),
    }
    await json(api, 'package.json', pkg)
    if (fullstack) {
      for (const layer of [
        stack.frontend,
        stack.frontend + '-' + authVariant,
        ...(sessions ? ['web-auth'] : []),
        ...(start && stack.posts ? ['tanstack-start-posts'] : []),
        ...(start && openapi ? ['tanstack-start-docs'] : []),
      ])
        await render(path.join(templates, layer), web, context)
      await json(web, 'package.json', {
        name: '@app/web',
        type: 'module',
        private: true,
        scripts: {
          dev: start ? 'vite dev --port 3000' : 'next dev',
          build: start ? 'vite build && tsc --noEmit' : 'next build',
          lint: 'oxlint src',
        },
        dependencies: deps(
          'react',
          'react-dom',
          ...(start
            ? ['@tanstack/react-start', '@tanstack/react-router', 'nitro']
            : ['next']),
          ...(sessions ? ['better-auth'] : []),
        ),
        devDependencies: deps(
          '@types/react',
          '@types/react-dom',
          '@types/node',
          'typescript',
          'oxlint',
          formatter,
          ...(start ? ['vite', '@vitejs/plugin-react'] : []),
        ),
      })
      await configureFullstack(
        stage,
        projectName,
        pkg,
        versions.turbo,
        pmVersion,
        sessions,
        start,
        pm,
        {
          mode: 'fixed',
          prismaBuild: prisma,
          postgres,
          apiEnv: [
            'NODE_ENV',
            'RATE_LIMIT_MAX',
            'RATE_LIMIT_TTL_MS',
            ...(openapi ? ['ENABLE_DOCS'] : []),
            ...(stack.crossSubdomainCookies
              ? ['BETTER_AUTH_COOKIE_DOMAIN', 'BETTER_AUTH_TRUSTED_ORIGINS']
              : []),
          ],
        },
      )
    }
    if (stack.docker) {
      const docker = {
        ...context,
        pm,
        manager,
        pnpm: pm === 'pnpm',
        lockfile: lockfileFor(pm),
        cacheDir: {
          npm: '/root/.npm',
          pnpm: '/pnpm/store',
          bun: '/root/.bun/install/cache',
        }[pm]!,
      }
      await render(path.join(templates, 'compose'), stage, docker)
      for (const dir of fullstack ? [api, web] : [api]) {
        const app = dir === web ? 'web' : 'api'
        const scope = {
          npm: ' --workspace @app/' + app,
          pnpm: ' --filter @app/' + app + '...',
          bun: ' --filter @app/' + app,
        }[pm]
        const selection = fullstack ? scope : ''
        await render(path.join(templates, 'docker-image'), dir, {
          ...docker,
          install: frozenInstall(pm) + selection,
          prodInstall:
            frozenInstall(pm) +
            (pm === 'npm' ? ' --omit=dev' : ' --production') +
            selection,
          webImage: dir === web,
          apiImage: dir === api,
          migrate: postgres && dir === api,
          prismaBuild: prisma && dir === api,
          nitro: start && dir === web,
          workdir: fullstack ? '/app/apps/' + app : '/app',
        })
      }
    }
    const ignores = formattingIgnores(stack.orm, sessions, start)
    for (const dir of fullstack ? [stage, api, web] : [api]) {
      if (formatter === 'prettier') await json(dir, '.prettierrc', {})
      await configureFormatting(
        dir,
        formatter,
        versions[formatter],
        ignores,
        dir !== stage || !fullstack || stack.hooks,
      )
    }
    if (pm === 'pnpm')
      await writeFile(
        path.join(stage, 'pnpm-workspace.yaml'),
        (fullstack ? "packages:\n  - 'apps/*'\n" : '') +
          "allowBuilds:\n  esbuild: true\n  '@scarf/scarf': false\n" +
          (prisma ? "  '@prisma/engines': true\n  prisma: true\n" : '') +
          (fullstack && !start ? '  sharp: true\n' : ''),
      )
    await writeFile(
      path.join(stage, '.gitignore'),
      'node_modules/\ndist/\ncoverage/\n.env\n.env.*\n!.env.example\n*.tsbuildinfo\n' +
        (prisma
          ? (fullstack ? 'apps/api/' : '') + 'src/database/generated/\n'
          : '') +
        (fullstack
          ? '.turbo/\n' +
            (start ? '.output/\n.nitro/\n.tanstack/\n' : '.next/\n')
          : ''),
    )
    await writeFile(
      path.join(stage, 'README.md'),
      quickstart(
        projectName,
        fullstack,
        sessions,
        start,
        pm,
        postgres,
        stack.docs,
        { ...stack, prefix: '/api' },
      ),
    )
    const servers = { ...stack.servers }
    if (prisma) {
      const args =
        pm === 'npm'
          ? [
              'exec',
              '--offline',
              ...(fullstack ? ['--workspace', '@app/api'] : []),
              '--',
              'prisma',
              'mcp',
            ]
          : pm === 'pnpm'
            ? [
                ...(fullstack ? ['--dir', 'apps/api'] : []),
                'exec',
                'prisma',
                'mcp',
              ]
            : [
                'run',
                ...(fullstack ? ['--cwd', 'apps/api'] : []),
                'prisma',
                'mcp',
              ]
      servers.prisma = { command: pm, args }
    }
    await writeProjectMcp(stage, stack.agent, servers)
    if (stack.git) run('git', ['init', '--quiet'])
    if (stack.hooks)
      await configurePreCommit(
        stage,
        fullstack ? [api, web] : [api],
        pm,
        formatter,
        { husky: versions.husky, 'lint-staged': versions['lint-staged'] },
      )
    run(pm, [
      'install',
      ...(stack.install
        ? []
        : [
            pm === 'npm' ? '--package-lock-only' : '--lockfile-only',
            '--ignore-scripts',
          ]),
    ])
    run(process.execPath, ['scripts/init-env.mjs'], api)
    if (stack.install) {
      await installProjectSkills(stack.agent, sessions, stack.orm, (args) =>
        run('npm', args),
      )
      if (fullstack && start) {
        try {
          run(
            'npm',
            ['exec', '--yes', '--', '@tanstack/intent', 'install', '--map'],
            web,
          )
        } catch {
          console.warn(
            'TanStack skill setup was unavailable. Run npx @tanstack/intent install --map in apps/web to retry.',
          )
        }
      }
      if (prisma) {
        run(pm, ['run', 'db:format'], api)
        run(pm, ['run', 'db:generate'], api)
      }
      run(pm, ['run', 'format'])
    } else {
      // Keep node_modules absent while formatting the completed lockfile-only scaffold.
      const execute =
        pm === 'npm' ? ['exec', '--yes', '--'] : [pm === 'pnpm' ? 'dlx' : 'x']
      if (prisma) {
        // The API's Prisma config imports project dependencies that have not been installed.
        const cwd = await mkdtemp(path.join(tmpdir(), 'better-nest-prisma-'))
        try {
          run(
            pm,
            [
              ...execute,
              'prisma@' + versions.prisma,
              'format',
              '--schema',
              path.join(api, 'prisma'),
            ],
            cwd,
          )
        } finally {
          await rm(cwd, { recursive: true, force: true })
        }
      }
      run(pm, [
        ...execute,
        formatter + '@' + versions[formatter],
        '--write',
        '.',
      ])
    }
    await rename(stage, target)
    console.log(
      'Created ' +
        projectName +
        ' from fixed templates. See ' +
        path.join(target, 'README.md') +
        ' to run it.',
    )
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}
