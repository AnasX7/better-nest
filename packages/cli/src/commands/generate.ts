import path from 'node:path'
import fs from 'fs-extra'
import pc from 'picocolors'
import { cancel, intro, isCancel, outro, spinner, text } from '@clack/prompts'
import { findProjectRoot, loadProjectMeta, type ProjectMeta } from '../project'
import { normalizeResourceNames, type ResourceNames } from '../utils/naming'

export type SchematicType =
  | 'resource'
  | 'res'
  | 'controller'
  | 'co'
  | 'service'
  | 's'
  | 'module'
  | 'mo'

/**
 * Handles 'better-nest generate <schematic> <name>' command (or 'bn g ...')
 */
export async function handleGenerateCommand(
  schematicArg?: string,
  nameArg?: string,
): Promise<void> {
  intro(pc.bgCyan(pc.black(' better-nest generate ')))

  const rootPath = await findProjectRoot()
  if (!rootPath) {
    cancel(
      'Could not find a Better-Nest project in this directory or its parents.',
    )
    process.exit(1)
  }

  const meta = await loadProjectMeta(rootPath)

  let schematic = schematicArg?.toLowerCase()
  if (!schematic) {
    cancel(
      'Please specify a schematic to generate: resource, controller, service, or module.',
    )
    process.exit(1)
  }

  let name = nameArg
  if (!name) {
    const input = await text({
      message: `What is the name of the ${schematic}?`,
      placeholder: 'product',
      validate: (val) => {
        if (!val || val.trim().length === 0) return 'Name is required'
        if (!/^[a-zA-Z0-9-_]+$/.test(val))
          return 'Name can only contain letters, numbers, hyphens, and underscores'
      },
    })
    if (isCancel(input)) {
      cancel('Operation cancelled.')
      process.exit(0)
    }
    name = input
  }

  const names = normalizeResourceNames(name)
  const s = spinner()
  s.start(`Generating ${schematic} for ${names.singularPascal}...`)

  try {
    switch (schematic) {
      case 'resource':
      case 'res':
        await generateResource(meta, names)
        break
      case 'controller':
      case 'co':
        await generateControllerOnly(meta, names)
        break
      case 'service':
      case 's':
        await generateServiceOnly(meta, names)
        break
      case 'module':
      case 'mo':
        await generateModuleOnly(meta, names)
        break
      default:
        cancel(
          `Unknown schematic "${schematic}". Supported schematics: resource, controller, service, module`,
        )
        process.exit(1)
    }

    s.stop(
      pc.green(
        `Generated ${schematic} "${names.singularPascal}" successfully!`,
      ),
    )
  } catch (err: any) {
    s.stop(pc.red(`Failed to generate ${schematic}: ${err.message}`))
    process.exit(1)
  }

  outro(
    pc.green(
      `✨ ${names.singularPascal} ${schematic} is ready to use in your application!`,
    ),
  )
}

/**
 * Generates a full enterprise resource with DTOs, Schema, Service, Controller, Module, Contract, and Vitest test
 */
