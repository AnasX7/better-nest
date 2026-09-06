import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'
import { addDependencies } from '../transforms/package-json'

const classValidatorCreatePostDto = `import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class CreatePostDto {
  @IsString()
  @MinLength(3, { message: 'Title must be at least 3 characters' })
  @MaxLength(200)
  title!: string

  @IsString()
  @IsOptional()
  content?: string
}
`

const classValidatorUpdatePostDto = `import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class UpdatePostDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  @IsOptional()
  title?: string

  @IsString()
  @IsOptional()
  content?: string
}
`

const classValidatorContractsPosts = `import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class CreatePostDto {
  @IsString()
  @MinLength(3, { message: 'Title must be at least 3 characters' })
  @MaxLength(200)
  title!: string

  @IsString()
  @IsOptional()
  content?: string
}

export class UpdatePostDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  @IsOptional()
  title?: string

  @IsString()
  @IsOptional()
  content?: string
}

export interface PostAuthor {
  id: string
  name: string
  email: string
  image: string | null
}

export interface PostResponse {
  id: string
  title: string
  content: string | null
  userId: string
  createdAt: string | Date
  updatedAt: string | Date
  author?: PostAuthor | null
}
`

export const validationRecipe: Recipe = {
  id: 'validation',
  name: 'Validation Library',
  async apply(config: ProjectConfig) {
    if (config.validation !== 'class-validator') {
      return
    }

    if (config.arch === 'monorepo') {
      await applyMonorepoClassValidator(config.targetDir)
    } else {
      await applyStandaloneClassValidator(config.targetDir)
    }
  },
}

async function applyStandaloneClassValidator(targetDir: string) {
  // 1. Add class-validator & class-transformer to package.json
  const pkgPath = path.join(targetDir, 'package.json')
  if (await fs.pathExists(pkgPath)) {
    await addDependencies(pkgPath, {
      'class-validator': '^0.14.1',
      'class-transformer': '^0.5.1',
    })
  }

  // 2. Update DTOs in src/posts/dto
  const createDtoPath = path.join(targetDir, 'src/posts/dto/create-post.dto.ts')
  if (await fs.pathExists(path.dirname(createDtoPath))) {
    await fs.writeFile(createDtoPath, classValidatorCreatePostDto, 'utf8')
  }

  const updateDtoPath = path.join(targetDir, 'src/posts/dto/update-post.dto.ts')
  if (await fs.pathExists(path.dirname(updateDtoPath))) {
    await fs.writeFile(updateDtoPath, classValidatorUpdatePostDto, 'utf8')
  }

  // 3. Update src/posts/posts.controller.ts if it exists
  const postsControllerPath = path.join(
    targetDir,
    'src/posts/posts.controller.ts',
  )
  if (await fs.pathExists(postsControllerPath)) {
    let content = await fs.readFile(postsControllerPath, 'utf8')

    // Clean DTO imports
    content = content.replace(
      /import\s*\{\s*createPostSchema,\s*(?:type\s+)?CreatePostDto\s*\}\s*from\s*'\.\/dto\/create-post\.dto'/,
      "import { CreatePostDto } from './dto/create-post.dto'",
    )
    content = content.replace(
      /import\s*\{\s*updatePostSchema,\s*(?:type\s+)?UpdatePostDto\s*\}\s*from\s*'\.\/dto\/update-post\.dto'/,
      "import { UpdatePostDto } from './dto/update-post.dto'",
    )

    // Remove schema validation config from @Body decorators
    content = content.replace(
      /@Body\(\{\s*schema:\s*createPostSchema\s*\}\)/g,
      '@Body()',
    )
    content = content.replace(
      /@Body\(\{\s*schema:\s*updatePostSchema\s*\}\)/g,
      '@Body()',
    )

    await fs.writeFile(postsControllerPath, content, 'utf8')
  }
}

async function applyMonorepoClassValidator(targetDir: string) {
  const serverDir = path.join(targetDir, 'apps/server')
  const contractsDir = path.join(targetDir, 'packages/contracts')

  // 1. Add class-validator & class-transformer to apps/server/package.json
  const serverPkgPath = path.join(serverDir, 'package.json')
  if (await fs.pathExists(serverPkgPath)) {
    await addDependencies(serverPkgPath, {
      'class-validator': '^0.14.1',
      'class-transformer': '^0.5.1',
    })
  }

  // 2. Add class-validator to packages/contracts/package.json
  const contractsPkgPath = path.join(contractsDir, 'package.json')
  if (await fs.pathExists(contractsPkgPath)) {
    await addDependencies(contractsPkgPath, {
      'class-validator': '^0.14.1',
      'class-transformer': '^0.5.1',
    })
  }

  // 3. Update packages/contracts/src/posts.ts
  const contractsPostsPath = path.join(contractsDir, 'src/posts.ts')
  if (await fs.pathExists(contractsPostsPath)) {
    await fs.writeFile(contractsPostsPath, classValidatorContractsPosts, 'utf8')
  }

  // 4. Update apps/server/src/posts/posts.controller.ts if it exists
  const postsControllerPath = path.join(
    serverDir,
    'src/posts/posts.controller.ts',
  )
  if (await fs.pathExists(postsControllerPath)) {
    let content = await fs.readFile(postsControllerPath, 'utf8')

    // Clean DTO imports from @repo/contracts
    content = content.replace(/createPostSchema,\s*/g, '')
    content = content.replace(/updatePostSchema,\s*/g, '')
    content = content.replace(/type CreatePostDto/g, 'CreatePostDto')
    content = content.replace(/type UpdatePostDto/g, 'UpdatePostDto')

    // Remove schema validation config from @Body decorators
    content = content.replace(
      /@Body\(\{\s*schema:\s*createPostSchema\s*\}\)/g,
      '@Body()',
    )
    content = content.replace(
      /@Body\(\{\s*schema:\s*updatePostSchema\s*\}\)/g,
      '@Body()',
    )

    await fs.writeFile(postsControllerPath, content, 'utf8')
  }
}
