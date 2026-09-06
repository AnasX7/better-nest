import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'

const sqlitePostsSchema = `import { relations } from 'drizzle-orm'
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { user } from './auth.schema'

export const posts = sqliteTable('posts', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  title: text('title').notNull(),
  content: text('content'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
})

export const postsRelations = relations(posts, ({ one }) => ({
  author: one(user, {
    fields: [posts.userId],
    references: [user.id],
  }),
}))

export type Post = typeof posts.$inferSelect
export type NewPost = typeof posts.$inferInsert
`

const sqliteAuthSchema = `import { relations } from 'drizzle-orm'
import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core'

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).default(false).notNull(),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  role: text('role'),
  banned: integer('banned', { mode: 'boolean' }).default(false),
  banReason: text('ban_reason'),
  banExpires: integer('ban_expires', { mode: 'timestamp' }),
})

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    impersonatedBy: text('impersonated_by'),
  },
  (table) => [index('session_userId_idx').on(table.userId)],
)

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index('account_userId_idx').on(table.userId)],
)

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
)

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}))

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}))

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}))

export type User = typeof user.$inferSelect
export type NewUser = typeof user.$inferInsert
export type Session = typeof session.$inferSelect
export type NewSession = typeof session.$inferInsert
export type Account = typeof account.$inferSelect
export type NewAccount = typeof account.$inferInsert
export type Verification = typeof verification.$inferSelect
export type NewVerification = typeof verification.$inferInsert
`

export const databaseRecipe: Recipe = {
  id: 'database',
  name: 'Database / ORM Recipe',
  async apply(config: ProjectConfig) {
    if (config.db === 'none') {
      if (config.arch === 'standalone') {
        await applyStandaloneNoDb(config.targetDir, config.auth)
      } else {
        await applyMonorepoNoDb(config.targetDir, config.auth)
      }
    } else if (config.db === 'sqlite') {
      if (config.arch === 'standalone') {
        await applyStandaloneSqlite(config.targetDir)
      } else {
        await applyMonorepoSqlite(config.targetDir)
      }
    }
  },
}

