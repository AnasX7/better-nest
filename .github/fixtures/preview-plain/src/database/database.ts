import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import { drizzle } from 'drizzle-orm/node-postgres'
import { sql } from 'drizzle-orm'
import pg from 'pg'
import { loadEnv } from '../config/env.js'
import * as schema from './schema/index.js'

@Injectable()
export class Database implements OnModuleDestroy {
  private readonly pool = new pg.Pool({
    connectionString: loadEnv().DATABASE_URL,
    connectionTimeoutMillis: 1500,
    query_timeout: 2000,
  })
  readonly db = drizzle({ client: this.pool, schema })

  constructor() {
    this.pool.on('error', (error) => {
      Logger.warn(error.message, Database.name)
    })
  }

  async checkReadiness() {
    await this.db.execute(sql`SELECT 1`)
  }

  async onModuleDestroy() {
    await this.pool.end()
  }
}
