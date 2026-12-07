import { Injectable } from '@nestjs/common'
import { AuthService as BetterAuthService } from '@thallesp/nestjs-better-auth'

import type { createAuth } from './auth.js'

@Injectable()
export class AuthService extends BetterAuthService<
  ReturnType<typeof createAuth>
> {}
