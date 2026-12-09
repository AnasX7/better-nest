// Executed in the generated, built project, using that project's Nest packages.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const projectRequire = createRequire(path.resolve('package.json'))
projectRequire('reflect-metadata')
const { MODULE_METADATA, METHOD_METADATA, PATH_METADATA } = projectRequire(
  '@nestjs/common/constants',
)
const { RequestMethod } = projectRequire('@nestjs/common')
const config = JSON.parse(
  await readFile(
    process.argv[2] ?? new URL('./better-nest.json', import.meta.url),
    'utf8',
  ),
)
if (config.recipeVersion >= 18) {
  const ts = projectRequire('typescript')
  const main = ts.createSourceFile(
    'src/main.ts',
    await readFile('src/main.ts', 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  )
  const bootstrap = main.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === 'bootstrap',
  )
  assert.ok(
    bootstrap?.body &&
      bootstrap.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword),
    'Define async function bootstrap() in src/main.ts',
  )
  if (
    config.recipeVersion >= 34 ||
    (config.recipeVersion >= 20 && config.http === 'node')
  ) {
    let foundFactory = false
    function checkFactoryCall(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.expression.getText(main) === 'NestFactory' &&
        node.expression.name.text === 'create'
      ) {
        foundFactory = true
        if (config.recipeVersion >= 34)
          assert.ok(
            node.arguments[1] && ts.isNewExpression(node.arguments[1]),
            'Pass the selected adapter constructor directly to NestFactory.create',
          )
        if (config.http === 'node')
          assert.ok(
            !node.typeArguments?.length,
            'Let NestFactory.create infer the application type in src/main.ts. Omit the type argument and its type import.',
          )
      }
      ts.forEachChild(node, checkFactoryCall)
    }
    checkFactoryCall(bootstrap.body)
    if (config.recipeVersion >= 34)
      assert.ok(
        foundFactory,
        'Create the app with NestFactory.create inside bootstrap',
      )
  }
  if (config.recipeVersion >= 33) {
    const directPrefix = bootstrap.body.statements.some(
      (statement) =>
        ts.isExpressionStatement(statement) &&
        ts.isCallExpression(statement.expression) &&
        ts.isPropertyAccessExpression(statement.expression.expression) &&
        statement.expression.expression.name.text === 'setGlobalPrefix' &&
        statement.expression.arguments[0]?.text === 'api',
    )
    assert.ok(
      directPrefix,
      'Set the /api prefix directly in bootstrap in src/main.ts',
    )
  }
  const last = main.statements.at(-1)
  const call =
    last &&
    ts.isExpressionStatement(last) &&
    ts.isAwaitExpression(last.expression)
      ? last.expression.expression
      : undefined
  assert.ok(
    call &&
      ts.isCallExpression(call) &&
      ts.isIdentifier(call.expression) &&
      call.expression.text === 'bootstrap',
    'End src/main.ts with await bootstrap()',
  )
}
const withAuth = config.auth === 'better-auth'
const postgres = config.db !== 'none'
const prisma = config.orm === 'prisma'
const rootPrisma = prisma && config.recipeVersion >= 17
const authSchema = prisma
  ? 'database/schema/auth.prisma'
  : 'database/schema/auth.schema.ts'
const source = (await readdir('src', { recursive: true })).map((file) =>
  file.split(path.sep).join('/'),
)
const nestConfig = config.recipeVersion >= 11
const directSchema = config.recipeVersion >= 12
const required = [
  'app.module.ts',
  'app.controller.ts',
  ...(nestConfig
    ? ['config/env.validation.ts', ...(postgres ? ['config/env.cli.ts'] : [])]
    : ['config/env.ts']),
  ...(postgres ? ['database/database.module.ts'] : []),
  ...(!postgres
    ? []
    : rootPrisma
      ? ['database/prisma.service.ts', 'database/generated/client.ts']
      : [
          'database/database.ts',
          prisma ? 'database/schema/schema.prisma' : 'database/schema/index.ts',
        ]),
  'health/health.module.ts',
  'health/health.controller.ts',
]
if (config.recipeVersion >= 25) {
  const posts = config.posts === 'yes'
  assert.equal(
    source.includes('posts'),
    posts,
    'Posts folder must match the selected add-ons',
  )
  assert.equal(
    source.includes('database/schema/posts.schema.ts'),
    posts && !prisma,
    'Drizzle Posts schema must match the selected add-ons',
  )
  if (posts)
    required.push(
      'posts/posts.module.ts',
      'posts/posts.controller.ts',
      'posts/posts.service.ts',
      'posts/dto/create-post.dto.ts',
      'posts/dto/update-post.dto.ts',
    )
}
if (config.recipeVersion >= 24) {
  assert.equal(
    source.includes('common/interceptors/transform.interceptor.ts'),
    config.responses === 'standard',
    'Generate TransformInterceptor only for standardized responses',
  )
}
if (!postgres)
  assert.ok(
    !source.includes('database') && !source.includes('config/env.cli.ts'),
    'Unexpected database files in src',
  )