export async function generateResource(
  meta: ProjectMeta,
  names: ResourceNames,
): Promise<void> {
  const resourceDir = path.join(meta.serverPath, 'src', names.pluralKebab)
  const dtoDir = path.join(resourceDir, 'dto')
  await fs.ensureDir(dtoDir)

  // 1. DTOs
  if (meta.validation === 'class-validator') {
    const createDto = `import { IsNotEmpty, IsOptional, IsString } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

export class Create${names.singularPascal}Dto {
  @ApiProperty({ description: 'The name of the ${names.singularKebab}' })
  @IsString()
  @IsNotEmpty()
  name: string

  @ApiPropertyOptional({ description: 'The description of the ${names.singularKebab}' })
  @IsString()
  @IsOptional()
  description?: string
}
`
    const updateDto = `import { PartialType } from '@nestjs/swagger'
import { Create${names.singularPascal}Dto } from './create-${names.singularKebab}.dto'

export class Update${names.singularPascal}Dto extends PartialType(Create${names.singularPascal}Dto) {}
`
    await fs.writeFile(
      path.join(dtoDir, `create-${names.singularKebab}.dto.ts`),
      createDto,
      'utf8',
    )
    await fs.writeFile(
      path.join(dtoDir, `update-${names.singularKebab}.dto.ts`),
      updateDto,
      'utf8',
    )
  } else {
    // Zod validation (Default)
    const createDto = `import { z } from 'zod'

export const create${names.singularPascal}Schema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
})

export type Create${names.singularPascal}Dto = z.infer<typeof create${names.singularPascal}Schema>
`
    const updateDto = `import { create${names.singularPascal}Schema } from './create-${names.singularKebab}.dto'

export const update${names.singularPascal}Schema = create${names.singularPascal}Schema.partial()

export type Update${names.singularPascal}Dto = typeof update${names.singularPascal}Schema
`
    await fs.writeFile(
      path.join(dtoDir, `create-${names.singularKebab}.dto.ts`),
      createDto,
      'utf8',
    )
    await fs.writeFile(
      path.join(dtoDir, `update-${names.singularKebab}.dto.ts`),
      updateDto,
      'utf8',
    )
  }

  // 2. Database Schema
  if (meta.db === 'mongodb') {
    const schemasDir = path.join(meta.serverPath, 'src/database/schemas')
    await fs.ensureDir(schemasDir)
    const schemaContent = `import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose'
import { HydratedDocument } from 'mongoose'

export type ${names.singularPascal}Document = HydratedDocument<${names.singularPascal}>

@Schema({ timestamps: true })
export class ${names.singularPascal} {
  @Prop({ required: true })
  name: string

  @Prop()
  description?: string
}

export const ${names.singularPascal}Schema = SchemaFactory.createForClass(${names.singularPascal})
`
    await fs.writeFile(
      path.join(schemasDir, `${names.singularKebab}.schema.ts`),
      schemaContent,
      'utf8',
    )
  } else if (meta.orm === 'drizzle') {
    const schemaBaseDir =
      meta.arch === 'monorepo'
        ? path.join(meta.rootPath, 'packages/db/src/schema')
        : path.join(meta.serverPath, 'src/database/schema')

    await fs.ensureDir(schemaBaseDir)

    const drizzleContent =
      meta.db === 'sqlite'
        ? `import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const ${names.pluralCamel} = sqliteTable('${names.pluralKebab}', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export type ${names.singularPascal} = typeof ${names.pluralCamel}.$inferSelect
export type New${names.singularPascal} = typeof ${names.pluralCamel}.$inferInsert
`
        : `import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const ${names.pluralCamel} = pgTable('${names.pluralKebab}', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export type ${names.singularPascal} = typeof ${names.pluralCamel}.$inferSelect
export type New${names.singularPascal} = typeof ${names.pluralCamel}.$inferInsert
`
    await fs.writeFile(
      path.join(schemaBaseDir, `${names.pluralKebab}.ts`),
      drizzleContent,
      'utf8',
    )

    // Re-export in schema/index.ts
    const schemaIndexPath = path.join(schemaBaseDir, 'index.ts')
    if (await fs.pathExists(schemaIndexPath)) {
      const current = await fs.readFile(schemaIndexPath, 'utf8')
      const exportLine = `export * from './${names.pluralKebab}'`
      if (!current.includes(exportLine)) {
        await fs.writeFile(
          schemaIndexPath,
          `${current.trim()}\n${exportLine}\n`,
          'utf8',
        )
      }
    }
  }

  // 3. Service
  const serviceContent = generateServiceCode(meta, names)
  await fs.writeFile(
    path.join(resourceDir, `${names.pluralKebab}.service.ts`),
    serviceContent,
    'utf8',
  )

  // 4. Controller
  const controllerContent = generateControllerCode(meta, names)
  await fs.writeFile(
    path.join(resourceDir, `${names.pluralKebab}.controller.ts`),
    controllerContent,
    'utf8',
  )

  // 5. Module
  const moduleContent = generateModuleCode(meta, names)
  await fs.writeFile(
    path.join(resourceDir, `${names.pluralKebab}.module.ts`),
    moduleContent,
    'utf8',
  )

  // 6. Vitest Spec
  const specContent = generateSpecCode(meta, names)
  await fs.writeFile(
    path.join(resourceDir, `${names.pluralKebab}.service.spec.ts`),
    specContent,
    'utf8',
  )

  // 7. Auto-register in app.module.ts
  await registerInAppModule(meta.serverPath, names)

  // 8. Shared contract in @repo/contracts (if monorepo)
  if (meta.arch === 'monorepo') {
    await registerContract(meta.rootPath, names)
  }
}

