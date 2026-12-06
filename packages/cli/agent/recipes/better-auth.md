## Better Auth sessions

Check the installed adapter's package exports, peers and maintainer README at its release tag or published commit. Use that version's instructions for the selected HTTP adapter’s body parsing, cookies, trusted origins and guards. Use the official Better Auth skills and documentation MCP when available, with the maintainer documentation as fallback. Record the resolved version and source links for any compatibility decision.

In src/auth/auth.ts define `createAuth(db, env: Env)`. Import Env as a type from src/config/env.validation.ts. Add BETTER_AUTH_URL (an HTTP or HTTPS URL) and BETTER_AUTH_SECRET (at least 32 characters) to envSchema in src/config/env.validation.ts. Pass the validated Env into the factory at both entry points. Configure email/password sign-up and sign-in at /api/auth. Use the same factory in src/auth/auth.cli.ts and at runtime.

In src/auth/auth.module.ts register the adapter in the local AuthModule's imports. AppModule imports this local module.

```ts
BetterAuthModule.forRootAsync({
  imports: [DatabaseModule],
  inject: [Database, ConfigService],
  useFactory: (database: Database, config: ConfigService<Env, true>) => {
    const env: Env = {
      PORT: config.get('PORT', { infer: true }),
      DATABASE_URL: config.get('DATABASE_URL', { infer: true }),
      BETTER_AUTH_URL: config.get('BETTER_AUTH_URL', { infer: true }),
      BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', { infer: true }),
    }
    return { auth: createAuth(database.db, env) }
  },
})
```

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

Place the example GET /me on AppController in src/app.controller.ts using the adapter's session decorator. Return 401 to anonymous callers and a JSON object with the signed-in user's email for a valid session. Keep GET / and GET /health public. The upstream adapter owns the authentication endpoints.

Use the official auth CLI as a locked dev dependency compatible with the runtime. Export a CLI-loadable auth instance from src/auth/auth.cli.ts using the same factory with the schema-aware mock Drizzle client and readCliEnv(). CLI configuration must load without booting Nest, opening a database connection or issuing queries. Run auth:generate using auth generate --config src/auth/auth.cli.ts --output src/database/schema/auth.schema.ts --yes. Export the generated schema from src/database/schema/index.ts and use it for the runtime Drizzle adapter. Keep generated code unmodified. Cover sessions in test/auth.e2e-spec.ts.
