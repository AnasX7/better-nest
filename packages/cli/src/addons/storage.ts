import path from 'path'
import fs from 'fs-extra'
import { addDependencies } from '../generator/transforms/package-json'
import type { Addon, AddonContext } from './types'

export const storageAddon: Addon = {
  id: 'storage',
  label: 'Cloud Storage (S3 / R2 / MinIO)',
  hint: 'S3-compatible object storage service powered by @aws-sdk/client-s3',
  default: false,
  async setup(ctx: AddonContext) {
    const isEnabled = ctx.selectedAddons.includes('storage')

    if (!isEnabled) {
      const storageDir =
        ctx.arch === 'standalone'
          ? path.join(ctx.targetDir, 'src/storage')
          : path.join(ctx.targetDir, 'apps/server/src/storage')
      if (await fs.pathExists(storageDir)) {
        await fs.remove(storageDir)
      }
      return
    }

    if (ctx.arch === 'standalone') {
      await setupStandaloneStorage(ctx)
    } else {
      await setupMonorepoStorage(ctx)
    }
  },
}

const standaloneStorageServiceCode = `import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Injectable, Logger } from '@nestjs/common'
import { AppConfigService } from '@/config/config.service'

export interface UploadResult {
  key: string
  bucket: string
  url: string
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name)
  private readonly s3: S3Client
  private readonly bucket: string
  private readonly endpoint?: string

  constructor(private readonly config: AppConfigService) {
    const region = this.config.get('S3_REGION') || 'us-east-1'
    const endpoint = this.config.get('S3_ENDPOINT') || undefined
    const accessKeyId = this.config.get('S3_ACCESS_KEY_ID') || 'minioadmin'
    const secretAccessKey =
      this.config.get('S3_SECRET_ACCESS_KEY') || 'minioadmin'
    const forcePathStyle =
      String(this.config.get('S3_FORCE_PATH_STYLE')) === 'true'

    this.bucket = this.config.get('S3_BUCKET') || 'better-nest'
    this.endpoint = endpoint

    this.s3 = new S3Client({
      region,
      endpoint,
      forcePathStyle,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    })
  }

  /**
   * Upload an object directly to the S3 bucket
   */
  async upload(
    key: string,
    body: Buffer | Uint8Array | string,
    contentType?: string,
  ): Promise<UploadResult> {
    this.logger.log(\`Uploading object to bucket '\${this.bucket}': \${key}\`)

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: typeof body === 'string' ? Buffer.from(body) : body,
      ContentType: contentType,
    })

    await this.s3.send(command)

    const url = this.endpoint
      ? \`\${this.endpoint}/\${this.bucket}/\${key}\`
      : \`https://\${this.bucket}.s3.amazonaws.com/\${key}\`

    return {
      key,
      bucket: this.bucket,
      url,
    }
  }

  /**
   * Generate a pre-signed URL for direct client PUT upload
   */
  async getPresignedUploadUrl(
    key: string,
    contentType?: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    })

    return getSignedUrl(this.s3, command, { expiresIn })
  }

  /**
   * Generate a pre-signed URL for reading/downloading a private object
   */
  async getPresignedDownloadUrl(
    key: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    })

    return getSignedUrl(this.s3, command, { expiresIn })
  }

  /**
   * Delete an object from the S3 bucket
   */
  async delete(key: string): Promise<void> {
    this.logger.log(\`Deleting object from bucket '\${this.bucket}': \${key}\`)

    const command = new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: key,
    })

    await this.s3.send(command)
  }
}
`

const monorepoStorageServiceCode = `import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@/config/config.service'

export interface UploadResult {
  key: string
  bucket: string
  url: string
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name)
  private readonly s3: S3Client
  private readonly bucket: string
  private readonly endpoint?: string

  constructor(private readonly config: ConfigService) {
    const region = this.config.get('S3_REGION') || 'us-east-1'
    const endpoint = this.config.get('S3_ENDPOINT') || undefined
    const accessKeyId = this.config.get('S3_ACCESS_KEY_ID') || 'minioadmin'
    const secretAccessKey =
      this.config.get('S3_SECRET_ACCESS_KEY') || 'minioadmin'
    const forcePathStyle =
      String(this.config.get('S3_FORCE_PATH_STYLE')) === 'true'

    this.bucket = this.config.get('S3_BUCKET') || 'better-nest'
    this.endpoint = endpoint

    this.s3 = new S3Client({
      region,
      endpoint,
      forcePathStyle,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    })
  }

  /**
   * Upload an object directly to the S3 bucket
   */
  async upload(
    key: string,
    body: Buffer | Uint8Array | string,
    contentType?: string,
  ): Promise<UploadResult> {
    this.logger.log(\`Uploading object to bucket '\${this.bucket}': \${key}\`)

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: typeof body === 'string' ? Buffer.from(body) : body,
      ContentType: contentType,
    })

    await this.s3.send(command)

    const url = this.endpoint
      ? \`\${this.endpoint}/\${this.bucket}/\${key}\`
      : \`https://\${this.bucket}.s3.amazonaws.com/\${key}\`

    return {
      key,
      bucket: this.bucket,
      url,
    }
  }

  /**
   * Generate a pre-signed URL for direct client PUT upload
   */
  async getPresignedUploadUrl(
    key: string,
    contentType?: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    })

    return getSignedUrl(this.s3, command, { expiresIn })
  }

  /**
   * Generate a pre-signed URL for reading/downloading a private object
   */
  async getPresignedDownloadUrl(
    key: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    })

    return getSignedUrl(this.s3, command, { expiresIn })
  }

  /**
   * Delete an object from the S3 bucket
   */
  async delete(key: string): Promise<void> {
    this.logger.log(\`Deleting object from bucket '\${this.bucket}': \${key}\`)

    const command = new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: key,
    })

    await this.s3.send(command)
  }
}
`

