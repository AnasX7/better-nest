## Extend the official Nest workspace

Better Nest ran the stable Nest CLI with its standard ESM starter, tests and official Nest skills. Open the existing files and the confirmed handoff beside BUILD.md. Preserve the scaffold, the chosen package manager and Git setting. Adapt the upstream unit and end-to-end tests to the selected HTTP adapter. Keep working npm test, test:e2e, lint, build, start:dev and start:prod scripts. Use Zod for actual request validation.

Use the choices saved beside BUILD.md throughout the build. Remove starter dependencies for HTTP adapters you replaced. Keep only the selected workspace layout, lockfile, integration packages, settings and routes. Local Docker instructions for the database are independent of application add-ons.

Keep src/main.ts for HTTP bootstrap and src/app.module.ts for feature composition. Keep the public GET / example in src/app.controller.ts. Group health behavior and tests in src/health/health.module.ts, health.controller.ts and health.controller.spec.ts. Generate new Nest modules and controllers with the installed Nest CLI schematics where applicable and adapt them to the project.

In src/config/env.ts use T3 Env Core (the server-only setup from its official Core guide). Install `@t3-oss/env-core` as a direct runtime dependency of the Nest app. Export a single `env = createEnv(...)` and `type Env = typeof env`. Use Zod validators in `server`, explicitly map the selected keys in `runtimeEnvStrict`, and set `emptyStringAsUndefined: true`. Validate PORT as an integer in 1–65535 and DATABASE_URL as a PostgreSQL URL. Load an optional local .env with Node's loadEnvFile before calling createEnv so injected variables take precedence. Import the validated env in Nest, Drizzle Kit, and any selected integration CLI. Include only variables for the confirmed setup. Keep the API environment module inside the API workspace.

Consult the listed maintainer documentation for each integration. Inspect published engines and peer ranges and install with npm --engine-strict --strict-peer-deps. Lock compatible versions of the runtime and its generators. Record exact versions, source links and fallbacks. Ask before changing a confirmed stack choice.

Provide .env.example with every required setting. Add and run an idempotent npm run env:init command that creates a gitignored .env and generates a fresh dev-only secret when auth is selected. Preserve existing local settings when rerun. Make local startup, CLI generation and migrations all load that file and respect explicit environment overrides. Keep the generated root README.md quickstart in sync with the implementation and exercise its commands a developer uses from a fresh checkout, including provisioning local PostgreSQL using Docker or connecting to an existing database. For standalone setups default to port 3000. Keep the secret stable across restarts.

For install=false resolve the lockfile with --package-lock-only --ignore-scripts, use temporary tool installations for code generation, leave project dependencies uninstalled, and report runtime checks pending. Otherwise run the supplied verifier and fix failures. Report the start command and actual results.

Use the MCP connection details listed in this handoff for the selected client.
