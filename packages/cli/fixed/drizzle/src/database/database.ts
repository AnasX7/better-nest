import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
} from '@nestjs/common'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { ConfigService } from '@nestjs/config'

import type { Env } from '../config/env.validation.js'
import * as schema from './schema/index.js'

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly pool: Pool

  readonly db: ReturnType<typeof drizzle<typeof schema>>

  constructor(
    @Inject(ConfigService) config: ConfigService<{ env: Env }, true>,
  ) {
    this.pool = new Pool({
      connectionString: config.get('env', { infer: true }).DATABASE_URL,
      connectionTimeoutMillis: 1500,
      query_timeout: 2000,
    })
    this.db = drizzle(this.pool, { schema })

    this.pool.on('error', (error: Error) =>
      Logger.warn(error.message, 'PostgreSQL'),
    )
  }

  async checkReadiness(): Promise<void> {
    await this.pool.query('select 1')
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end()
  }
}
