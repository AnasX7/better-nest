import { defineConfig } from 'prisma/config'

import { readCliEnv } from './src/config/env.cli.js'

export default defineConfig({
  schema: 'prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: readCliEnv().DATABASE_URL },
})
