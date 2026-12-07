import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'

import { envSchema, type Env } from './env.validation.js'

export function readCliEnv(): Env {
  if (existsSync('.env')) loadEnvFile('.env')
  return envSchema.parse(process.env)
}
