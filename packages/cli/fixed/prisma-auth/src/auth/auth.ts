import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import type { PrismaClient } from '../database/generated/client.js'
import type { Env } from '../config/env.validation.js'
export function createAuth(prisma: PrismaClient, env: Env) {
  return betterAuth({
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    emailAndPassword: { enabled: true },
  })
}
