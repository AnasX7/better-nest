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

export const jwks = sqliteTable('jwks', {
  id: text('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  expiresAt: integer('expires_at', { mode: 'timestamp' }),
  alg: text('alg'),
  crv: text('crv'),
})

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
    } else if (config.db === 'mongodb') {
      if (config.arch === 'standalone') {
        await applyStandaloneMongo(config.targetDir, config)
      } else {
        await applyMonorepoMongo(config.targetDir, config)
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
      if (pkg.dependencies) {
        delete pkg.dependencies['drizzle-orm']
        delete pkg.dependencies['postgres']
      }
      if (pkg.devDependencies) {
        delete pkg.devDependencies['drizzle-kit']
        delete pkg.devDependencies['@types/pg']
      }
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

const mongoPostsSchema = `import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose'
import type { HydratedDocument } from 'mongoose'

export type PostDocument = HydratedDocument<Post>

@Schema({
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (_, ret: any) => {
      ret.id = ret._id.toString()
      delete ret.__v
    },
  },
})
export class Post {
  id?: string

  @Prop({ required: true })
  title!: string

  @Prop()
  content?: string

  @Prop({ required: true })
  userId!: string

  createdAt?: Date
  updatedAt?: Date
}

export const PostSchema = SchemaFactory.createForClass(Post)
`

const mongoAuthSchema = `export interface User {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image?: string
  createdAt: Date
  updatedAt: Date
}
`

const mongoPostsModuleCode = (
  schemaImportPath: string,
) => `import { Module } from '@nestjs/common'
import { MongooseModule } from '@nestjs/mongoose'
import { Post, PostSchema } from '${schemaImportPath}'
import { PostsController } from './posts.controller'
import { PostsService } from './posts.service'

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Post.name, schema: PostSchema }]),
  ],
  controllers: [PostsController],
  providers: [PostsService],
  exports: [PostsService],
})
export class PostsModule {}
`

const mongoPostsServiceCode = (
  schemaImportPath: string,
  dtoImportPath: string,
) => `import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model } from 'mongoose'
import { Post, type PostDocument } from '${schemaImportPath}'
import type { CreatePostDto } from '${dtoImportPath}/create-post.dto'
import type { UpdatePostDto } from '${dtoImportPath}/update-post.dto'

@Injectable()
export class PostsService {
  private readonly logger = new Logger(PostsService.name)

  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
  ) {}

  async create(userId: string, data: CreatePostDto) {
    this.logger.log(\`Creating post for user: \${userId}\`)
    const created = await this.postModel.create({
      title: data.title,
      content: data.content ?? null,
      userId,
    })
    return {
      id: created._id.toString(),
      title: created.title,
      content: created.content ?? null,
      userId: created.userId,
      createdAt: (created as any).createdAt,
      updatedAt: (created as any).updatedAt,
    }
  }

  async findAll(
    limit: number = 20,
    offset: number = 0,
  ): Promise<{
    data: any[]
    meta: { total: number; limit: number; offset: number }
  }> {
    const total = await this.postModel.countDocuments().exec()
    const items = await this.postModel
      .find()
      .skip(offset)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean()
      .exec()

    const data = items.map((item: any) => ({
      id: item._id.toString(),
      title: item.title,
      content: item.content ?? null,
      userId: item.userId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }))

    return {
      data,
      meta: {
        total,
        limit,
        offset,
      },
    }
  }

  async findById(id: string) {
    const item = await this.postModel.findById(id).lean().exec()
    if (!item) {
      throw new NotFoundException(\`Post with ID "\${id}" not found\`)
    }
    return {
      id: (item as any)._id.toString(),
      title: (item as any).title,
      content: (item as any).content ?? null,
      userId: (item as any).userId,
      createdAt: (item as any).createdAt,
      updatedAt: (item as any).updatedAt,
    }
  }

  async update(id: string, userId: string, data: UpdatePostDto) {
    const post = await this.postModel.findById(id).exec()
    if (!post) {
      throw new NotFoundException(\`Post with ID "\${id}" not found\`)
    }
    if (userId !== 'anonymous_author' && post.userId !== userId) {
      throw new ForbiddenException('You can only update your own posts')
    }
    if (data.title !== undefined) post.title = data.title
    if (data.content !== undefined) post.content = data.content
    await post.save()

    return {
      id: post._id.toString(),
      title: post.title,
      content: post.content ?? null,
      userId: post.userId,
      createdAt: (post as any).createdAt,
      updatedAt: (post as any).updatedAt,
    }
  }

  async delete(id: string, userId: string): Promise<void> {
    const post = await this.postModel.findById(id).exec()
    if (!post) {
      throw new NotFoundException(\`Post with ID "\${id}" not found\`)
    }
    if (userId !== 'anonymous_author' && post.userId !== userId) {
      throw new ForbiddenException('You can only delete your own posts')
    }
    await this.postModel.findByIdAndDelete(id).exec()
  }
}
`

const mongoMonorepoPostsServiceCode = `import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model } from 'mongoose'
import { Post, type PostDocument } from '@repo/db'
import type { CreatePostDto, UpdatePostDto } from '@repo/contracts'

@Injectable()
export class PostsService {
  private readonly logger = new Logger(PostsService.name)

  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
  ) {}

  async create(userId: string, data: CreatePostDto) {
    this.logger.log(\`Creating post for user: \${userId}\`)
    const created = await this.postModel.create({
      title: data.title,
      content: data.content ?? null,
      userId,
    })
    return {
      id: created._id.toString(),
      title: created.title,
      content: created.content ?? null,
      userId: created.userId,
      createdAt: (created as any).createdAt,
      updatedAt: (created as any).updatedAt,
    }
  }

  async findAll(
    limit: number = 20,
    offset: number = 0,
  ): Promise<{
    data: any[]
    meta: { total: number; limit: number; offset: number }
  }> {
    const total = await this.postModel.countDocuments().exec()
    const items = await this.postModel
      .find()
      .skip(offset)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean()
      .exec()

    const data = items.map((item: any) => ({
      id: item._id.toString(),
      title: item.title,
      content: item.content ?? null,
      userId: item.userId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }))

    return {
      data,
      meta: {
        total,
        limit,
        offset,
      },
    }
  }

  async findById(id: string) {
    const item = await this.postModel.findById(id).lean().exec()
    if (!item) {
      throw new NotFoundException(\`Post with ID "\${id}" not found\`)
    }
    return {
      id: (item as any)._id.toString(),
      title: (item as any).title,
      content: (item as any).content ?? null,
      userId: (item as any).userId,
      createdAt: (item as any).createdAt,
      updatedAt: (item as any).updatedAt,
    }
  }

  async update(id: string, userId: string, data: UpdatePostDto) {
    const post = await this.postModel.findById(id).exec()
    if (!post) {
      throw new NotFoundException(\`Post with ID "\${id}" not found\`)
    }
    if (userId !== 'anonymous_author' && post.userId !== userId) {
      throw new ForbiddenException('You can only update your own posts')
    }
    if (data.title !== undefined) post.title = data.title
    if (data.content !== undefined) post.content = data.content
    await post.save()

    return {
      id: post._id.toString(),
      title: post.title,
      content: post.content ?? null,
      userId: post.userId,
      createdAt: (post as any).createdAt,
      updatedAt: (post as any).updatedAt,
    }
  }

  async delete(id: string, userId: string): Promise<void> {
    const post = await this.postModel.findById(id).exec()
    if (!post) {
      throw new NotFoundException(\`Post with ID "\${id}" not found\`)
    }
    if (userId !== 'anonymous_author' && post.userId !== userId) {
      throw new ForbiddenException('You can only delete your own posts')
    }
    await this.postModel.findByIdAndDelete(id).exec()
  }
}
`

async function applyStandaloneMongo(targetDir: string, config: ProjectConfig) {
  // 1. Update package.json
  const pkgPath = path.join(targetDir, 'package.json')
  if (await fs.pathExists(pkgPath)) {
    await updatePackageJson(pkgPath, (pkg) => {
      if (pkg.dependencies) {
        delete pkg.dependencies['drizzle-orm']
        delete pkg.dependencies['postgres']
        delete pkg.dependencies['better-sqlite3']
      }
      if (pkg.devDependencies) {
        delete pkg.devDependencies['drizzle-kit']
        delete pkg.devDependencies['@types/pg']
        delete pkg.devDependencies['@types/better-sqlite3']
      }
      if (pkg.scripts) {
        delete pkg.scripts['db:generate']
        delete pkg.scripts['db:migrate']
        delete pkg.scripts['db:push']
        delete pkg.scripts['db:studio']
      }
    })
    await addDependencies(pkgPath, {
      '@nestjs/mongoose': '^11.0.1',
      mongoose: '^8.12.0',
      mongodb: '^6.13.0',
    })
  }

  // 2. Remove drizzle.config.ts and migrations
  const drizzleConfig = path.join(targetDir, 'drizzle.config.ts')
  if (await fs.pathExists(drizzleConfig)) await fs.remove(drizzleConfig)
  const migrationsDir = path.join(targetDir, 'src/database/migrations')
  if (await fs.pathExists(migrationsDir)) await fs.remove(migrationsDir)

  // 3. Update database.service.ts
  const dbServicePath = path.join(targetDir, 'src/database/database.service.ts')
  const mongoDbService = `import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { InjectConnection } from '@nestjs/mongoose'
import { Connection } from 'mongoose'

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  constructor(@InjectConnection() public readonly connection: Connection) {}

  async onModuleDestroy() {
    await this.connection.close()
  }
}
`
  await fs.writeFile(dbServicePath, mongoDbService, 'utf8')

  // 4. Update database.module.ts
  const dbModulePath = path.join(targetDir, 'src/database/database.module.ts')
  const mongoDbModule = `import { Global, Module } from '@nestjs/common'
import { MongooseModule } from '@nestjs/mongoose'
import { AppConfigModule } from '@/config/config.module'
import { AppConfigService } from '@/config/config.service'
import { DatabaseService } from './database.service'

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        uri: config.get('DATABASE_URL'),
      }),
    }),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService, MongooseModule],
})
export class DatabaseModule {}
`
  await fs.writeFile(dbModulePath, mongoDbModule, 'utf8')

  // 5. Update schemas
  const postsSchemaPath = path.join(
    targetDir,
    'src/database/schema/posts.schema.ts',
  )
  await fs.writeFile(postsSchemaPath, mongoPostsSchema, 'utf8')

  const authSchemaPath = path.join(
    targetDir,
    'src/database/schema/auth.schema.ts',
  )
  await fs.writeFile(authSchemaPath, mongoAuthSchema, 'utf8')

  const schemaIndexPath = path.join(targetDir, 'src/database/schema/index.ts')
  await fs.writeFile(
    schemaIndexPath,
    "export * from './posts.schema'\nexport * from './auth.schema'\n",
    'utf8',
  )

  // 6. Update posts module & service
  const postsModulePath = path.join(targetDir, 'src/posts/posts.module.ts')
  if (await fs.pathExists(postsModulePath)) {
    await fs.writeFile(
      postsModulePath,
      mongoPostsModuleCode('@/database/schema'),
      'utf8',
    )
  }

  const postsServicePath = path.join(targetDir, 'src/posts/posts.service.ts')
  if (await fs.pathExists(postsServicePath)) {
    await fs.writeFile(
      postsServicePath,
      mongoPostsServiceCode('@/database/schema', './dto'),
      'utf8',
    )
  }

  // 7. Update auth.ts if better-auth
  if (config.auth === 'better-auth') {
    const authPath = path.join(targetDir, 'src/auth/auth.ts')
    if (await fs.pathExists(authPath)) {
      const mongoAuth = `import { betterAuth } from 'better-auth'
import { mongodbAdapter } from 'better-auth/adapters/mongodb'
import { admin, bearer, jwt } from 'better-auth/plugins'
import { MongoClient } from 'mongodb'

const client = new MongoClient(
  process.env.DATABASE_URL || 'mongodb://localhost:27017/better_nest',
)
const db = client.db()

export const auth = betterAuth({
  database: mongodbAdapter(db),
  emailAndPassword: {
    enabled: true,
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
      strategy: 'jwt',
    },
  },
  plugins: [
    bearer(),
    admin(),
    jwt({
      sessionCookieCache: true,
    }),
  ],
})
`
      await fs.writeFile(authPath, mongoAuth, 'utf8')
    }
  }

  // 8. Update seed.ts
  const seedPath = path.join(targetDir, 'src/database/seed.ts')
  const mongoSeed = `import mongoose from 'mongoose'
import { PostSchema } from './schema'

const mongoUri = process.env.DATABASE_URL || 'mongodb://localhost:27017/better_nest'

async function seed() {
  console.log('🌱 Starting MongoDB database seeding...')
  try {
    const conn = await mongoose.connect(mongoUri)
    const PostModel = conn.model('Post', PostSchema)

    const existing = await PostModel.countDocuments()
    if (existing === 0) {
      await PostModel.create({
        title: 'Welcome to Better-Nest with MongoDB',
        content: 'This post was automatically generated during database seeding.',
        userId: 'seed_author',
      })
      console.log('✅ Created sample post')
    }

    console.log('✅ Seeding completed!')
  } catch (error) {
    console.error('❌ Seeding failed:', error)
    process.exit(1)
  } finally {
    await mongoose.disconnect()
  }
}

await seed()
`
  await fs.writeFile(seedPath, mongoSeed, 'utf8')
}

async function applyMonorepoMongo(targetDir: string, config: ProjectConfig) {
  const dbPkgDir = path.join(targetDir, 'packages/db')
  const authPkgDir = path.join(targetDir, 'packages/auth')
  const serverDir = path.join(targetDir, 'apps/server')

  // 1. Update packages/db/package.json
  const dbPkgPath = path.join(dbPkgDir, 'package.json')
  if (await fs.pathExists(dbPkgPath)) {
    await updatePackageJson(dbPkgPath, (pkg) => {
      if (pkg.dependencies) {
        delete pkg.dependencies['drizzle-orm']
        delete pkg.dependencies['postgres']
        delete pkg.dependencies['better-sqlite3']
      }
      if (pkg.devDependencies) {
        delete pkg.devDependencies['drizzle-kit']
        delete pkg.devDependencies['@types/pg']
        delete pkg.devDependencies['@types/better-sqlite3']
      }
      if (pkg.scripts) {
        delete pkg.scripts['db:generate']
        delete pkg.scripts['db:migrate']
        delete pkg.scripts['db:push']
        delete pkg.scripts['db:studio']
      }
    })
    await addDependencies(dbPkgPath, {
      '@nestjs/mongoose': '^11.0.1',
      mongoose: '^8.12.0',
      mongodb: '^6.13.0',
    })
  }

  // 1b. Update packages/db/tsconfig.json for decorators
  const dbTsconfigPath = path.join(dbPkgDir, 'tsconfig.json')
  if (await fs.pathExists(dbTsconfigPath)) {
    const tsconfig = await fs.readJson(dbTsconfigPath)
    tsconfig.compilerOptions = {
      ...tsconfig.compilerOptions,
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
    }
    await fs.writeJson(dbTsconfigPath, tsconfig, { spaces: 2 })
  }

  // 2. Remove packages/db/drizzle.config.ts
  const drizzleConfig = path.join(dbPkgDir, 'drizzle.config.ts')
  if (await fs.pathExists(drizzleConfig)) await fs.remove(drizzleConfig)

  // 3. Update packages/db/src/schema/
  const postsSchemaPath = path.join(dbPkgDir, 'src/schema/posts.schema.ts')
  await fs.writeFile(postsSchemaPath, mongoPostsSchema, 'utf8')

  const authSchemaPath = path.join(dbPkgDir, 'src/schema/auth.schema.ts')
  await fs.writeFile(authSchemaPath, mongoAuthSchema, 'utf8')

  const schemaIndexPath = path.join(dbPkgDir, 'src/schema/index.ts')
  await fs.writeFile(
    schemaIndexPath,
    "export * from './posts.schema'\nexport * from './auth.schema'\n",
    'utf8',
  )

  const dbIndexPath = path.join(dbPkgDir, 'src/index.ts')
  await fs.writeFile(dbIndexPath, "export * from './schema'\n", 'utf8')

  // 4. Update packages/db/src/seed.ts
  const seedPath = path.join(dbPkgDir, 'src/seed.ts')
  const mongoSeed = `import mongoose from 'mongoose'
import { PostSchema } from './schema'

const mongoUri = process.env.DATABASE_URL || 'mongodb://localhost:27017/better_nest'

async function seed() {
  console.log('🌱 Starting MongoDB database seeding...')
  try {
    const conn = await mongoose.connect(mongoUri)
    const PostModel = conn.model('Post', PostSchema)

    const existing = await PostModel.countDocuments()
    if (existing === 0) {
      await PostModel.create({
        title: 'Welcome to Better-Nest with MongoDB',
        content: 'This post was automatically generated during database seeding.',
        userId: 'seed_author',
      })
      console.log('✅ Created sample post')
    }

    console.log('✅ Seeding completed!')
  } catch (error) {
    console.error('❌ Seeding failed:', error)
    process.exit(1)
  } finally {
    await mongoose.disconnect()
  }
}

await seed()
`
  await fs.writeFile(seedPath, mongoSeed, 'utf8')

  // 5. Update apps/server package.json
  const serverPkgPath = path.join(serverDir, 'package.json')
  if (await fs.pathExists(serverPkgPath)) {
    await removeDependencies(serverPkgPath, [
      'postgres',
      '@types/pg',
      'better-sqlite3',
      '@types/better-sqlite3',
    ])
    await addDependencies(serverPkgPath, {
      '@nestjs/mongoose': '^11.0.1',
      mongoose: '^8.12.0',
      mongodb: '^6.13.0',
    })
  }

  // 6. Update apps/server/src/database/database.service.ts
  const serverDbServicePath = path.join(
    serverDir,
    'src/database/database.service.ts',
  )
  const serverDbService = `import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { InjectConnection } from '@nestjs/mongoose'
import { Connection } from 'mongoose'

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  constructor(@InjectConnection() public readonly connection: Connection) {}

  async onModuleDestroy() {
    await this.connection.close()
  }
}
`
  await fs.writeFile(serverDbServicePath, serverDbService, 'utf8')

  // 7. Update apps/server/src/database/database.module.ts
  const serverDbModulePath = path.join(
    serverDir,
    'src/database/database.module.ts',
  )
  const serverDbModule = `import { Global, Module } from '@nestjs/common'
import { MongooseModule } from '@nestjs/mongoose'
import { ConfigModule } from '@/config/config.module'
import { ConfigService } from '@/config/config.service'
import { DatabaseService } from './database.service'

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get('DATABASE_URL'),
      }),
    }),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService, MongooseModule],
})
export class DatabaseModule {}
`
  await fs.writeFile(serverDbModulePath, serverDbModule, 'utf8')

  // 8. Update apps/server/src/posts/posts.module.ts & service.ts
  const serverPostsModulePath = path.join(
    serverDir,
    'src/posts/posts.module.ts',
  )
  if (await fs.pathExists(serverPostsModulePath)) {
    await fs.writeFile(
      serverPostsModulePath,
      mongoPostsModuleCode('@repo/db'),
      'utf8',
    )
  }

  const serverPostsServicePath = path.join(
    serverDir,
    'src/posts/posts.service.ts',
  )
  if (await fs.pathExists(serverPostsServicePath)) {
    await fs.writeFile(
      serverPostsServicePath,
      mongoMonorepoPostsServiceCode,
      'utf8',
    )
  }

  // 9. Update packages/auth
  if (config.auth === 'better-auth') {
    const authPkgPath = path.join(authPkgDir, 'package.json')
    if (await fs.pathExists(authPkgPath)) {
      await removeDependencies(authPkgPath, ['@repo/db', 'drizzle-orm'])
      await addDependencies(authPkgPath, { mongodb: '^6.13.0' })
    }

    const authIndexPath = path.join(authPkgDir, 'src/index.ts')
    if (await fs.pathExists(authIndexPath)) {
      const mongoAuth = `import { betterAuth } from 'better-auth'
import { mongodbAdapter } from 'better-auth/adapters/mongodb'
import { admin, bearer, jwt } from 'better-auth/plugins'
import { MongoClient } from 'mongodb'
import { env } from '@repo/env/server'

const client = new MongoClient(
  process.env.DATABASE_URL || 'mongodb://localhost:27017/better_nest',
)
const db = client.db()

export function createAuth() {
  return betterAuth({
    database: mongodbAdapter(db),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.TRUSTED_ORIGINS?.split(',') || ['http://localhost:3000'],
    emailAndPassword: {
      enabled: true,
    },
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60,
        strategy: 'jwt',
      },
    },
    plugins: [
      bearer(),
      admin(),
      jwt({
        sessionCookieCache: true,
      }),
    ],
  })
}

export const auth = createAuth()
export type Auth = typeof auth
`
      await fs.writeFile(authIndexPath, mongoAuth, 'utf8')
    }
  }
}
