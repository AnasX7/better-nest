# create-better-nest

## 2.0.3

- The Codex skill now uses `npx` when `bn` is unavailable and keeps the same CLI version for choices, scaffolding, and resume.

## 2.0.2

- Lead with `bn new my-app` in the CLI help and README, and show the full command and shortcut.
- Document the recommended Node.js LTS versions and how to scaffold with `bunx`.

## 2.0.1

- Update the npm README to show the Better Nest banner with the NestJS logo.

## 2.0.0

- Create a standalone Nest API or a full-stack Turborepo using fixed templates or agent mode. The Codex `/better-nest` skill offers the same stack choices.
- Generated projects format source, tests and configuration after scaffolding. Prisma schemas stay formatted when regenerating Better Auth models. Staged checks respect generated files and vendored skills.

## 2.0.0-rc.1

- Scaffold a Nest API or a Next.js or TanStack Start workspace from pinned templates with `bn`. Choose `--mode agent` or the Codex `/better-nest` skill to build from current upstream integrations.
- Both modes share choices for HTTP adapters, database and ORM, Better Auth, validation, API docs, response format, Posts, Docker and Git hooks.

## 0.5.0

### Minor Changes

- **Dual-World Authentication (Stateless JWT Session Caching, JWKS, & Bearer Tokens)**:
  - **Stateless JWT Cookie Cache**: Configured `session.cookieCache` with `strategy: 'jwt'` and `maxAge: 5 * 60` across all templates and database recipes (Postgres, SQLite, MongoDB). Repeated requests verify cryptographically in memory (<0.1ms) with zero database queries.
  - **Standard JWKS & RFC JWT Plugin**: Enabled `jwt({ sessionCookieCache: true })` from `better-auth/plugins`. Exposes public JSON Web Key Sets at `GET /api/auth/jwks` and signed session tokens at `GET /api/auth/token` for microservices and API gateways.
  - **Multi-Client Bearer Authentication**: Native `bearer()` plugin enabled out of the box, allowing mobile apps (React Native, Flutter, Swift), CLI tools, and Postman to authenticate using `Authorization: Bearer <token>` seamlessly against `@thallesp/nestjs-better-auth` guards (`@Session()`, `@Roles()`).
  - **Database Schema**: Added `jwks` table to Drizzle schema (PostgreSQL `auth.schema.ts` and SQLite recipe) to store rotated cryptographic key pairs.

## 0.4.0

### Minor Changes

- **CLI Developer Companion & `bn` Shorthand Workflow**:
  - Registered `bn` shorthand binary alongside `better-nest` and `create-better-nest` in `package.json` `bin` field.
  - **`bn add <addon>`**: Dynamically install and configure addons into existing projects (`bullmq`, `cache`, `storage`, `docker`, `mcp`, `husky`) with automatic dependency installation, module generation, and `app.module.ts` wiring.
  - **`bn g resource <name>` (Next-Gen Nest Schematic)**: Scaffolds complete enterprise CRUD resources replacing legacy Nest schematics:
    - Generates Drizzle table (`pgTable` / `sqliteTable`) or Mongoose `@Schema()` decorator model, auto re-exported in the database schema index.
    - Generates Zod / Standard Schema DTOs or class-validator DTOs with Swagger/Scalar OpenAPI decorators.
    - Generates NestJS Service with typed CRUD and database/model dependency injection.
    - Generates NestJS Controller with `@ApiTags`, `@ApiOperation`, and REST endpoints.
    - Generates NestJS Module automatically wired into `AppModule`.
    - Generates `@repo/contracts` router contract for end-to-end oRPC type safety across fullstack monorepos.
    - Generates ready-to-run **Vitest** test specs (`*.service.spec.ts`).
  - Granular schematics: `bn g controller <name>`, `bn g service <name>`, and `bn g module <name>`.
  - **Project Locking & Introspection (`better-nest.json`)**:
    - Automatically persists project stack metadata upon scaffolding.
    - Supports upward directory traversal and heuristic introspection from `package.json` if `better-nest.json` is missing.

## 0.3.0

### Minor Changes

- **Cloud Storage Addon (`--storage`, `--no-storage`)**:
  - Full S3-compatible object storage client using `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`.
  - Scaffolds a `@Global()` `StorageModule` and `StorageService` (`upload`, `getPresignedUploadUrl`, `getPresignedDownloadUrl`, `delete`).
  - Seamless support for AWS S3, Cloudflare R2, MinIO, Supabase Storage, and Wasabi.
  - Integrated local MinIO Docker container (`minio/minio`) with persistent storage and Web Console UI on port 9001.
- **TanStack Router Client SPA for Turborepo Monorepos (`--frontend tanstack-router`)**:
  - First-class support for client-side SPAs in `apps/web` alongside Next.js 16 and TanStack Start.
  - Built with Vite 8, React 19, `@tanstack/react-router`, and Tailwind CSS v4.
  - Integrated contract-first oRPC type safety with `@repo/contracts` and `@repo/api` via TanStack Query.
  - Production multi-stage Dockerfile serving static assets via `nginx:alpine` on port 3000:80.
- **Vite 8 & Ecosystem Alignment**:
  - Upgraded all Vite scaffolds to Vite 8 (`^8.2.2`), `@vitejs/plugin-react` (`^6.1.1`), `@tanstack/react-router` (`^1.170.33`), and `@tanstack/router-plugin` (`^1.168.36`).

## 0.2.0

### Minor Changes

- **End-to-End Type Safety with oRPC (`--api orpc`)**:
  - Centralized router contracts in `@repo/contracts` with `@orpc/contract`.
  - Type-safe client in `@repo/api` with React Query hooks and `orpcClient`.
  - `ORPCModule.forRoot` integration in NestJS with `RethrowHandlerPlugin` and OpenAPI spec generation via `populateRouterContractOpenAPIPaths`.
- **MongoDB & Mongoose Support (`--db mongodb`, `--orm mongoose`)**:
  - Native `@nestjs/mongoose` and `mongoose` ODM integration.
  - Decorator-based schemas (`@Schema()`, `@Prop()`) and `@InjectModel()`.
  - `MongooseHealthIndicator` Terminus health checks.
  - Better Auth native `mongodbAdapter(db)` adapter.
  - Production `mongo:7-jammy` service and volumes in Docker Compose.
- **Validation Library Selection (`--validation zod | class-validator`)**:
  - Choice between `zod` (using Standard Schema validation) and `class-validator` (using classic NestJS `ValidationPipe`).
- **Production Addons (`--bullmq`, `--cache`)**:
  - **BullMQ Addon**: Queue and background worker processing with `@nestjs/bullmq`, sample `@Processor('default')`, and Docker Compose Redis service.
  - **Cache Manager Addon**: In-memory and global caching via `@nestjs/cache-manager`.
- **Deterministic Composers Engine**:
  - Replaced brittle string regex replacements with modular, composable code generators (`app-module`, `main`, `health`, `env`, `e2e`, `app-controller`).

## 0.1.0

### Minor Changes

- 028f6c0: Initial release of modern create-better-nest CLI:

  - Turborepo & Bun monorepo foundation
  - Fastify & Express HTTP adapters
  - Drizzle ORM with PostgreSQL & SQLite support
  - Better Auth integration
  - Next.js 16 App Router & TanStack Start for Monorepos
  - TanStack Router client SPA for Standalone
  - Scalar OpenAPI interactive documentation
  - Addon engine for Husky, Docker, and MCP AI agents
