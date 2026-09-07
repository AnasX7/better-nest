import path from 'node:path'
import os from 'node:os'
import fs from 'fs-extra'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { executeGenerator } from '../src/generator/index'
import { generateResource } from '../src/commands/generate'
import { availableAddons } from '../src/addons/index'
import { normalizeResourceNames } from '../src/utils/naming'
import { loadProjectMeta, saveProjectMeta } from '../src/project'

describe('Phase 3: Better-Nest CLI Developer Workflow', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bn-workflow-test-'))
  })

  afterEach(async () => {
    await fs.remove(tempDir)
  })

  describe('Naming Utilities', () => {
    it('normalizes singular, plural, and casings correctly', () => {
      const product = normalizeResourceNames('product')
      expect(product.singularKebab).toBe('product')
      expect(product.pluralKebab).toBe('products')
      expect(product.singularPascal).toBe('Product')
      expect(product.pluralPascal).toBe('Products')
      expect(product.singularCamel).toBe('product')
      expect(product.pluralCamel).toBe('products')

      const category = normalizeResourceNames('categories')
      expect(category.singularKebab).toBe('category')
      expect(category.pluralKebab).toBe('categories')
      expect(category.singularPascal).toBe('Category')
      expect(category.pluralPascal).toBe('Categories')

      const userProfile = normalizeResourceNames('userProfile')
      expect(userProfile.singularKebab).toBe('user-profile')
      expect(userProfile.pluralKebab).toBe('user-profiles')
      expect(userProfile.singularPascal).toBe('UserProfile')
    })
  })

  describe('better-nest add <addon> dynamic addon installation', () => {
    it('installs bullmq and storage addons dynamically into an existing project', async () => {
      const projectDir = path.join(tempDir, 'my-existing-app')

      // 1. Scaffold base standalone project with no addons
      await executeGenerator({
        projectName: 'my-existing-app',
        targetDir: projectDir,
        pm: 'bun',
        arch: 'standalone',
        frontend: 'none',
        http: 'fastify',
        db: 'postgres',
        orm: 'drizzle',
        auth: 'better-auth',
        docs: 'scalar',
        validation: 'zod',
        git: false,
        addons: [],
        install: false,
      })

      // Check better-nest.json is present
      const metaPath = path.join(projectDir, 'better-nest.json')
      expect(await fs.pathExists(metaPath)).toBe(true)

      let meta = await loadProjectMeta(projectDir)
      expect(meta.addons).toEqual([])

      // 2. Add BullMQ dynamically
      const bullmq = availableAddons.find((a) => a.id === 'bullmq')!
      await bullmq.setup({
        projectName: 'my-existing-app',
        targetDir: projectDir,
        template: 'api',
        arch: 'standalone',
        pm: 'bun',
        db: 'postgres',
        frontend: 'none',
        auth: 'better-auth',
        git: false,
        selectedAddons: ['bullmq'],
      })

      meta.addons.push('bullmq')
      await saveProjectMeta(projectDir, { addons: meta.addons })

      // Verify BullMQ files
      expect(
        await fs.pathExists(path.join(projectDir, 'src/jobs/jobs.module.ts')),
      ).toBe(true)
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/jobs/sample.processor.ts'),
        ),
      ).toBe(true)
      const appModule = await fs.readFile(
        path.join(projectDir, 'src/app.module.ts'),
        'utf8',
      )
      expect(appModule).toContain('JobsModule')

      // 3. Add Storage dynamically
      const storage = availableAddons.find((a) => a.id === 'storage')!
      await storage.setup({
        projectName: 'my-existing-app',
        targetDir: projectDir,
        template: 'api',
        arch: 'standalone',
        pm: 'bun',
        db: 'postgres',
        frontend: 'none',
        auth: 'better-auth',
        git: false,
        selectedAddons: ['storage'],
      })

      meta.addons.push('storage')
      await saveProjectMeta(projectDir, { addons: meta.addons })

      // Verify Storage files
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/storage/storage.module.ts'),
        ),
      ).toBe(true)
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/storage/storage.service.ts'),
        ),
      ).toBe(true)

      const updatedMeta = await loadProjectMeta(projectDir)
      expect(updatedMeta.addons).toContain('bullmq')
      expect(updatedMeta.addons).toContain('storage')
    })
  })

  describe('better-nest g resource <name> (Next-Gen Nest Schematic)', () => {
    it('generates a full CRUD resource in a Standalone Drizzle PostgreSQL + Zod project', async () => {
      const projectDir = path.join(tempDir, 'standalone-app')

      await executeGenerator({
        projectName: 'standalone-app',
        targetDir: projectDir,
        pm: 'bun',
        arch: 'standalone',
        frontend: 'none',
        http: 'fastify',
        db: 'postgres',
        orm: 'drizzle',
        auth: 'better-auth',
        docs: 'scalar',
        validation: 'zod',
        git: false,
        addons: [],
        install: false,
      })

      const meta = await loadProjectMeta(projectDir)
      const names = normalizeResourceNames('product')

      await generateResource(meta, names)

      // 1. DTOs
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/products/dto/create-product.dto.ts'),
        ),
      ).toBe(true)
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/products/dto/update-product.dto.ts'),
        ),
      ).toBe(true)
      const createDto = await fs.readFile(
        path.join(projectDir, 'src/products/dto/create-product.dto.ts'),
        'utf8',
      )
      expect(createDto).toContain('createProductSchema = z.object')

      // 2. Drizzle Schema
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/database/schema/products.ts'),
        ),
      ).toBe(true)
      const schema = await fs.readFile(
        path.join(projectDir, 'src/database/schema/products.ts'),
        'utf8',
      )
      expect(schema).toContain("export const products = pgTable('products'")
      expect(schema).toContain(
        'export type Product = typeof products.$inferSelect',
      )

      const schemaIndex = await fs.readFile(
        path.join(projectDir, 'src/database/schema/index.ts'),
        'utf8',
      )
      expect(schemaIndex).toContain("export * from './products'")

      // 3. Service
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/products/products.service.ts'),
        ),
      ).toBe(true)
      const service = await fs.readFile(
        path.join(projectDir, 'src/products/products.service.ts'),
        'utf8',
      )
      expect(service).toContain('export class ProductsService')
      expect(service).toContain("import { products } from '../database/schema'")
      expect(service).toContain('.insert(products)')

      // 4. Controller
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/products/products.controller.ts'),
        ),
      ).toBe(true)
      const controller = await fs.readFile(
        path.join(projectDir, 'src/products/products.controller.ts'),
        'utf8',
      )
      expect(controller).toContain("@ApiTags('Products')")
      expect(controller).toContain("@Controller('products')")
      expect(controller).toContain(
        'create(@Body() createDto: CreateProductDto)',
      )

      // 5. Module
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/products/products.module.ts'),
        ),
      ).toBe(true)

      // 6. Vitest Spec
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/products/products.service.spec.ts'),
        ),
      ).toBe(true)
      const spec = await fs.readFile(
        path.join(projectDir, 'src/products/products.service.spec.ts'),
        'utf8',
      )
      expect(spec).toContain(
        "import { describe, it, expect, beforeEach } from 'vitest'",
      )

      // 7. Auto-registered in AppModule
      const appModule = await fs.readFile(
        path.join(projectDir, 'src/app.module.ts'),
        'utf8',
      )
      expect(appModule).toContain(
        "import { ProductsModule } from './products/products.module'",
      )
      expect(appModule).toContain('ProductsModule')
    })

    it('generates a full CRUD resource in a Monorepo with @repo/contracts and @repo/db', async () => {
      const projectDir = path.join(tempDir, 'monorepo-app')

      await executeGenerator({
        projectName: 'monorepo-app',
        targetDir: projectDir,
        pm: 'bun',
        arch: 'monorepo',
        frontend: 'next',
        api: 'orpc',
        http: 'fastify',
        db: 'postgres',
        orm: 'drizzle',
        auth: 'better-auth',
        docs: 'scalar',
        validation: 'zod',
        git: false,
        addons: [],
        install: false,
      })

      const meta = await loadProjectMeta(projectDir)
      const names = normalizeResourceNames('article')

      await generateResource(meta, names)

      // Monorepo Server App
      expect(
        await fs.pathExists(
          path.join(projectDir, 'apps/server/src/articles/articles.service.ts'),
        ),
      ).toBe(true)
      expect(
        await fs.pathExists(
          path.join(
            projectDir,
            'apps/server/src/articles/articles.controller.ts',
          ),
        ),
      ).toBe(true)

      // Database package
      expect(
        await fs.pathExists(
          path.join(projectDir, 'packages/db/src/schema/articles.ts'),
        ),
      ).toBe(true)

      // Shared Contracts package
      expect(
        await fs.pathExists(
          path.join(projectDir, 'packages/contracts/src/articles.ts'),
        ),
      ).toBe(true)
      const contract = await fs.readFile(
        path.join(projectDir, 'packages/contracts/src/articles.ts'),
        'utf8',
      )
      expect(contract).toContain('export const articleContract = oc.router')
      expect(contract).toContain("path: '/articles'")

      const contractsIndex = await fs.readFile(
        path.join(projectDir, 'packages/contracts/src/index.ts'),
        'utf8',
      )
      expect(contractsIndex).toContain("export * from './articles'")
    })

    it('generates a Mongoose schema and Model DI in a MongoDB project', async () => {
      const projectDir = path.join(tempDir, 'mongo-app')

      await executeGenerator({
        projectName: 'mongo-app',
        targetDir: projectDir,
        pm: 'bun',
        arch: 'standalone',
        frontend: 'none',
        http: 'fastify',
        db: 'mongodb',
        orm: 'mongoose',
        auth: 'better-auth',
        docs: 'scalar',
        validation: 'zod',
        git: false,
        addons: [],
        install: false,
      })

      const meta = await loadProjectMeta(projectDir)
      const names = normalizeResourceNames('item')

      await generateResource(meta, names)

      // Schema
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/database/schemas/item.schema.ts'),
        ),
      ).toBe(true)
      const schema = await fs.readFile(
        path.join(projectDir, 'src/database/schemas/item.schema.ts'),
        'utf8',
      )
      expect(schema).toContain('@Schema({ timestamps: true })')
      expect(schema).toContain('export class Item')
      expect(schema).toContain(
        'export const ItemSchema = SchemaFactory.createForClass(Item)',
      )

      // Service with InjectModel
      const service = await fs.readFile(
        path.join(projectDir, 'src/items/items.service.ts'),
        'utf8',
      )
      expect(service).toContain('@InjectModel(Item.name)')
      expect(service).toContain('private readonly model: Model<ItemDocument>')

      // Module with MongooseModule.forFeature
      const moduleContent = await fs.readFile(
        path.join(projectDir, 'src/items/items.module.ts'),
        'utf8',
      )
      expect(moduleContent).toContain(
        'MongooseModule.forFeature([{ name: Item.name, schema: ItemSchema }])',
      )
    })
  })
})