if (config.recipeVersion === 11) required.push('config/env.config.ts')
if (withAuth)
  required.push(
    'auth/auth.module.ts',
    'auth/auth.ts',
    'auth/auth.cli.ts',
    ...(rootPrisma ? [] : [authSchema]),
  )
else
  assert.ok(
    !source.includes('auth') && !source.includes(authSchema),
    'Unexpected auth feature or schema in an auth-free project',
  )
if (rootPrisma) {
  await readFile('prisma7.config.ts', 'utf8')
  const files = (await readdir('prisma', { recursive: true })).map((file) =>
    file.split(path.sep).join('/'),
  )
  if (config.recipeVersion >= 25)
    assert.equal(
      files.includes('models/post.prisma'),
      config.posts === 'yes',
      'Prisma Post model must match the selected add-ons',
    )
  assert.ok(files.includes('schema.prisma'), 'Missing prisma/schema.prisma')
  assert.ok(
    files.includes('migrations/migration_lock.toml'),
    'Missing Prisma migration history',
  )
  assert.equal(
    files.includes('models/auth.prisma'),
    withAuth,
    'Prisma auth models must match the auth choice',
  )
  for (const file of files.filter(
    (file) => file.endsWith('.prisma') && file !== 'schema.prisma',
  ))
    assert.ok(
      file.startsWith('models/'),
      'Move prisma/' + file + ' into prisma/models/',
    )
  for (const old of [
    'database/database.ts',
    'database/migrations',
    'database/schema',
  ])
    assert.ok(
      !source.includes(old),
      'Unexpected legacy Prisma layout: src/' + old,
    )
}
if (withAuth && config.recipeVersion >= 7) required.push('auth/auth.service.ts')
if (config.recipeVersion >= 16) {
  for (const file of source) {
    if (file.endsWith('.prisma'))
      assert.ok(
        prisma && !rootPrisma && file.startsWith('database/schema/'),
        'Unexpected Prisma schema: src/' + file,
      )
    if (prisma && file.startsWith('database/schema/') && file.endsWith('.ts'))
      assert.fail('Unexpected TypeScript schema in Prisma setup: src/' + file)
  }
}
for (const file of required)
  assert.ok(source.includes(file), 'Missing src/' + file)
for (const file of source.filter(
  (file) => file.endsWith('.schema.ts') && !file.startsWith('database/schema/'),
)) {
  const code = await readFile(path.join('src', file), 'utf8')
  assert.doesNotMatch(
    code,
    /['"]drizzle-orm(?:\/[^'"]*)?['"]/,
    'Move the Drizzle schema src/' + file + ' into src/database/schema/',
  )
}
const outputs = await readdir('dist', { recursive: true })
const entry = outputs.find((file) => path.basename(file) === 'app.module.js')
assert.ok(entry, 'Could not find the compiled Nest AppModule')
const compiled = (file) =>
  import(pathToFileURL(path.resolve('dist', path.dirname(entry), file)).href)
function checkEnv(env) {
  assert.ok(
    env && Number.isInteger(env.PORT),
    'Export the validated env with a numeric PORT',
  )
  assert.ok(
    postgres
      ? env.DATABASE_URL === process.env.DATABASE_URL
      : !Object.hasOwn(env, 'DATABASE_URL'),
    'DATABASE_URL in the validated environment must match the database choice',
  )
  for (const key of ['BETTER_AUTH_URL', 'BETTER_AUTH_SECRET'])
    assert.ok(
      withAuth
        ? env[key] && env[key] === process.env[key]
        : env[key] === undefined,
      'The validated env must match the authentication choice for ' + key,
    )
}

