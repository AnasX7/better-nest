import path from 'path'
import fs from 'fs-extra'
import { addDependencies } from '../generator/transforms/package-json'
import type { Addon, AddonContext } from './types'

export const cacheAddon: Addon = {
  id: 'cache',
  label: 'Cache Manager (@nestjs/cache-manager)',
  hint: 'High-performance in-memory caching with @nestjs/cache-manager',
  default: false,
  async setup(ctx: AddonContext) {
    const isEnabled = ctx.selectedAddons.includes('cache')
    if (!isEnabled) return

    if (ctx.arch === 'standalone') {
      await setupStandaloneCache(ctx)
    } else {
      await setupMonorepoCache(ctx)
    }
  },
}

async function setupStandaloneCache(ctx: AddonContext) {
  const pkgPath = path.join(ctx.targetDir, 'package.json')
  await addDependencies(pkgPath, {
    '@nestjs/cache-manager': '^3.0.1',
    'cache-manager': '^6.4.4',
  })

  const appModulePath = path.join(ctx.targetDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    if (!content.includes('CacheModule')) {
      content = `import { CacheModule } from '@nestjs/cache-manager'\n${content}`
      content = content.replace(
        /imports:\s*\[/,
        'imports: [\n    CacheModule.register({ isGlobal: true, ttl: 60000 }),',
      )
      await fs.writeFile(appModulePath, content, 'utf8')
    }
  }
}

async function setupMonorepoCache(ctx: AddonContext) {
  const serverDir = path.join(ctx.targetDir, 'apps/server')
  const pkgPath = path.join(serverDir, 'package.json')
  await addDependencies(pkgPath, {
    '@nestjs/cache-manager': '^3.0.1',
    'cache-manager': '^6.4.4',
  })

  const appModulePath = path.join(serverDir, 'src/app.module.ts')
  if (await fs.pathExists(appModulePath)) {
    let content = await fs.readFile(appModulePath, 'utf8')
    if (!content.includes('CacheModule')) {
      content = `import { CacheModule } from '@nestjs/cache-manager'\n${content}`
      content = content.replace(
        /imports:\s*\[/,
        'imports: [\n    CacheModule.register({ isGlobal: true, ttl: 60000 }),',
      )
      await fs.writeFile(appModulePath, content, 'utf8')
    }
  }
}
