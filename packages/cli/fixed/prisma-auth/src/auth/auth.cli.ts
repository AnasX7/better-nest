import { createAuth } from './auth.js'
import { readCliEnv } from '../config/env.cli.js'
import { PrismaClient } from '../database/generated/client.js'
import { PrismaPg } from '@prisma/adapter-pg'
const env = readCliEnv()
export const auth = createAuth(
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  }),
  env,
)