function generateServiceCode(meta: ProjectMeta, names: ResourceNames): string {
  if (meta.db === 'mongodb') {
    return `import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model } from 'mongoose'
import { ${names.singularPascal}, type ${names.singularPascal}Document } from '../database/schemas/${names.singularKebab}.schema'
import type { Create${names.singularPascal}Dto } from './dto/create-${names.singularKebab}.dto'
import type { Update${names.singularPascal}Dto } from './dto/update-${names.singularKebab}.dto'

@Injectable()
export class ${names.pluralPascal}Service {
  constructor(
    @InjectModel(${names.singularPascal}.name)
    private readonly model: Model<${names.singularPascal}Document>,
  ) {}

  async create(createDto: Create${names.singularPascal}Dto) {
    return this.model.create(createDto)
  }

  async findAll() {
    return this.model.find().exec()
  }

  async findOne(id: string) {
    const item = await this.model.findById(id).exec()
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    return item
  }

  async update(id: string, updateDto: Update${names.singularPascal}Dto) {
    const item = await this.model
      .findByIdAndUpdate(id, updateDto, { new: true })
      .exec()
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    return item
  }

  async remove(id: string) {
    const item = await this.model.findByIdAndDelete(id).exec()
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    return { success: true }
  }
}
`
  }

  if (meta.orm === 'drizzle') {
    const schemaImport =
      meta.arch === 'monorepo' ? '@repo/db' : '../database/schema'
    return `import { Injectable, Inject, NotFoundException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { ${names.pluralCamel} } from '${schemaImport}'
import type { Create${names.singularPascal}Dto } from './dto/create-${names.singularKebab}.dto'
import type { Update${names.singularPascal}Dto } from './dto/update-${names.singularKebab}.dto'

@Injectable()
export class ${names.pluralPascal}Service {
  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: any,
  ) {}

  async create(createDto: Create${names.singularPascal}Dto) {
    const [item] = await this.db
      .insert(${names.pluralCamel})
      .values(createDto)
      .returning()
    return item
  }

  async findAll() {
    return this.db.select().from(${names.pluralCamel})
  }

  async findOne(id: string) {
    const [item] = await this.db
      .select()
      .from(${names.pluralCamel})
      .where(eq(${names.pluralCamel}.id, id))
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    return item
  }

  async update(id: string, updateDto: Update${names.singularPascal}Dto) {
    const [item] = await this.db
      .update(${names.pluralCamel})
      .set({ ...updateDto, updatedAt: new Date() })
      .where(eq(${names.pluralCamel}.id, id))
      .returning()
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    return item
  }

  async remove(id: string) {
    const [item] = await this.db
      .delete(${names.pluralCamel})
      .where(eq(${names.pluralCamel}.id, id))
      .returning()
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    return { success: true }
  }
}
`
  }

  // Fallback in-memory
  return `import { Injectable, NotFoundException } from '@nestjs/common'
import type { Create${names.singularPascal}Dto } from './dto/create-${names.singularKebab}.dto'
import type { Update${names.singularPascal}Dto } from './dto/update-${names.singularKebab}.dto'

@Injectable()
export class ${names.pluralPascal}Service {
  private readonly items = new Map<string, any>()

  async create(createDto: Create${names.singularPascal}Dto) {
    const id = Date.now().toString()
    const item = { id, ...createDto, createdAt: new Date(), updatedAt: new Date() }
    this.items.set(id, item)
    return item
  }

  async findAll() {
    return Array.from(this.items.values())
  }

  async findOne(id: string) {
    const item = this.items.get(id)
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    return item
  }

  async update(id: string, updateDto: Update${names.singularPascal}Dto) {
    const item = this.items.get(id)
    if (!item) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    const updated = { ...item, ...updateDto, updatedAt: new Date() }
    this.items.set(id, updated)
    return updated
  }

  async remove(id: string) {
    if (!this.items.has(id)) {
      throw new NotFoundException('${names.singularPascal} #' + id + ' not found')
    }
    this.items.delete(id)
    return { success: true }
  }
}
`
}

