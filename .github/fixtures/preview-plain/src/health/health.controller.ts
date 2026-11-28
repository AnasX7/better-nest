import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common'
import { Database } from '../database/database.js'

@Controller('health')
export class HealthController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get()
  async readiness() {
    try {
      await this.database.checkReadiness()
    } catch {
      throw new ServiceUnavailableException('Database unavailable')
    }
    return { status: 'ok' }
  }
}
