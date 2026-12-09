## Extend the official Nest workspace

Better Nest ran the stable Nest CLI with its standard ESM starter, tests and official Nest skills. Open the existing files and the confirmed handoff beside BUILD.md. Preserve the scaffold, the chosen package manager and Git setting. Adapt the upstream unit and end-to-end tests to the selected HTTP adapter. Keep working test, test:e2e, lint, format, format:check, build, start:dev and start:prod scripts. Apply the confirmed request-validation choice to the API.

Group package and Node imports first, then a blank line and local imports. Combine value and type imports from the same module when possible, for example `import { envSchema, type Env } from './config/env.validation.js'`. Leave a blank line after the imports and between class members, including after constructors. Keep decorators directly above their declaration. In class-validator DTOs, including the greeting query and Posts DTOs, put each validator on its own line, then the property on the next line. Separate fields with a blank line.

Separate test setup, HTTP requests and assertions with blank lines. Give cookie sessions and each selected Better Auth plugin (bearer, JWT/JWKS, admin, organizations) its own named case or distinct block.

Use the root `format` and `format:check` scripts over `.`, including supported dotfiles, Compose YAML and package-manager configuration. Keep the same coverage in workspace scripts and staged formatting. Explicitly ignore generated clients and routes, migrations, lockfiles, build output, the temporary handoff and vendored skills. After the final generation step, run the selected formatter from the project root, then run the check. A second format run must leave the files identical. Inspect imports, DTOs and method spacing directly because formatters preserve some tightly packed layouts.

Use the choices saved beside BUILD.md throughout the build. Remove starter dependencies for HTTP adapters you replaced. Keep only the selected workspace layout, lockfile, integration packages, settings and routes.

In src/main.ts preserve the ESM starter’s named `async function bootstrap()` for every HTTP adapter. Pass the selected adapter constructor directly as the second argument to NestFactory.create inside that function, apply the selected startup options there, and await app.listen there. End the file with a single `await bootstrap()` call. Keep src/app.module.ts for feature composition. Keep the public GET /api example in src/app.controller.ts. Group health behavior and tests in src/health/health.module.ts, health.controller.ts and health.controller.spec.ts. Generate new Nest modules and controllers with the installed Nest CLI schematics where applicable and adapt them to the project.

Call `app.setGlobalPrefix('api', { exclude: ['health'] })` directly in bootstrap in src/main.ts before setting up OpenAPI. With Better Auth, also exclude its existing api/auth routes so they keep their original path. Return native Nest controller results and exceptions without a response envelope. Read the validated settings in bootstrap with `app.get(ConfigService).getOrThrow<Env>('env')`. Mirror the prefix in the e2e test application. Keep the greeting on GET /api and readiness on GET /health.

Install `@nestjs/config` and `zod` as direct API runtime dependencies. Confirm the locked ConfigModule accepts a Standard Schema in validationSchema. In src/config/env.validation.ts export one Zod schema named envSchema and infer the output type with `export type Env = z.infer<typeof envSchema>`. Validate only the selected keys and strip unrelated variables. The schema must be safe to import without reading files or process.env.

Use this standalone schema in src/config/env.validation.ts:

```ts
import { z } from 'zod'

export const envSchema = z.object({
  PORT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().min(1).max(65535).default({{apiPort}}),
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

After listen resolves in development, log the localhost application URL ending in /api using the configured Pino logger and the actual listening port. Log only the URLs for the selected integrations. Validate NODE_ENV with development as the default.

When standalone database tools are selected, in src/config/env.cli.ts export `readCliEnv(): Env` for commands that run outside Nest. Inside this function load the optional .env from the API working directory using Node's loadEnvFile when the file exists, then return `envSchema.parse(process.env)`. Preserve injected variables and surface read or validation errors. Standalone tools import this helper directly.

Record resolved versions and upstream sources once. Ask before changing a confirmed stack choice. Use targeted checks to diagnose failures during implementation.

Provide .env.example with every required setting. Add and run an idempotent env:init command that creates a gitignored .env and generates a fresh dev-only secret when auth is selected. Preserve existing local settings when rerun. Make local startup and any selected CLI tools load that file and respect explicit environment overrides. Keep the generated root README.md quickstart in sync with the implementation. Use the selected default API port {{apiPort}}. Keep the secret stable across restarts.

For install=false resolve the selected lockfile using the manager’s lockfile-only install with scripts disabled, use temporary tool installations for code generation, leave project dependencies uninstalled, and report runtime checks pending. Follow the final setup step in BUILD.md and fix failures before reporting completion. Report the start command and actual results.

Use the MCP connection details listed in this handoff for the selected client.