async function applyStandaloneSqlite(targetDir: string) {
  // 1. Update package.json: replace postgres with better-sqlite3
  const pkgPath = path.join(targetDir, 'package.json')
  if (await fs.pathExists(pkgPath)) {
    const pkg = await fs.readJson(pkgPath)
    delete pkg.dependencies['postgres']
    delete pkg.devDependencies['@types/pg']
    pkg.dependencies['better-sqlite3'] = '^11.8.1'
    pkg.devDependencies['@types/better-sqlite3'] = '^7.6.12'
    await fs.writeJson(pkgPath, pkg, { spaces: 2 })
  }

  // 2. Update drizzle.config.ts: dialect sqlite
  const drizzleConfigPath = path.join(targetDir, 'drizzle.config.ts')
  if (await fs.pathExists(drizzleConfigPath)) {
    const sqliteDrizzleConfig = `import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './src/database/schema',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: process.env.DATABASE_URL || './sqlite.db',
  },
})
`
    await fs.writeFile(drizzleConfigPath, sqliteDrizzleConfig, 'utf8')
  }

  // 3. Update database.service.ts: better-sqlite3 driver
  const dbServicePath = path.join(targetDir, 'src/database/database.service.ts')
  if (await fs.pathExists(dbServicePath)) {
    const sqliteDbService = `import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import Database from 'better-sqlite3'
import { ConfigService } from '@/config/config.service'
import * as schema from './schema'

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  public readonly client: Database.Database
  public readonly db: ReturnType<typeof drizzle<typeof schema>>

  constructor(private readonly config: ConfigService) {
    const url = this.config.get('DATABASE_URL') || './sqlite.db'
    this.client = new Database(url)
    this.db = drizzle(this.client, { schema })
  }

  async onModuleDestroy() {
    this.client.close()
  }
}
`
    await fs.writeFile(dbServicePath, sqliteDbService, 'utf8')
  }

  // 4. Update posts.schema.ts & auth.schema.ts
  const postsSchemaPath = path.join(
    targetDir,
    'src/database/schema/posts.schema.ts',
  )
  if (await fs.pathExists(postsSchemaPath)) {
    await fs.writeFile(postsSchemaPath, sqlitePostsSchema, 'utf8')
  }

  const authSchemaPath = path.join(
    targetDir,
    'src/database/schema/auth.schema.ts',
  )
  if (await fs.pathExists(authSchemaPath)) {
    await fs.writeFile(authSchemaPath, sqliteAuthSchema, 'utf8')
  }

  // 5. Update auth.ts
  const authPath = path.join(targetDir, 'src/auth/auth.ts')
  if (await fs.pathExists(authPath)) {
    let content = await fs.readFile(authPath, 'utf8')
    content = content.replace(
      /import \{ drizzle \} from 'drizzle-orm\/postgres-js'\nimport postgres from 'postgres'/,
      "import { drizzle } from 'drizzle-orm/better-sqlite3'\nimport Database from 'better-sqlite3'",
    )
    content = content.replace(
      /const client = postgres\([^)]*\)\nconst db = drizzle\(client, \{ schema \}\)/,
      "const client = new Database('./sqlite.db')\nconst db = drizzle(client, { schema })",
    )
    content = content.replace(/provider:\s*'pg'/, "provider: 'sqlite'")
    await fs.writeFile(authPath, content, 'utf8')
  }

  // 6. Update health.controller.ts for sqlite (replace .execute with .run)
  const healthPath = path.join(targetDir, 'src/health/health.controller.ts')
  if (await fs.pathExists(healthPath)) {
    let content = await fs.readFile(healthPath, 'utf8')
    content = content.replace(
      /\.execute\(sql`SELECT 1`\)/,
      '.run(sql`SELECT 1`)',
    )
    await fs.writeFile(healthPath, content, 'utf8')
  }

  // 7. Update seed.ts
  const seedPath = path.join(targetDir, 'src/database/seed.ts')
  if (await fs.pathExists(seedPath)) {
    const sqliteSeed = `import { drizzle } from 'drizzle-orm/better-sqlite3'
import Database from 'better-sqlite3'
import * as schema from './schema'

const client = new Database(process.env.DATABASE_URL || './sqlite.db')
const db = drizzle(client, { schema })

async function seed() {
  console.log('🌱 Starting database seeding...')
  try {
    console.log('✅ Seeding completed!')
  } catch (error) {
    console.error('❌ Seeding failed:', error)
    process.exit(1)
  } finally {
    client.close()
  }
}

await seed()
`
    await fs.writeFile(seedPath, sqliteSeed, 'utf8')
  }

  // 8. Update env.ts
  const envPath = path.join(targetDir, 'src/config/env.ts')
  if (await fs.pathExists(envPath)) {
    let content = await fs.readFile(envPath, 'utf8')
    content = content.replace(
      /\.default\('postgresql:\/\/[^']+'\)/,
      ".default('./sqlite.db')",
    )
    await fs.writeFile(envPath, content, 'utf8')
  }

  // 9. Update .env files
  const envFiles = [
    path.join(targetDir, '.env'),
    path.join(targetDir, '.env.example'),
  ]
  for (const envFile of envFiles) {
    if (await fs.pathExists(envFile)) {
      let content = await fs.readFile(envFile, 'utf8')
      content = content.replace(
        /DATABASE_URL=[^\n]+/,
        'DATABASE_URL=./sqlite.db',
      )
      await fs.writeFile(envFile, content, 'utf8')
    }
  }
}

