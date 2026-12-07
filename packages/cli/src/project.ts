import path from 'node:path'
import fs from 'fs-extra'
import type { PackageManager } from './utils/pm'
import type {
  Architecture,
  Database,
  ApiDocs,
  Frontend,
  HttpAdapter,
  Orm,
  ValidationLibrary,
} from './generator/types'

export interface ProjectMeta {
  rootPath: string
  serverPath: string
  version?: string
  recipeVersion?: number
  arch: Architecture
  http: HttpAdapter
  db: Database | 'mongodb' | 'sqlite'
  orm: Orm | 'mongoose'
  validation: ValidationLibrary
  api: 'orpc' | 'none'
  auth: 'better-auth' | 'none'
  docs: ApiDocs
  frontend?: Frontend
  pm: PackageManager
  addons: string[]
}

/**
 * Searches upward from startDir for the root of a Better-Nest project
 */
export async function findProjectRoot(
  startDir: string = process.cwd(),
): Promise<string | null> {
  let currentDir = path.resolve(startDir)

  while (true) {
    // 1. Explicit config file
    if (await fs.pathExists(path.join(currentDir, 'better-nest.json'))) {
      return currentDir
    }

    // 2. Monorepo server module
    if (
      await fs.pathExists(
        path.join(currentDir, 'apps/server/src/app.module.ts'),
      )
    ) {
      return currentDir
    }

    // 3. Standalone server module
    if (
      (await fs.pathExists(path.join(currentDir, 'src/app.module.ts'))) &&
      (await fs.pathExists(path.join(currentDir, 'package.json')))
    ) {
      return currentDir
    }

    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      break
    }
    currentDir = parentDir
  }

  return null
}

/**
 * Loads project metadata, either from better-nest.json or by introspecting the codebase
 */
export async function loadProjectMeta(rootPath: string): Promise<ProjectMeta> {
  const configFile = path.join(rootPath, 'better-nest.json')

  // Check if monorepo
  const isMonorepo = await fs.pathExists(
    path.join(rootPath, 'apps/server/src/app.module.ts'),
  )
  const serverPath = isMonorepo ? path.join(rootPath, 'apps/server') : rootPath

  if (await fs.pathExists(configFile)) {
    try {
      const data = await fs.readJson(configFile)
      return {
        ...data,
        rootPath,
        serverPath,
        addons: data.addons || [],
      }
    } catch {
      // Fallback to introspection if JSON is malformed
    }
  }

  // Introspect project
  const serverPkgPath = path.join(serverPath, 'package.json')
  const serverPkg = (await fs.pathExists(serverPkgPath))
    ? await fs.readJson(serverPkgPath)
    : {}

  const allDeps = {
    ...serverPkg.dependencies,
    ...serverPkg.devDependencies,
  }

  // HTTP Adapter
  const http: HttpAdapter = allDeps['@nestjs/platform-node']
    ? 'node'
    : allDeps['@nestjs/platform-express']
      ? 'express'
      : 'fastify'

  // Database & ORM
  let db: ProjectMeta['db'] = 'none'
  let orm: ProjectMeta['orm'] = 'none'

  if (allDeps['@nestjs/mongoose'] || allDeps['mongoose']) {
    db = 'mongodb'
    orm = 'mongoose'
  } else if (allDeps['better-sqlite3']) {
    db = 'sqlite'
    orm = 'drizzle'
  } else if (allDeps['postgres'] || allDeps['pg']) {
    db = 'postgres'
    orm = 'drizzle'
  }

  // Validation
  const validation: ValidationLibrary = allDeps['class-validator']
    ? 'class-validator'
    : 'zod'

  // API
  const api =
    allDeps['@orpc/server'] || allDeps['@orpc/contract'] ? 'orpc' : 'none'

  // Auth
  const auth = allDeps['better-auth'] ? 'better-auth' : 'none'

  // Docs
  const docs: ApiDocs = allDeps['@scalar/nestjs-api-reference']
    ? 'scalar'
    : allDeps['@nestjs/swagger']
      ? 'swagger'
      : 'none'

  // Package Manager
  let pm: PackageManager = 'bun'
  if (await fs.pathExists(path.join(rootPath, 'pnpm-lock.yaml'))) {
    pm = 'pnpm'
  } else if (await fs.pathExists(path.join(rootPath, 'package-lock.json'))) {
    pm = 'npm'
  }

  // Addons
  const addons: string[] = []
  if (await fs.pathExists(path.join(rootPath, 'docker-compose.yml'))) {
    addons.push('docker')
  }
  if (await fs.pathExists(path.join(rootPath, '.husky'))) {
    addons.push('husky')
  }
  if (allDeps['@nestjs/bullmq']) {
    addons.push('bullmq')
  }
  if (allDeps['@nestjs/cache-manager']) {
    addons.push('cache')
  }
  if (allDeps['@aws-sdk/client-s3']) {
    addons.push('storage')
  }

  const meta: ProjectMeta = {
    rootPath,
    serverPath,
    arch: isMonorepo ? 'monorepo' : 'standalone',
    http,
    db,
    orm,
    validation,
    api,
    auth,
    docs,
    pm,
    addons,
  }

  // Persist for future fast lookup
  await saveProjectMeta(rootPath, meta)

  return meta
}

/**
 * Persists project metadata to better-nest.json
 */
export async function saveProjectMeta(
  rootPath: string,
  meta: Partial<ProjectMeta>,
): Promise<void> {
  const configFile = path.join(rootPath, 'better-nest.json')
  let currentData: Record<string, any> = {}

  if (await fs.pathExists(configFile)) {
    try {
      currentData = await fs.readJson(configFile)
    } catch {
      currentData = {}
    }
  }

  const updatedData = {
    ...currentData,
    ...meta,
  }
  updatedData.version = updatedData.version || '0.5.0'
  // Exclude absolute paths from persisted file
  delete updatedData.rootPath
  delete updatedData.serverPath

  await fs.writeJson(configFile, updatedData, { spaces: 2 })
}
