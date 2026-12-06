## Extend the official Nest workspace

Better Nest ran the stable Nest CLI with its standard ESM starter, tests and official Nest skills. Open the existing files and the confirmed handoff beside BUILD.md. Preserve the scaffold, the chosen package manager and Git setting. Adapt the upstream unit and end-to-end tests to the selected HTTP adapter. Keep working npm test, test:e2e, lint, build, start:dev and start:prod scripts. Use Zod for actual request validation.

Use the choices saved beside BUILD.md throughout the build. Remove starter dependencies for HTTP adapters you replaced. Keep only the selected workspace layout, lockfile, integration packages, settings and routes. Local Docker instructions for the database are independent of application add-ons.

Keep src/main.ts for HTTP bootstrap and src/app.module.ts for feature composition. Keep the public GET / example in src/app.controller.ts. Group health behavior and tests in src/health/health.module.ts, health.controller.ts and health.controller.spec.ts. Generate new Nest modules and controllers with the installed Nest CLI schematics where applicable and adapt them to the project.

Install `@nestjs/config` and `@t3-oss/env-core` as direct API runtime dependencies. In src/config/env.validation.ts export a pure `validateEnv(raw: NodeJS.ProcessEnv)` calling T3's createEnv with Zod server validators, explicit runtimeEnvStrict mappings from raw, and emptyStringAsUndefined: true. Export `type Env = ReturnType<typeof validateEnv>`. Parse PORT into an integer from 1 to 65535 and DATABASE_URL into a PostgreSQL URL string. Default PORT to 3000 for standalone. For full-stack map PORT from raw.API_PORT ?? raw.PORT and default to 3001. Include only the keys for this selection. Importing the validator must work without a configured process or a local environment file.

In src/config/env.config.ts register the validated values as a named Nest provider:

```ts
import { registerAs } from '@nestjs/config'
import { validateEnv } from './env.validation.js'

export const envConfig = registerAs('env', () => validateEnv(process.env))
```

Register `ConfigModule.forRoot({ isGlobal: true, load: [envConfig] })` once in AppModule. Let Nest load the optional API .env with existing process variables taking precedence. Resolve the port in main.ts with `app.get<Env>(envConfig.KEY).PORT`. Inject the same token into providers using `@Inject(envConfig.KEY) env: Env`. For isolated Nest tests provide the token explicitly or import the configured root module.

In src/config/env.cli.ts export `readCliEnv()` for commands that run outside Nest. Inside this function load the optional .env from the API working directory using Node's loadEnvFile when the file exists, then return validateEnv(process.env). Preserve injected variables and surface read or validation errors. Both the validator and the CLI helper must be safe to import without side effects.

Consult the listed maintainer documentation for each integration. Inspect published engines and peer ranges and install with npm --engine-strict --strict-peer-deps. Lock compatible versions of the runtime and its generators. Record exact versions, source links and fallbacks. Ask before changing a confirmed stack choice.

Provide .env.example with every required setting. Add and run an idempotent npm run env:init command that creates a gitignored .env and generates a fresh dev-only secret when auth is selected. Preserve existing local settings when rerun. Make local startup, CLI generation and migrations all load that file and respect explicit environment overrides. Keep the generated root README.md quickstart in sync with the implementation and exercise its commands a developer uses from a fresh checkout, including provisioning local PostgreSQL using Docker or connecting to an existing database. For standalone setups default to port 3000. Keep the secret stable across restarts.

For install=false resolve the lockfile with --package-lock-only --ignore-scripts, use temporary tool installations for code generation, leave project dependencies uninstalled, and report runtime checks pending. Otherwise run the supplied verifier and fix failures. Report the start command and actual results.

Use the MCP connection details listed in this handoff for the selected client.
