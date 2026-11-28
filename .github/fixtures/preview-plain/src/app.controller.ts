import { Controller, Get, Inject, Query } from '@nestjs/common'
import { z } from 'zod'
import { AppService } from './app.service.js'

const nameSchema = z.string().trim().min(1).max(80).optional()

@Controller()
export class AppController {
  constructor(@Inject(AppService) private readonly appService: AppService) {}

  @Get()
  getHello(@Query('name', { schema: nameSchema }) name?: string): string {
    return name ? `Hello ${name}!` : this.appService.getHello()
  }
}
