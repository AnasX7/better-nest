import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DrizzleModule } from '@nestjs/drizzle'
import { drizzle } from 'drizzle-orm/node-postgres'

import type { Env } from '../config/env.validation.js'
import * as schema from './schema/index.js'

@Module({
  imports: [
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<{ env: Env }, true>) => ({
        drizzle,
        schema,
        connection: {
          connectionString: config.get('env', { infer: true }).DATABASE_URL,
          connectionTimeoutMillis: 1500,
          query_timeout: 2000,
        },
      }),
    }),
  ],
})
export class DatabaseModule {}
