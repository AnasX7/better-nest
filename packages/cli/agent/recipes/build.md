## Extend the official Nest workspace

Better Nest ran the stable Nest CLI with its standard ESM starter, tests and official Nest skills. Open the existing files and the confirmed handoff beside BUILD.md. Preserve the scaffold, the chosen package manager and Git setting. Adapt the upstream unit and end-to-end tests to the selected HTTP adapter. Keep working test, test:e2e, lint, format, format:check, build, start:dev and start:prod scripts. Apply the confirmed request-validation choice to the API.

Use the choices saved beside BUILD.md throughout the build. Remove starter dependencies for HTTP adapters you replaced. Keep only the selected workspace layout, lockfile, integration packages, settings and routes. Local Docker instructions for the database are independent of application add-ons.

In src/main.ts preserve the ESM starter’s named `async function bootstrap()` for every HTTP adapter. Create the Nest application with the selected adapter inside that function, apply the selected startup options there, and await app.listen there. End the file with a single `await bootstrap()` call. Keep src/app.module.ts for feature composition. Keep the public GET / example in src/app.controller.ts. Group health behavior and tests in src/health/health.module.ts, health.controller.ts and health.controller.spec.ts. Generate new Nest modules and controllers with the installed Nest CLI schematics where applicable and adapt them to the project.

Install `@nestjs/config` and `zod` as direct API runtime dependencies. Confirm the locked ConfigModule accepts a Standard Schema in validationSchema. In src/config/env.validation.ts export one Zod schema named envSchema and infer the output type with `export type Env = z.infer<typeof envSchema>`. Validate only the selected keys and strip unrelated variables. The schema must be safe to import without reading files or process.env.

Use this standalone schema in src/config/env.validation.ts:

```ts
import { z } from 'zod'

export const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  PORT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().min(1).max(65535).default(3000),
  ),
})

export type Env = z.infer<typeof envSchema>
```

For full-stack normalize the input inside the schema using z.preprocess so PORT comes from API_PORT ?? PORT before port validation, with a default of 3001. Keep API_PORT out of the parsed output. Add integration-specific fields to the same object only when selected.

Register ConfigModule once in AppModule. Wrap the schema’s parsed result under the `env` key for Nest consumers:

```ts
ConfigModule.forRoot({
  isGlobal: true,
  validationSchema: envSchema.transform((env) => ({ env })),
})
```

Nest loads the optional API .env with injected process variables taking precedence. Inside bootstrap(), after NestFactory.create and any selected HTTP setup, read the validated port and start listening:

```ts
const config = app.get<ConfigService<{ env: Env }, true>>(ConfigService)
const env = config.get('env', { infer: true })
await app.listen(env.PORT, '0.0.0.0')
```

In src/config/env.cli.ts export `readCliEnv(): Env` for commands that run outside Nest. Inside this function load the optional .env from the API working directory using Node's loadEnvFile when the file exists, then return `envSchema.parse(process.env)`. Preserve injected variables and surface read or validation errors. Standalone tools import this helper directly.

Resolve the selected runtime and generator versions against the official packages’ engines and peers. Reuse the version-specific guidance below when the locked versions match. Consult the linked upstream sources for changed versions, missing guidance or conflicting evidence. Record the resolved versions and sources once. Ask before changing a confirmed stack choice.

Group dependency edits across the selected workspaces before installing. For an installed project, perform the development install at the root, initialize the local environment, and generate the selected schemas and migration files. Use the final verifier for the clean install, dependency tree, regeneration checks, lint, format check, build, tests, migration application and HTTP smoke tests. Run individual checks during implementation when needed to diagnose a specific failure.

Provide .env.example with every required setting. Add and run an idempotent env:init command that creates a gitignored .env and generates a fresh dev-only secret when auth is selected. Preserve existing local settings when rerun. Make local startup, CLI generation and migrations all load that file and respect explicit environment overrides. Keep the generated root README.md quickstart in sync with the implementation and document how to provision local PostgreSQL using Docker or connect to an existing database. For standalone setups default to port 3000. Keep the secret stable across restarts.

For install=false resolve the selected lockfile using the manager’s lockfile-only install with scripts disabled, use temporary tool installations for code generation, leave project dependencies uninstalled, and report runtime checks pending. Follow the final setup step in BUILD.md and fix failures before reporting completion. Report the start command and actual results.

Use the MCP connection details listed in this handoff for the selected client.