function generateControllerCode(
  meta: ProjectMeta,
  names: ResourceNames,
): string {
  return `import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger'
import { ${names.pluralPascal}Service } from './${names.pluralKebab}.service'
import { Create${names.singularPascal}Dto } from './dto/create-${names.singularKebab}.dto'
import { Update${names.singularPascal}Dto } from './dto/update-${names.singularKebab}.dto'

@ApiTags('${names.pluralPascal}')
@Controller('${names.pluralKebab}')
export class ${names.pluralPascal}Controller {
  constructor(private readonly service: ${names.pluralPascal}Service) {}

  @Post()
  @ApiOperation({ summary: 'Create a new ${names.singularKebab}' })
  @ApiResponse({ status: 201, description: 'Created successfully' })
  create(@Body() createDto: Create${names.singularPascal}Dto) {
    return this.service.create(createDto)
  }

  @Get()
  @ApiOperation({ summary: 'List all ${names.pluralKebab}' })
  findAll() {
    return this.service.findAll()
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get ${names.singularKebab} by ID' })
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update ${names.singularKebab} by ID' })
  update(
    @Param('id') id: string,
    @Body() updateDto: Update${names.singularPascal}Dto,
  ) {
    return this.service.update(id, updateDto)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete ${names.singularKebab} by ID' })
  remove(@Param('id') id: string) {
    return this.service.remove(id)
  }
}
`
}

function generateModuleCode(meta: ProjectMeta, names: ResourceNames): string {
  const isMongo = meta.db === 'mongodb'
  const mongoImports = isMongo
    ? `import { MongooseModule } from '@nestjs/mongoose'\nimport { ${names.singularPascal}, ${names.singularPascal}Schema } from '../database/schemas/${names.singularKebab}.schema'\n`
    : ''
  const moduleImports = isMongo
    ? `imports: [MongooseModule.forFeature([{ name: ${names.singularPascal}.name, schema: ${names.singularPascal}Schema }])],\n  `
    : ''

  return `import { Module } from '@nestjs/common'
${mongoImports}import { ${names.pluralPascal}Service } from './${names.pluralKebab}.service'
import { ${names.pluralPascal}Controller } from './${names.pluralKebab}.controller'

@Module({
  ${moduleImports}controllers: [${names.pluralPascal}Controller],
  providers: [${names.pluralPascal}Service],
  exports: [${names.pluralPascal}Service],
})
export class ${names.pluralPascal}Module {}
`
}

function generateSpecCode(meta: ProjectMeta, names: ResourceNames): string {
  const providerMock =
    meta.db === 'mongodb'
      ? `{ provide: '${names.singularPascal}Model', useValue: {} }`
      : `{ provide: 'DATABASE_CONNECTION', useValue: {} }`

  return `import { describe, it, expect, beforeEach } from 'vitest'
import { Test, type TestingModule } from '@nestjs/testing'
import { ${names.pluralPascal}Service } from './${names.pluralKebab}.service'

describe('${names.pluralPascal}Service', () => {
  let service: ${names.pluralPascal}Service

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ${names.pluralPascal}Service,
        ${providerMock},
      ],
    }).compile()

    service = module.get<${names.pluralPascal}Service>(${names.pluralPascal}Service)
  })

  it('should be defined', () => {
    expect(service).toBeDefined()
  })
})
`
}

/**
 * Registers generated module in app.module.ts
 */
