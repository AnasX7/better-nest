import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from './generated/client.js'
import type { Env } from '../config/env.validation.js'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(
    @Inject(ConfigService) config: ConfigService<{ env: Env }, true>,
  ) {
    const env = config.get('env', { infer: true })
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        connectionTimeoutMillis: 3000,
      }),
    })
  }

  async checkReadiness(): Promise<void> {
    await this.$queryRaw`SELECT 1`
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}
