import { existsSync } from 'node:fs'
import { z } from 'zod'

const settings = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
})

export function loadEnv() {
  if (existsSync('.env')) process.loadEnvFile('.env')
  return settings.parse(process.env)
}