async function registerInAppModule(
  serverPath: string,
  names: ResourceNames,
): Promise<void> {
  const appModulePath = path.join(serverPath, 'src/app.module.ts')
  if (!(await fs.pathExists(appModulePath))) return

  let content = await fs.readFile(appModulePath, 'utf8')
  const moduleName = `${names.pluralPascal}Module`
  const importStatement = `import { ${moduleName} } from './${names.pluralKebab}/${names.pluralKebab}.module'`

  if (content.includes(moduleName)) return

  // Add import statement at top
  content = `${importStatement}\n${content}`

  // Add to imports array in @Module
  const importsRegex = /imports:\s*\[([\s\S]*?)\]/
  const match = content.match(importsRegex)
  if (match) {
    const existingImports = match[1].trim()
    const updatedImports = existingImports
      ? `${existingImports},\n    ${moduleName}`
      : `\n    ${moduleName},\n  `
    content = content.replace(importsRegex, `imports: [${updatedImports}]`)
  }

  await fs.writeFile(appModulePath, content, 'utf8')
}

/**
 * Registers shared contract in packages/contracts for monorepos
 */
async function registerContract(
  rootPath: string,
  names: ResourceNames,
): Promise<void> {
  const contractsSrc = path.join(rootPath, 'packages/contracts/src')
  if (!(await fs.pathExists(contractsSrc))) return

  const contractFile = path.join(contractsSrc, `${names.pluralKebab}.ts`)
  const contractContent = `import { oc } from '@orpc/contract'
import { z } from 'zod'

export const ${names.singularCamel}Schema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  createdAt: z.string().or(z.date()),
  updatedAt: z.string().or(z.date()),
})

export const create${names.singularPascal}InputSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
})

export const update${names.singularPascal}InputSchema =
  create${names.singularPascal}InputSchema.partial()

export const ${names.singularCamel}Contract = oc.router({
  list: oc.route({
    method: 'GET',
    path: '/${names.pluralKebab}',
    summary: 'List all ${names.pluralKebab}',
  }),
  get: oc.route({
    method: 'GET',
    path: '/${names.pluralKebab}/{id}',
    summary: 'Get ${names.singularKebab} by ID',
  }),
  create: oc.route({
    method: 'POST',
    path: '/${names.pluralKebab}',
    summary: 'Create a new ${names.singularKebab}',
  }),
})
`
  await fs.writeFile(contractFile, contractContent, 'utf8')

  // Re-export in packages/contracts/src/index.ts
  const indexPath = path.join(contractsSrc, 'index.ts')
  if (await fs.pathExists(indexPath)) {
    const current = await fs.readFile(indexPath, 'utf8')
    const exportLine = `export * from './${names.pluralKebab}'`
    if (!current.includes(exportLine)) {
      await fs.writeFile(
        indexPath,
        `${current.trim()}\n${exportLine}\n`,
        'utf8',
      )
    }
  }
}

async function generateControllerOnly(
  meta: ProjectMeta,
  names: ResourceNames,
): Promise<void> {
  const targetDir = path.join(meta.serverPath, 'src', names.pluralKebab)
  await fs.ensureDir(targetDir)
  const code = generateControllerCode(meta, names)
  await fs.writeFile(
    path.join(targetDir, `${names.pluralKebab}.controller.ts`),
    code,
    'utf8',
  )
}

async function generateServiceOnly(
  meta: ProjectMeta,
  names: ResourceNames,
): Promise<void> {
  const targetDir = path.join(meta.serverPath, 'src', names.pluralKebab)
  await fs.ensureDir(targetDir)
  const code = generateServiceCode(meta, names)
  await fs.writeFile(
    path.join(targetDir, `${names.pluralKebab}.service.ts`),
    code,
    'utf8',
  )
  const spec = generateSpecCode(meta, names)
  await fs.writeFile(
    path.join(targetDir, `${names.pluralKebab}.service.spec.ts`),
    spec,
    'utf8',
  )
}

async function generateModuleOnly(
  meta: ProjectMeta,
  names: ResourceNames,
): Promise<void> {
  const targetDir = path.join(meta.serverPath, 'src', names.pluralKebab)
  await fs.ensureDir(targetDir)
  const code = generateModuleCode(meta, names)
  await fs.writeFile(
    path.join(targetDir, `${names.pluralKebab}.module.ts`),
    code,
    'utf8',
  )
  await registerInAppModule(meta.serverPath, names)
}