const { AppModule } = await compiled('app.module.js')
if (nestConfig) {
  const { envSchema, validateEnv } = await compiled('config/env.validation.js')
  const parse = directSchema ? (raw) => envSchema.parse(raw) : validateEnv
  const { Test } = projectRequire('@nestjs/testing')
  const fullstack = config.arch === 'monorepo'
  const raw = { ...process.env, API_PORT: '4312', PORT: '4311' }
  assert.equal(parse(raw).PORT, fullstack ? 4312 : 4311)
  delete raw.API_PORT
  delete raw.PORT
  assert.equal(parse(raw).PORT, fullstack || config.paired ? 3001 : 3000)
  if (config.recipeVersion >= 22) {
    for (const [key, fallback] of [
      ['RATE_LIMIT_MAX', 100],
      ['RATE_LIMIT_TTL_MS', 60000],
    ]) {
      assert.equal(parse({ ...raw, [key]: undefined })[key], fallback)
      assert.throws(() => parse({ ...raw, [key]: '0' }))
    }
    if (config.docs !== 'none') {
      const production = { ...raw, NODE_ENV: 'production' }
      for (const value of [undefined, 'false', 'true'])
        assert.equal(
          parse({ ...production, ENABLE_DOCS: value }).ENABLE_DOCS,
          value === 'true',
          'Invalid ENABLE_DOCS parsing',
        )
      assert.throws(() => parse({ ...production, ENABLE_DOCS: 'invalid' }))
    } else
      assert.ok(
        !Object.hasOwn(parse({ ...raw, ENABLE_DOCS: 'true' }), 'ENABLE_DOCS'),
      )
  }
  const fixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile()
  try {
    if (rootPrisma) {
      const { PrismaService } = await compiled('database/prisma.service.js')
      const { DatabaseModule } = await compiled('database/database.module.js')
      assert.ok(
        (
          Reflect.getMetadata(MODULE_METADATA.EXPORTS, DatabaseModule) ?? []
        ).includes(PrismaService),
        'DatabaseModule must export PrismaService',
      )
      assert.equal(
        typeof fixture.get(PrismaService).$queryRaw,
        'function',
        'PrismaService must expose the Prisma client',
      )
    }
    if (config.recipeVersion >= 29 && withAuth) {
      const domain = 'example.test'
      const deployment = {
        ...raw,
        BETTER_AUTH_URL: 'https://app.example.test',
        BETTER_AUTH_COOKIE_DOMAIN: domain,
        BETTER_AUTH_TRUSTED_ORIGINS: 'https://admin.example.test',
      }
      const deployed = parse(deployment)
      if (config.crossSubdomainCookies === 'yes') {
        assert.equal(deployed.BETTER_AUTH_COOKIE_DOMAIN, domain)
        assert.equal(
          deployed.BETTER_AUTH_TRUSTED_ORIGINS,
          deployment.BETTER_AUTH_TRUSTED_ORIGINS,
        )
        assert.throws(() =>
          parse({ ...deployment, BETTER_AUTH_URL: 'https://notexample.test' }),
        )
        for (const invalid of [
          'https://*.example.test',
          'https://admin.example.test/path',
        ])
          assert.throws(() =>
            parse({ ...deployment, BETTER_AUTH_TRUSTED_ORIGINS: invalid }),
          )
        const { createAuth } = await compiled('auth/auth.js')
        const db = prisma
          ? fixture.get(
              (await compiled('database/prisma.service.js')).PrismaService,
            )
          : config.recipeVersion >= 33
            ? fixture.get(projectRequire('@nestjs/drizzle').getDrizzleToken())
            : fixture.get((await compiled('database/database.js')).Database).db
        const local = parse({
          ...deployment,
          BETTER_AUTH_URL: 'http://localhost:3000',
          BETTER_AUTH_COOKIE_DOMAIN: undefined,
          BETTER_AUTH_TRUSTED_ORIGINS: undefined,
        })
        for (const env of [local, deployed]) {
          const context = await createAuth(db, env).$context
          assert.equal(
            context.authCookies.sessionToken.attributes.domain,
            env.BETTER_AUTH_COOKIE_DOMAIN,
            'Session cookie scope must follow the validated deployment domain',
          )
        }
      } else {
        assert.ok(!Object.hasOwn(deployed, 'BETTER_AUTH_COOKIE_DOMAIN'))
        assert.ok(!Object.hasOwn(deployed, 'BETTER_AUTH_TRUSTED_ORIGINS'))
      }
    }
    if (config.recipeVersion >= 14) {
      const { ApplicationConfig } = projectRequire('@nestjs/core')
      const { ValidationPipe, StandardSchemaValidationPipe } =
        projectRequire('@nestjs/common')
      const [selected, other] =
        config.validation === 'zod'
          ? [StandardSchemaValidationPipe, ValidationPipe]
          : [ValidationPipe, StandardSchemaValidationPipe]
      const application = fixture.get(ApplicationConfig)
      if (config.recipeVersion >= 22) {
        const { ThrottlerGuard } = projectRequire('@nestjs/throttler')
        assert.ok(
          application
            .getGlobalGuards()
            .some((guard) => guard instanceof ThrottlerGuard),
          'Register ThrottlerGuard globally via APP_GUARD',
        )
      }
      const pipes = application.getGlobalPipes()
      assert.ok(
        pipes.some((pipe) => pipe instanceof selected),
        'Missing global ' + selected.name,
      )
      assert.ok(
        !pipes.some((pipe) => pipe instanceof other),
        'Unexpected global ' + other.name,
      )
    }
    if (directSchema) {
      const { ConfigService } = projectRequire('@nestjs/config')
      const configService = fixture.get(ConfigService)
      const expected = parse(process.env)
      const cli = postgres
        ? (await compiled('config/env.cli.js')).readCliEnv()
        : undefined
      const namespaced = config.recipeVersion >= 13
      const env = namespaced ? configService.getOrThrow('env') : undefined
      if (namespaced) {
        assert.deepEqual(
          Object.keys(env).sort(),
          Object.keys(expected).sort(),
          'Nest env must contain exactly the schema output keys',
        )
      }
      checkEnv(expected)
      for (const key of Object.keys(expected)) {
        assert.ok(
          (namespaced ? env[key] : configService.getOrThrow(key)) ===
            expected[key],
          'Nest configuration differs for ' + key,
        )
        if (postgres)
          assert.ok(
            cli[key] === expected[key],
            'CLI configuration differs for ' + key,
          )
      }
      assert.throws(() => parse({ ...raw, PORT: '65536' }))
      if (postgres)
        assert.throws(() =>
          parse({ ...raw, DATABASE_URL: 'https://example.test' }),
        )
      else
        assert.ok(
          !Object.hasOwn(
            parse({ ...raw, DATABASE_URL: 'unused' }),
            'DATABASE_URL',
          ),
        )
      if (withAuth)
        assert.throws(() => parse({ ...raw, BETTER_AUTH_SECRET: '' }))
    } else {
      const { envConfig } = await compiled('config/env.config.js')
      const env = fixture.get(envConfig.KEY)
      checkEnv(env)
      assert.equal(env.PORT, parse(process.env).PORT)
    }
  } finally {
    await fixture.close()
  }
} else if (config.recipeVersion >= 8) {
  checkEnv((await compiled('config/env.js')).env)
}
const { AppController } = await compiled('app.controller.js')
const { HealthModule } = await compiled('health/health.module.js')
const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) ?? []
const modules = imports.map(
  (item) => item.forwardRef?.() ?? item.module ?? item,
)
assert.ok(modules.includes(HealthModule), 'AppModule must import HealthModule')
const controllers =
  Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AppModule) ?? []
