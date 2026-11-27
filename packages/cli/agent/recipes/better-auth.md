## Better Auth sessions

Use the official Better Auth documentation MCP and skills listed on the AI resources page when available. Its documentation is the fallback. Follow the Nest integration and Drizzle adapter instructions for the resolved versions. Check the Nest integration package's own peers and Fastify support before adopting it.

Mount email/password sign-up and sign-in under /api/auth, reuse the app's database provider, and include generated auth tables in the Drizzle migrations. Read BETTER_AUTH_URL and BETTER_AUTH_SECRET from the environment. Implement GET /me through session validation. Return 401 for an anonymous request and a JSON object with the signed-in user's email for an authenticated request.

Better Auth documents @thallesp/nestjs-better-auth as a community integration with beta Fastify support. Read the integration guide and the adapter maintainer's instructions for the installed version. Configure body parsing and sessions as documented, and keep the health route public.

Check the init command's supported frameworks and databases before using it. For NestJS and PostgreSQL the documented integration path uses the Nest adapter and the schema generator. Use Better Auth's official auth CLI as a locked development dependency compatible with the runtime. Add auth:generate to run its generate command with the project's actual auth config, --output src/database/auth.schema.ts and --yes. Run it to create the schema. Keep application-owned tables in separate files. A fresh checkout must be able to repeat the command without a live service or interactive prompts. Include the generated file unmodified and import it into the runtime Drizzle adapter.
