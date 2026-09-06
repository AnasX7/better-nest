import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'
import {
  addDependencies,
  removeDependencies,
  updatePackageJson,
} from '../transforms/package-json'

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
  name: 'Database & ORM',
  async apply(config: ProjectConfig) {
    if (config.db === 'none') {
      if (config.arch === 'standalone') {
        await applyStandaloneNoDb(config.targetDir)
      } else {
        await applyMonorepoNoDb(config.targetDir)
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
  // 1. Update package.json
  const pkgPath = path.join(targetDir, 'package.json')
  if (await fs.pathExists(pkgPath)) {
    await removeDependencies(pkgPath, ['postgres', '@types/pg'])
    await addDependencies(pkgPath, { 'better-sqlite3': '^11.8.1' })
    await addDependencies(pkgPath, { '@types/better-sqlite3': '^7.6.12' }, true)
  }

  // 2. Update drizzle.config.ts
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

  // 3. Update database.service.ts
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

  // 5. Update auth.ts adapter if auth exists
  const authPath = path.join(targetDir, 'src/auth/auth.ts')
  if (await fs.pathExists(authPath)) {
    let content = await fs.readFile(authPath, 'utf8')
    content = content.replace(
      /drizzleAdapter\(\w+,\s*\{\s*provider:\s*'pg'/g,
      "drizzleAdapter(db, { provider: 'sqlite'",
    )
    await fs.writeFile(authPath, content, 'utf8')
  }

  // 6. Update seed.ts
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
}

async function applyMonorepoSqlite(targetDir: string) {
  const dbPkgDir = path.join(targetDir, 'packages/db')
  const authPkgDir = path.join(targetDir, 'packages/auth')
  const serverDir = path.join(targetDir, 'apps/server')

  // 1. Update packages/db/package.json
  const dbPkgPath = path.join(dbPkgDir, 'package.json')
  if (await fs.pathExists(dbPkgPath)) {
    await removeDependencies(dbPkgPath, ['postgres', '@types/pg'])
    await addDependencies(dbPkgPath, { 'better-sqlite3': '^11.8.1' })
    await addDependencies(
      dbPkgPath,
      { '@types/better-sqlite3': '^7.6.12' },
      true,
    )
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
import * as schema from './schema'

export function createDbClient() {
  const url = process.env.DATABASE_URL || './sqlite.db'
  const client = new Database(url)
  const db = drizzle(client, { schema })
  return { client, db }
}

export const { client, db } = createDbClient()
export * from './schema'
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

  // 7. Update apps/server package.json
  const serverPkgPath = path.join(serverDir, 'package.json')
  if (await fs.pathExists(serverPkgPath)) {
    await removeDependencies(serverPkgPath, ['postgres', '@types/pg'])
    await addDependencies(serverPkgPath, { 'better-sqlite3': '^11.8.1' })
    await addDependencies(
      serverPkgPath,
      { '@types/better-sqlite3': '^7.6.12' },
      true,
    )
  }

  // 8. Update packages/db/src/seed.ts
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
}

async function applyStandaloneNoDb(targetDir: string) {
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
    await updatePackageJson(pkgPath, (pkg) => {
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
    })
  }
}

async function applyMonorepoNoDb(targetDir: string) {
  const dbPkgDir = path.join(targetDir, 'packages/db')
  const serverDir = path.join(targetDir, 'apps/server')
  const authPkgDir = path.join(targetDir, 'packages/auth')

  // 1. Remove packages/db entirely
  if (await fs.pathExists(dbPkgDir)) {
    await fs.remove(dbPkgDir)
  }

  // 2. Clean apps/server package.json
  const serverPkgPath = path.join(serverDir, 'package.json')
  if (await fs.pathExists(serverPkgPath)) {
    await removeDependencies(serverPkgPath, [
      '@repo/db',
      'drizzle-orm',
      'postgres',
      '@types/pg',
    ])
  }

  // 3. Clean packages/auth package.json if auth exists
  const authPkgPath = path.join(authPkgDir, 'package.json')
  if (await fs.pathExists(authPkgPath)) {
    await removeDependencies(authPkgPath, ['@repo/db', 'drizzle-orm'])
  }

  // 4. Remove database directory and posts module from apps/server
  const serverDbDir = path.join(serverDir, 'src/database')
  const serverPostsDir = path.join(serverDir, 'src/posts')
  if (await fs.pathExists(serverDbDir)) await fs.remove(serverDbDir)
  if (await fs.pathExists(serverPostsDir)) await fs.remove(serverPostsDir)
}