async function applyMonorepoSqlite(targetDir: string) {
  const dbPkgDir = path.join(targetDir, 'packages/db')
  const authPkgDir = path.join(targetDir, 'packages/auth')
  const serverDir = path.join(targetDir, 'apps/server')
  const envPkgDir = path.join(targetDir, 'packages/env')

  // 1. Update packages/db/package.json
  const dbPkgPath = path.join(dbPkgDir, 'package.json')
  if (await fs.pathExists(dbPkgPath)) {
    const pkg = await fs.readJson(dbPkgPath)
    delete pkg.dependencies['postgres']
    delete pkg.devDependencies['@types/pg']
    pkg.dependencies['better-sqlite3'] = '^11.8.1'
    pkg.devDependencies['@types/better-sqlite3'] = '^7.6.12'
    await fs.writeJson(dbPkgPath, pkg, { spaces: 2 })
  }

  // 2. Update packages/db/drizzle.config.ts
  const drizzleConfigPath = path.join(dbPkgDir, 'drizzle.config.ts')
  if (await fs.pathExists(drizzleConfigPath)) {
    const sqliteDrizzleConfig = `import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: process.env.DATABASE_URL || './sqlite.db',
  },
})
`
    await fs.writeFile(drizzleConfigPath, sqliteDrizzleConfig, 'utf8')
  }

  // 3. Update packages/db/src/index.ts
  const dbIndexPath = path.join(dbPkgDir, 'src/index.ts')
  if (await fs.pathExists(dbIndexPath)) {
    const sqliteDbIndex = `import { drizzle } from 'drizzle-orm/better-sqlite3'
import Database from 'better-sqlite3'
import { env } from '@repo/env/server'
import * as schema from './schema'

export * from './schema'

export function createDbClient(url = env.DATABASE_URL || './sqlite.db') {
  const client = new Database(url)
  const db = drizzle(client, { schema })
  return { client, db }
}

export const { client, db } = createDbClient()
export type Database = typeof db
`
    await fs.writeFile(dbIndexPath, sqliteDbIndex, 'utf8')
  }

  // 4. Update packages/db/src/schema/posts.schema.ts & auth.schema.ts
  const postsSchemaPath = path.join(dbPkgDir, 'src/schema/posts.schema.ts')
  if (await fs.pathExists(postsSchemaPath)) {
    await fs.writeFile(postsSchemaPath, sqlitePostsSchema, 'utf8')
  }

  const authSchemaPath = path.join(dbPkgDir, 'src/schema/auth.schema.ts')
  if (await fs.pathExists(authSchemaPath)) {
    await fs.writeFile(authSchemaPath, sqliteAuthSchema, 'utf8')
  }

  // 5. Update packages/auth/src/index.ts
  const authIndexPath = path.join(authPkgDir, 'src/index.ts')
  if (await fs.pathExists(authIndexPath)) {
    let content = await fs.readFile(authIndexPath, 'utf8')
    content = content.replace(/provider:\s*'pg'/, "provider: 'sqlite'")
    await fs.writeFile(authIndexPath, content, 'utf8')
  }

  // 6. Update apps/server/src/database/database.service.ts
  const dbServicePath = path.join(serverDir, 'src/database/database.service.ts')
  if (await fs.pathExists(dbServicePath)) {
    const sqliteDbService = `import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { createDbClient, type Database } from '@repo/db'
import type DatabaseConstructor from 'better-sqlite3'

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  public readonly client: DatabaseConstructor.Database
  public readonly db: Database

  constructor() {
    const { client, db } = createDbClient()
    this.client = client
    this.db = db
  }

  async onModuleDestroy() {
    this.client.close()
  }
}
`
    await fs.writeFile(dbServicePath, sqliteDbService, 'utf8')
  }

  // 7. Update apps/server/package.json
  const serverPkgPath = path.join(serverDir, 'package.json')
  if (await fs.pathExists(serverPkgPath)) {
    const pkg = await fs.readJson(serverPkgPath)
    delete pkg.dependencies['postgres']
    delete pkg.devDependencies['@types/pg']
    pkg.dependencies['better-sqlite3'] = '^11.8.1'
    pkg.devDependencies['@types/better-sqlite3'] = '^7.6.12'
    await fs.writeJson(serverPkgPath, pkg, { spaces: 2 })
  }

  // 8. Update apps/server/src/health/health.controller.ts (replace .execute with .run)
  const healthPath = path.join(serverDir, 'src/health/health.controller.ts')
  if (await fs.pathExists(healthPath)) {
    let content = await fs.readFile(healthPath, 'utf8')
    content = content.replace(
      /\.execute\(sql`SELECT 1`\)/,
      '.run(sql`SELECT 1`)',
    )
    await fs.writeFile(healthPath, content, 'utf8')
  }

  // 9. Update packages/db/src/seed.ts
  const seedPath = path.join(dbPkgDir, 'src/seed.ts')
  if (await fs.pathExists(seedPath)) {
    const sqliteSeed = `import { drizzle } from 'drizzle-orm/better-sqlite3'
import Database from 'better-sqlite3'
import * as schema from './schema'

const client = new Database(process.env.DATABASE_URL || './sqlite.db')
const db = drizzle(client, { schema })

async function seed() {
  console.log('🌱 Starting database seeding...')
  try {
    console.log('✅ Seeding completed!')
  } catch (error) {
    console.error('❌ Seeding failed:', error)
    process.exit(1)
  } finally {
    client.close()
  }
}

await seed()
`
    await fs.writeFile(seedPath, sqliteSeed, 'utf8')
  }

  // 10. Update packages/env/src/server.ts
  const envServerPath = path.join(envPkgDir, 'src/server.ts')
  if (await fs.pathExists(envServerPath)) {
    let content = await fs.readFile(envServerPath, 'utf8')
    content = content.replace(
      /\.default\('postgresql:\/\/[^']+'\)/,
      ".default('./sqlite.db')",
    )
    await fs.writeFile(envServerPath, content, 'utf8')
  }

  // 11. Update .env files
  const envFiles = [
    path.join(targetDir, '.env'),
    path.join(targetDir, '.env.example'),
    path.join(serverDir, '.env'),
    path.join(serverDir, '.env.example'),
  ]
  for (const envFile of envFiles) {
    if (await fs.pathExists(envFile)) {
      let content = await fs.readFile(envFile, 'utf8')
      content = content.replace(
        /DATABASE_URL=[^\n]+/,
        'DATABASE_URL=./sqlite.db',
      )
      await fs.writeFile(envFile, content, 'utf8')
    }
  }
}

