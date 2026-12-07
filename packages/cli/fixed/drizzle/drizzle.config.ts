import { defineConfig } from 'drizzle-kit'

import { readCliEnv } from './src/config/env.cli'

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/*.schema.ts',
  out: './drizzle',
  dbCredentials: { url: readCliEnv().DATABASE_URL },
})
