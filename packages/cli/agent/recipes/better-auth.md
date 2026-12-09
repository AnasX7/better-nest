## Better Auth sessions

Check the installed adapter's package exports and peers. For adapter behavior already documented below for the exact release, reuse that decision. Consult the maintainer README at the release tag or published commit for other versions or a mismatch. Use that version's instructions for the selected HTTP adapter’s body parsing, cookies, trusted origins and guards. Use the official Better Auth skills and documentation MCP when available, with the maintainer documentation as fallback. Record the resolved version and source links for any compatibility decision.

In src/auth/auth.ts define `createAuth(db, env: Env)`. Import Env as a type from src/config/env.validation.ts. Add BETTER_AUTH_URL (an HTTP or HTTPS URL) and BETTER_AUTH_SECRET (at least 32 characters) to envSchema in src/config/env.validation.ts. Pass the validated Env into the factory at both entry points. Configure email/password sign-up and sign-in at /api/auth. Use the same factory in src/auth/auth.cli.ts and at runtime.

Follow the [Better Auth options reference](https://better-auth.com/docs/reference/options) when ordering the selected keys in betterAuth({ ... }). For this scaffold the order is `baseURL`, `basePath`, `trustedOrigins`, `secret`, `database`, `emailAndPassword`, `plugins`, `advanced`. Omit unused options.

In src/auth/auth.module.ts register the adapter in the local AuthModule's imports. AppModule imports this local module.

In src/auth/auth.service.ts expose an injectable, fully typed AuthService. With the adapter's generic AuthService, specialize it once in the local feature:

```ts
import { Injectable } from '@nestjs/common'
import { AuthService as BetterAuthService } from '@thallesp/nestjs-better-auth'
import type { createAuth } from './auth.js'

@Injectable()
export class AuthService extends BetterAuthService<
  ReturnType<typeof createAuth>
> {}
```

Register this class in both `providers` and `exports` of the local AuthModule. A consuming feature imports AuthModule and injects the local class with `constructor(private readonly auth: AuthService) {}`. It can call `this.auth.api` or access `this.auth.instance` with the types of the configured plugins. Both must come from the instance registered by forRootAsync. Keep createAuth calls and adapter generics out of consumers.

Place the example GET /api/me on AppController in src/app.controller.ts using the adapter's session decorator. Return 401 to anonymous callers and a JSON object with the signed-in user's email for a valid session. Keep GET /api and GET /health public. Use @Get('me') on the unprefixed controller. The upstream adapter owns /api/auth. Include 'api/auth' and 'api/auth/*path' alongside 'health' in the global prefix exclusions for this selection, so Nest middleware on the auth base and its subpaths receives the original routes. Verify the session cookie at GET /api/me.

Use the official auth CLI as a locked dev dependency compatible with the runtime. The CLI configuration must load without booting Nest or connecting to PostgreSQL. Cover sessions in test/auth.e2e-spec.ts.
