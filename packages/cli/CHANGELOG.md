# create-better-nest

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
- **TanStack Router Client SPA (`--frontend tanstack-router`)**:
  - First-class support for Vite + React 19 + TanStack Router client SPAs in both Turborepo monorepos (`apps/web`) and standalone projects (`client/`).
  - Native oRPC client hooks with TanStack Query, Tailwind CSS v4, and Nginx production Dockerfile.
- **New Production Addons (`--bullmq`, `--cache`, `--storage`)**:
  - **BullMQ Addon**: Queue and background worker processing with `@nestjs/bullmq`, sample `@Processor('default')`, and Docker Compose Redis service.
  - **Cache Manager Addon**: In-memory and global caching via `@nestjs/cache-manager`.
  - **Cloud Storage Addon**: S3-compatible object storage client (`@aws-sdk/client-s3`), presigned upload/download URLs, and local MinIO Docker service with web console.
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
