import { drizzle } from 'drizzle-orm/node-postgres'

import { readCliEnv } from '../config/env.cli.js'
import * as schema from '../database/schema/index.js'
import { createAuth } from './auth.js'

export const auth = createAuth(drizzle.mock({ schema }), readCliEnv())
