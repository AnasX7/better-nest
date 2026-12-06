## Better Auth with Drizzle

Export a CLI-loadable auth instance from src/auth/auth.cli.ts using the same factory with the schema-aware mock Drizzle client and readCliEnv(). CLI configuration must load without booting Nest, opening a database connection or issuing queries. Run auth:generate using auth generate --config src/auth/auth.cli.ts --output src/database/schema/auth.schema.ts --yes. Export the generated schema from src/database/schema/index.ts and use it for the runtime Drizzle adapter. Keep generated code unmodified.