const standaloneStorageModuleCode = `import { Global, Module } from '@nestjs/common'
import { AppConfigModule } from '@/config/config.module'
import { StorageService } from './storage.service'

@Global()
@Module({
  imports: [AppConfigModule],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
`

const monorepoStorageModuleCode = `import { Global, Module } from '@nestjs/common'
import { ConfigModule } from '@/config/config.module'
import { StorageService } from './storage.service'

@Global()
@Module({
  imports: [ConfigModule],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
`

async function setupStandaloneStorage(ctx: AddonContext) {
  const pkgPath = path.join(ctx.targetDir, 'package.json')
  await addDependencies(pkgPath, {
    '@aws-sdk/client-s3': '^3.750.0',
    '@aws-sdk/s3-request-presigner': '^3.750.0',
  })

  // Create src/storage
  const storageDir = path.join(ctx.targetDir, 'src/storage')
  await fs.ensureDir(storageDir)
  await fs.writeFile(
    path.join(storageDir, 'storage.service.ts'),
    standaloneStorageServiceCode,
    'utf8',
  )
  await fs.writeFile(
    path.join(storageDir, 'storage.module.ts'),
    standaloneStorageModuleCode,
    'utf8',
  )

  // Register StorageModule in src/app.module.ts
  const appModulePath = path.join(ctx.targetDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    if (!content.includes('StorageModule')) {
      content = `import { StorageModule } from './storage/storage.module'\n${content}`
      content = content.replace(
        /imports:\s*\[/,
        'imports: [\n    StorageModule,',
      )
      await fs.writeFile(appModulePath, content, 'utf8')
    }
  }

  // Update .env and .env.example
  const envFiles = [
    path.join(ctx.targetDir, '.env'),
    path.join(ctx.targetDir, '.env.example'),
  ]
  for (const envFile of envFiles) {
    if (await fs.pathExists(envFile)) {
      let envContent = await fs.readFile(envFile, 'utf8')
      if (!envContent.includes('S3_BUCKET')) {
        envContent += `\n# Cloud Storage / S3 (MinIO default for local development)
S3_BUCKET=better-nest
S3_REGION=us-east-1
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY_ID=minioadmin
S3_SECRET_ACCESS_KEY=minioadmin
S3_FORCE_PATH_STYLE=true
`
        await fs.writeFile(envFile, envContent, 'utf8')
      }
    }
  }

  // Update src/config/env.ts
  const envTsPath = path.join(ctx.targetDir, 'src/config/env.ts')
  if (await fs.pathExists(envTsPath)) {
    let content = await fs.readFile(envTsPath, 'utf8')
    if (!content.includes('S3_BUCKET')) {
      const s3Schema = `    S3_BUCKET: z.string().default('better-nest'),\n    S3_REGION: z.string().default('us-east-1'),\n    S3_ENDPOINT: z.string().optional(),\n    S3_ACCESS_KEY_ID: z.string().default('minioadmin'),\n    S3_SECRET_ACCESS_KEY: z.string().default('minioadmin'),\n    S3_FORCE_PATH_STYLE: z.coerce.boolean().default(true),\n`
      content = content.replace(/server:\s*\{/, `server: {\n${s3Schema}`)
      await fs.writeFile(envTsPath, content, 'utf8')
    }
  }
}

async function setupMonorepoStorage(ctx: AddonContext) {
  const serverDir = path.join(ctx.targetDir, 'apps/server')
  const pkgPath = path.join(serverDir, 'package.json')
  await addDependencies(pkgPath, {
    '@aws-sdk/client-s3': '^3.750.0',
    '@aws-sdk/s3-request-presigner': '^3.750.0',
  })

  // Create apps/server/src/storage
  const storageDir = path.join(serverDir, 'src/storage')
  await fs.ensureDir(storageDir)
  await fs.writeFile(
    path.join(storageDir, 'storage.service.ts'),
    monorepoStorageServiceCode,
    'utf8',
  )
  await fs.writeFile(
    path.join(storageDir, 'storage.module.ts'),
    monorepoStorageModuleCode,
    'utf8',
  )

  // Register StorageModule in apps/server/src/app.module.ts
  const appModulePath = path.join(serverDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    if (!content.includes('StorageModule')) {
      content = `import { StorageModule } from './storage/storage.module'\n${content}`
      content = content.replace(
        /imports:\s*\[/,
        'imports: [\n    StorageModule,',
      )
      await fs.writeFile(appModulePath, content, 'utf8')
    }
  }

  // Update env files
  const envFiles = [
    path.join(ctx.targetDir, '.env'),
    path.join(ctx.targetDir, '.env.example'),
    path.join(serverDir, '.env'),
    path.join(serverDir, '.env.example'),
  ]
  for (const envFile of envFiles) {
    if (await fs.pathExists(envFile)) {
      let envContent = await fs.readFile(envFile, 'utf8')
      if (!envContent.includes('S3_BUCKET')) {
        envContent += `\n# Cloud Storage / S3 (MinIO default for local development)
S3_BUCKET=better-nest
S3_REGION=us-east-1
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY_ID=minioadmin
S3_SECRET_ACCESS_KEY=minioadmin
S3_FORCE_PATH_STYLE=true
`
        await fs.writeFile(envFile, envContent, 'utf8')
      }
    }
  }
}
