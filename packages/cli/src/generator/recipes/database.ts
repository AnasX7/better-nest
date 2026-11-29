import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'
import {
  removeDependencies,
  updatePackageJson,
} from '../transforms/package-json'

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
    }
  },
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
