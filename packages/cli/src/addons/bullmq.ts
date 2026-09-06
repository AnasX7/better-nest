import path from 'path'
import fs from 'fs-extra'
import { addDependencies } from '../generator/transforms/package-json'
import type { Addon, AddonContext } from './types'

export const bullmqAddon: Addon = {
  id: 'bullmq',
  label: 'BullMQ (Redis Background Queues)',
  hint: 'Production queue & background job processing with @nestjs/bullmq and Redis',
  default: false,
  async setup(ctx: AddonContext) {
    const isEnabled = ctx.selectedAddons.includes('bullmq')

    if (!isEnabled) {
      // Clean up jobs directory if unselected
      const jobsDir =
        ctx.arch === 'standalone'
          ? path.join(ctx.targetDir, 'src/jobs')
          : path.join(ctx.targetDir, 'apps/server/src/jobs')
      if (await fs.pathExists(jobsDir)) {
        await fs.remove(jobsDir)
      }
      return
    }

    if (ctx.arch === 'standalone') {
      await setupStandaloneBullmq(ctx)
    } else {
      await setupMonorepoBullmq(ctx)
    }
  },
}

const sampleProcessorCode = `import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import type { Job } from 'bullmq'

@Processor('default')
export class SampleQueueProcessor extends WorkerHost {
  private readonly logger = new Logger(SampleQueueProcessor.name)

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.log(
      \`Processing job \${job.id} of type '\${job.name}' with data: \${JSON.stringify(job.data)}\`,
    )
    return { success: true }
  }
}
`

const standaloneJobsModuleCode = `import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { AppConfigModule } from '@/config/config.module'
import { AppConfigService } from '@/config/config.service'
import { SampleQueueProcessor } from './sample.processor'

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        connection: {
          host: config.get('REDIS_HOST') || 'localhost',
          port: Number(config.get('REDIS_PORT') || 6379),
        },
      }),
    }),
    BullModule.registerQueue({
      name: 'default',
    }),
  ],
  providers: [SampleQueueProcessor],
  exports: [BullModule],
})
export class JobsModule {}
`

const monorepoJobsModuleCode = `import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { ConfigModule } from '@/config/config.module'
import { ConfigService } from '@/config/config.service'
import { SampleQueueProcessor } from './sample.processor'

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get('REDIS_HOST') || 'localhost',
          port: Number(config.get('REDIS_PORT') || 6379),
        },
      }),
    }),
    BullModule.registerQueue({
      name: 'default',
    }),
  ],
  providers: [SampleQueueProcessor],
  exports: [BullModule],
})
export class JobsModule {}
`

async function setupStandaloneBullmq(ctx: AddonContext) {
  const pkgPath = path.join(ctx.targetDir, 'package.json')
  await addDependencies(pkgPath, {
    '@nestjs/bullmq': '^11.0.4',
    bullmq: '^5.41.6',
    ioredis: '^5.6.1',
  })

  // Create src/jobs
  const jobsDir = path.join(ctx.targetDir, 'src/jobs')
  await fs.ensureDir(jobsDir)
  await fs.writeFile(
    path.join(jobsDir, 'sample.processor.ts'),
    sampleProcessorCode,
    'utf8',
  )
  await fs.writeFile(
    path.join(jobsDir, 'jobs.module.ts'),
    standaloneJobsModuleCode,
    'utf8',
  )

  // Register JobsModule in src/app.module.ts
  const appModulePath = path.join(ctx.targetDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    if (!content.includes('JobsModule')) {
      content = `import { JobsModule } from './jobs/jobs.module'\n${content}`
      content = content.replace(/imports:\s*\[/, 'imports: [\n    JobsModule,')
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
      if (!envContent.includes('REDIS_HOST')) {
        envContent +=
          '\n# Redis & BullMQ\nREDIS_HOST=localhost\nREDIS_PORT=6379\n'
        await fs.writeFile(envFile, envContent, 'utf8')
      }
    }
  }

  // Update src/config/env.ts
  const envTsPath = path.join(ctx.targetDir, 'src/config/env.ts')
  if (await fs.pathExists(envTsPath)) {
    let content = await fs.readFile(envTsPath, 'utf8')
    if (!content.includes('REDIS_HOST')) {
      const redisSchema = `    REDIS_HOST: z.string().default('localhost'),\n    REDIS_PORT: z.coerce.number().default(6379),\n`
      content = content.replace(/server:\s*\{/, `server: {\n${redisSchema}`)
      await fs.writeFile(envTsPath, content, 'utf8')
    }
  }
}

async function setupMonorepoBullmq(ctx: AddonContext) {
  const serverDir = path.join(ctx.targetDir, 'apps/server')
  const pkgPath = path.join(serverDir, 'package.json')
  await addDependencies(pkgPath, {
    '@nestjs/bullmq': '^11.0.4',
    bullmq: '^5.41.6',
    ioredis: '^5.6.1',
  })

  // Create apps/server/src/jobs
  const jobsDir = path.join(serverDir, 'src/jobs')
  await fs.ensureDir(jobsDir)
  await fs.writeFile(
    path.join(jobsDir, 'sample.processor.ts'),
    sampleProcessorCode,
    'utf8',
  )
  await fs.writeFile(
    path.join(jobsDir, 'jobs.module.ts'),
    monorepoJobsModuleCode,
    'utf8',
  )

  // Register JobsModule in apps/server/src/app.module.ts
  const appModulePath = path.join(serverDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    if (!content.includes('JobsModule')) {
      content = `import { JobsModule } from './jobs/jobs.module'\n${content}`
      content = content.replace(/imports:\s*\[/, 'imports: [\n    JobsModule,')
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
      if (!envContent.includes('REDIS_HOST')) {
        envContent +=
          '\n# Redis & BullMQ\nREDIS_HOST=localhost\nREDIS_PORT=6379\n'
        await fs.writeFile(envFile, envContent, 'utf8')
      }
    }
  }
}