async function applyStandaloneNoDb(targetDir: string, auth: string) {
  // 1. Remove database directory, drizzle config, and posts module
  const dbDir = path.join(targetDir, 'src/database')
  const drizzleConfig = path.join(targetDir, 'drizzle.config.ts')
  const postsDir = path.join(targetDir, 'src/posts')
  if (await fs.pathExists(dbDir)) await fs.remove(dbDir)
  if (await fs.pathExists(drizzleConfig)) await fs.remove(drizzleConfig)
  if (await fs.pathExists(postsDir)) await fs.remove(postsDir)

  // 2. Clean package.json
  const pkgPath = path.join(targetDir, 'package.json')
  if (await fs.pathExists(pkgPath)) {
    const pkg = await fs.readJson(pkgPath)
    delete pkg.dependencies['drizzle-orm']
    delete pkg.dependencies['postgres']
    delete pkg.devDependencies['drizzle-kit']
    delete pkg.devDependencies['@types/pg']
    if (pkg.scripts) {
      delete pkg.scripts['db:generate']
      delete pkg.scripts['db:migrate']
      delete pkg.scripts['db:push']
      delete pkg.scripts['db:studio']
      delete pkg.scripts['db:seed']
    }
    await fs.writeJson(pkgPath, pkg, { spaces: 2 })
  }

  // 3. Update app.module.ts
  const appModulePath = path.join(targetDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    content = content.replace(
      /import \{ DatabaseModule \} from '\.\/database\/database\.module'\n?/,
      '',
    )
    content = content.replace(
      /import \{ PostsModule \} from '\.\/posts\/posts\.module'\n?/,
      '',
    )
    content = content.replace(/DatabaseModule,\s*/, '')
    content = content.replace(/PostsModule,\s*/, '')
    await fs.writeFile(appModulePath, content, 'utf8')
  }

  // 4. Update health.controller.ts
  await cleanHealthController(
    path.join(targetDir, 'src/health/health.controller.ts'),
    auth,
  )

  // 5. Update test/app.e2e-spec.ts
  const e2ePath = path.join(targetDir, 'test/app.e2e-spec.ts')
  if (await fs.pathExists(e2ePath)) {
    let content = await fs.readFile(e2ePath, 'utf8')
    content = content.replace(
      /import \{ DatabaseService \} from '@\/database\/database\.service'\n?/,
      '',
    )
    content = content.replace(/DatabaseService,\s*/, '')
    await fs.writeFile(e2ePath, content, 'utf8')
  }

  // 6. Clean env.ts and .env
  const envPath = path.join(targetDir, 'src/config/env.ts')
  if (await fs.pathExists(envPath)) {
    let content = await fs.readFile(envPath, 'utf8')
    content = content.replace(
      /\s+DATABASE_URL:[^\n]+\n[^\n]+default\([^\n]+\),/,
      '',
    )
    content = content.replace(/\s+DATABASE_MAX_CONNECTIONS:[^\n]+,/, '')
    await fs.writeFile(envPath, content, 'utf8')
  }

  const envFiles = [
    path.join(targetDir, '.env'),
    path.join(targetDir, '.env.example'),
  ]
  for (const envFile of envFiles) {
    if (await fs.pathExists(envFile)) {
      let content = await fs.readFile(envFile, 'utf8')
      content = content.replace(/DATABASE_URL=[^\n]*\n?/, '')
      content = content.replace(/DATABASE_MAX_CONNECTIONS=[^\n]*\n?/, '')
      await fs.writeFile(envFile, content, 'utf8')
    }
  }
}

