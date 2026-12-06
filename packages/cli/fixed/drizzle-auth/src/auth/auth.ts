import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type { Env } from '../config/env.validation.js'
import * as schema from '../database/schema/index.js'

export function createAuth(db: NodePgDatabase<typeof schema>, env: Env) {
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(env.BETTER_AUTH_URL).origin],
    emailAndPassword: { enabled: true },
    database: drizzleAdapter(db, { provider: 'pg', schema }),
  })
}
