## Better Auth with Prisma ORM 7

Type the database parameter of createAuth with PrismaClient from src/database/generated/client.js. In createAuth pass the generated Prisma client to prismaAdapter(db, { provider: 'postgresql' }) from better-auth/adapters/prisma. For src/auth/auth.cli.ts use the same factory, readCliEnv() and a lazy client with the PostgreSQL driver adapter. Constructing the client for generation must work offline.

Keep the generated auth models in prisma/models/auth.prisma, separate from schema.prisma and application models. Implement auth:generate by invoking the locked auth generate --config src/auth/auth.cli.ts --output <file> --yes on an existing empty temporary .prisma file outside the prisma/ schema directory. This yields only the generated models. Replace auth.prisma on success and clean up the temporary file. Generate an initial Prisma client before loading auth.cli.ts, generate the auth models, run `prisma format --config prisma7.config.ts` inside auth:generate to normalize auth.prisma, then rerun db:generate for the complete schema. Commit the models and the resulting SQL migration.

Register the database provider with the community Nest integration in src/auth/auth.module.ts:

```ts
BetterAuthModule.forRootAsync({
  imports: [DatabaseModule],
  inject: [PrismaService, ConfigService],
  useFactory: (
    prisma: PrismaService,
    config: ConfigService<{ env: Env }, true>,
  ) => {
    const env = config.get('env', { infer: true })
    return { auth: createAuth(prisma, env) }
  },
})
```
