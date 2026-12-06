## Better Auth with Prisma ORM 7

In createAuth pass the generated Prisma client to prismaAdapter(db, { provider: 'postgresql' }) from better-auth/adapters/prisma. For src/auth/auth.cli.ts use the same factory, readCliEnv() and a lazy client with the PostgreSQL driver adapter. Constructing the client for generation must work offline.

Keep the generated auth models in src/database/schema/auth.prisma, separate from schema.prisma and application models. Implement auth:generate by invoking the locked auth generate --config src/auth/auth.cli.ts --output <file> --yes on an existing empty temporary .prisma file. This yields only the generated models. Replace auth.prisma on success and clean up the temporary file. Generate an initial Prisma client before loading auth.cli.ts, generate the auth models, then rerun db:generate for the complete schema. Commit the models and the resulting SQL migration.
