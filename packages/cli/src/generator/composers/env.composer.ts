import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig } from '../types'
import { modifyDotEnvFile } from '../transforms/dotenv'

export function composeStandaloneEnvContent(config: ProjectConfig): string {
  const hasDb = config.db !== 'none'
  const isSqlite = config.db === 'sqlite'
  const hasAuth = config.auth !== 'none'

  const fields: string[] = [
    "    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),",
    '    PORT: z.coerce.number().default(3000),',
  ]

  if (hasDb) {
    const defaultUrl = isSqlite
      ? "'./sqlite.db'"
      : config.db === 'mongodb'
        ? "'mongodb://localhost:27017/better_nest'"
        : "'postgresql://postgres:postgres@localhost:5432/nest_db'"
    fields.push(`    DATABASE_URL: z.string().min(1).default(${defaultUrl}),`)
    if (!isSqlite && config.db !== 'mongodb') {
      fields.push(
        '    DATABASE_MAX_CONNECTIONS: z.coerce.number().default(10),',
      )
    }
  }

  if (hasAuth) {
    fields.push(
      "    BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters long').default('development-secret-key-at-least-32-chars-long-for-auth'),",
      '    BETTER_AUTH_URL: z.url().optional(),',
    )
  }

  fields.push(
    "    TRUSTED_ORIGINS: z.string().default('http://localhost:3000,http://localhost:5173'),",
    '    COOKIE_DOMAIN: z.string().optional(),',
    '    ENABLE_DOCS: z.coerce.boolean().default(false),',
  )

  return `import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'
import 'dotenv/config'

export const env = createEnv({
  server: {
${fields.join('\n')}
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
})

export type Env = typeof env
`
}

export function composeMonorepoEnvServerContent(config: ProjectConfig): string {
  const hasDb = config.db !== 'none'
  const isSqlite = config.db === 'sqlite'
  const hasAuth = config.auth !== 'none'

  const fields: string[] = [
    "    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),",
    '    PORT: z.coerce.number().default(3001),',
  ]

  if (hasDb) {
    const defaultUrl = isSqlite
      ? "'./sqlite.db'"
      : config.db === 'mongodb'
        ? "'mongodb://localhost:27017/better_nest'"
        : "'postgresql://postgres:postgres@localhost:5432/nest_db'"
    fields.push(`    DATABASE_URL: z.string().min(1).default(${defaultUrl}),`)
    if (!isSqlite && config.db !== 'mongodb') {
      fields.push(
        '    DATABASE_MAX_CONNECTIONS: z.coerce.number().default(10),',
      )
    }
  }

  if (hasAuth) {
    fields.push(
      "    BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters long').default('development-secret-key-at-least-32-chars-long-for-auth'),",
      '    BETTER_AUTH_URL: z.url().optional(),',
    )
  }

  fields.push(
    "    TRUSTED_ORIGINS: z.string().default('http://localhost:3000'),",
    '    COOKIE_DOMAIN: z.string().optional(),',
    '    ENABLE_DOCS: z.coerce.boolean().default(false),',
  )

  return `import 'dotenv/config'
import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'

export const env = createEnv({
  server: {
${fields.join('\n')}
  },
  runtimeEnv: process.env,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
})

export type ServerEnv = typeof env
`
}

export async function writeEnvFiles(
  targetDir: string,
  config: ProjectConfig,
): Promise<void> {
  const isMonorepo = config.arch === 'monorepo'
  const hasDb = config.db !== 'none'
  const isSqlite = config.db === 'sqlite'
  const hasAuth = config.auth !== 'none'

  // 1. Write TypeScript env definitions
  if (isMonorepo) {
    const envServerPath = path.join(targetDir, 'packages/env/src/server.ts')
    if (await fs.pathExists(path.dirname(envServerPath))) {
      await fs.writeFile(
        envServerPath,
        composeMonorepoEnvServerContent(config),
        'utf8',
      )
    }
  } else {
    const envPath = path.join(targetDir, 'src/config/env.ts')
    if (await fs.pathExists(path.dirname(envPath))) {
      await fs.writeFile(envPath, composeStandaloneEnvContent(config), 'utf8')
    }
  }

  // 2. Update .env files
  const toRemove: string[] = []
  const toSet: Record<string, string> = {}

  if (!hasDb) {
    toRemove.push('DATABASE_URL', 'DATABASE_MAX_CONNECTIONS')
  } else if (isSqlite) {
    toSet['DATABASE_URL'] = './sqlite.db'
    toRemove.push('DATABASE_MAX_CONNECTIONS')
  } else if (config.db === 'mongodb') {
    toSet['DATABASE_URL'] = 'mongodb://localhost:27017/better_nest'
    toRemove.push('DATABASE_MAX_CONNECTIONS')
  }

  if (!hasAuth) {
    toRemove.push('BETTER_AUTH_SECRET', 'BETTER_AUTH_URL')
  }

  const envFileLocations = isMonorepo
    ? [
        path.join(targetDir, '.env'),
        path.join(targetDir, '.env.example'),
        path.join(targetDir, 'apps/server/.env'),
        path.join(targetDir, 'apps/server/.env.example'),
      ]
    : [path.join(targetDir, '.env'), path.join(targetDir, '.env.example')]

  for (const file of envFileLocations) {
    await modifyDotEnvFile(file, { set: toSet, remove: toRemove })
  }
}