async function applyMonorepoNoDb(targetDir: string, auth: string) {
  const dbPkgDir = path.join(targetDir, 'packages/db')
  const serverDir = path.join(targetDir, 'apps/server')
  const envPkgDir = path.join(targetDir, 'packages/env')
  const webDir = path.join(targetDir, 'apps/web')
  const authPkgDir = path.join(targetDir, 'packages/auth')

  // 1. Remove packages/db entirely
  if (await fs.pathExists(dbPkgDir)) {
    await fs.remove(dbPkgDir)
  }

  // 2. Remove @repo/db from apps/server/package.json
  const serverPkgPath = path.join(serverDir, 'package.json')
  if (await fs.pathExists(serverPkgPath)) {
    const pkg = await fs.readJson(serverPkgPath)
    delete pkg.dependencies['@repo/db']
    delete pkg.dependencies['drizzle-orm']
    delete pkg.dependencies['postgres']
    await fs.writeJson(serverPkgPath, pkg, { spaces: 2 })
  }

  // 3. Remove @repo/db from apps/web/package.json if exists
  const webPkgPath = path.join(webDir, 'package.json')
  if (await fs.pathExists(webPkgPath)) {
    const pkg = await fs.readJson(webPkgPath)
    if (pkg.dependencies && pkg.dependencies['@repo/db']) {
      delete pkg.dependencies['@repo/db']
      await fs.writeJson(webPkgPath, pkg, { spaces: 2 })
    }
  }

  // 4. Remove @repo/db from packages/auth/package.json if exists
  const authPkgPath = path.join(authPkgDir, 'package.json')
  if (await fs.pathExists(authPkgPath)) {
    const pkg = await fs.readJson(authPkgPath)
    if (pkg.dependencies && pkg.dependencies['@repo/db']) {
      delete pkg.dependencies['@repo/db']
      await fs.writeJson(authPkgPath, pkg, { spaces: 2 })
    }
  }

  // 5. Remove database directory and posts module from apps/server
  const serverDbDir = path.join(serverDir, 'src/database')
  const serverPostsDir = path.join(serverDir, 'src/posts')
  if (await fs.pathExists(serverDbDir)) await fs.remove(serverDbDir)
  if (await fs.pathExists(serverPostsDir)) await fs.remove(serverPostsDir)

  // 6. Update apps/server/src/app.module.ts
  const appModulePath = path.join(serverDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    content = content.replace(
      /import \{ DatabaseModule \} from '\.\/database\/database\.module'\n?/,
      '',
    )
    content = content.replace(
      /import \{ PostsModule \} from '\.\/posts\/posts\.module'\n?/,
      '',
    )
    content = content.replace(/DatabaseModule,\s*/, '')
    content = content.replace(/PostsModule,\s*/, '')
    await fs.writeFile(appModulePath, content, 'utf8')
  }

  // 7. Update health.controller.ts
  await cleanHealthController(
    path.join(serverDir, 'src/health/health.controller.ts'),
    auth,
  )

  // 8. Update apps/server/test/app.e2e-spec.ts
  const e2ePath = path.join(serverDir, 'test/app.e2e-spec.ts')
  if (await fs.pathExists(e2ePath)) {
    let content = await fs.readFile(e2ePath, 'utf8')
    content = content.replace(
      /import \{ DatabaseService \} from '@\/database\/database\.service'\n?/,
      '',
    )
    content = content.replace(/DatabaseService,\s*/, '')
    await fs.writeFile(e2ePath, content, 'utf8')
  }

  // 9. Clean packages/env/src/server.ts
  const envServerPath = path.join(envPkgDir, 'src/server.ts')
  if (await fs.pathExists(envServerPath)) {
    let content = await fs.readFile(envServerPath, 'utf8')
    content = content.replace(
      /\s+DATABASE_URL:[^\n]+\n[^\n]+default\([^\n]+\),/,
      '',
    )
    content = content.replace(/\s+DATABASE_MAX_CONNECTIONS:[^\n]+,/, '')
    await fs.writeFile(envServerPath, content, 'utf8')
  }

  // 10. Clean .env files
  const envFiles = [
    path.join(targetDir, '.env'),
    path.join(targetDir, '.env.example'),
    path.join(serverDir, '.env'),
    path.join(serverDir, '.env.example'),
  ]
  for (const envFile of envFiles) {
    if (await fs.pathExists(envFile)) {
      let content = await fs.readFile(envFile, 'utf8')
      content = content.replace(/DATABASE_URL=[^\n]*\n?/, '')
      content = content.replace(/DATABASE_MAX_CONNECTIONS=[^\n]*\n?/, '')
      await fs.writeFile(envFile, content, 'utf8')
    }
  }
}