assert.ok(
  controllers.includes(AppController),
  'AppModule must register AppController',
)
const handlers = Object.values(
  Object.getOwnPropertyDescriptors(AppController.prototype),
)
const hasMe = handlers.some(
  ({ value }) =>
    typeof value === 'function' &&
    Reflect.getMetadata(METHOD_METADATA, value) === RequestMethod.GET &&
    [Reflect.getMetadata(PATH_METADATA, value)]
      .flat()
      .some(
        (route) =>
          typeof route === 'string' && route.replace(/^\/|\/$/g, '') === 'me',
      ),
)
assert.equal(
  hasMe,
  withAuth,
  'The me handler on AppController must match the authentication choice',
)

if (withAuth) {
  const { AuthModule } = await compiled('auth/auth.module.js')
  assert.ok(
    modules.includes(AuthModule),
    'AppModule must import the local AuthModule',
  )
  if (config.recipeVersion >= 7) {
    const { AuthService } = await compiled('auth/auth.service.js')
    const { Test } = projectRequire('@nestjs/testing')
    const { AuthService: BetterAuthService } = await import(
      pathToFileURL(projectRequire.resolve('@thallesp/nestjs-better-auth')).href
    )
    // Resolve the service across a Nest module boundary, as a consumer would.
    const consumer = Symbol('auth-consumer')
    const fixture = await Test.createTestingModule({
      imports: nestConfig ? [AppModule, AuthModule] : [AuthModule],
      providers: [
        {
          provide: consumer,
          inject: [AuthService],
          useFactory: (auth) => auth,
        },
      ],
    }).compile()
    try {
      const local = fixture.get(consumer)
      const configured = fixture.get(BetterAuthService).instance
      if (config.recipeVersion >= 34) {
        const documented = [
          'baseURL',
          'basePath',
          'trustedOrigins',
          'secret',
          'database',
          'emailAndPassword',
          'plugins',
          'advanced',
        ]
        assert.deepEqual(
          Object.keys(configured.options).filter((key) =>
            documented.includes(key),
          ),
          documented.filter((key) => Object.hasOwn(configured.options, key)),
          'Order the selected Better Auth options as in its options reference',
        )
      }
      assert.equal(typeof configured.api.getSession, 'function')
      assert.equal(
        local.instance,
        configured,
        'AuthService must reuse the configured Better Auth instance',
      )
      assert.equal(
        local.api,
        configured.api,
        'AuthService must expose the configured Better Auth API',
      )
    } finally {
      await fixture.close()
    }
  }
}
if (withAuth && !prisma) {
  const generated = await compiled('database/schema/auth.schema.js')
  const schema = await compiled('database/schema/index.js')
  const exports = Object.entries(generated)
  assert.ok(exports.length, 'The generated auth schema has no exports')
  for (const [name, value] of exports)
    assert.equal(schema[name], value, 'Missing auth schema export: ' + name)
}