async function cleanHealthController(healthPath: string, auth: string) {
  if (!(await fs.pathExists(healthPath))) return

  let content = await fs.readFile(healthPath, 'utf8')
  // Remove DatabaseHealthIndicator import
  content = content.replace(/DatabaseHealthIndicator,\s*/, '')
  content = content.replace(
    /import \{ DatabaseHealthIndicator \} from '\.\/indicators\/database\.health'\n?/,
    '',
  )

  // Remove indicators directory if exists
  const indicatorsDir = path.join(path.dirname(healthPath), 'indicators')
  if (await fs.pathExists(indicatorsDir)) {
    await fs.remove(indicatorsDir)
  }

  // If no auth, clean controller to simple health check
  if (auth === 'none') {
    content = `import { Controller, Get } from '@nestjs/common'
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { HealthCheck, HealthCheckService } from '@nestjs/terminus'

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'System health check' })
  @ApiResponse({ status: 200, description: 'The Health Check is successful' })
  @ApiResponse({ status: 503, description: 'The Health Check is not successful' })
  check() {
    return this.health.check([])
  }
}
`
  } else {
    // Keep auth indicator only
    content = content.replace(
      /\s*private readonly dbIndicator: DatabaseHealthIndicator,\n?/,
      '',
    )
    content = content.replace(
      /\s*\(\) => this\.dbIndicator\.isHealthy\('database'\),\n?/,
      '',
    )
  }

  await fs.writeFile(healthPath, content, 'utf8')
}
