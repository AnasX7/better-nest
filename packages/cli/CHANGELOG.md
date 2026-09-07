# create-better-nest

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
- **CLI Developer Companion & 'bn' Shorthand Workflow**:
  - Registered `bn` shorthand binary alongside `better-nest` and `create-better-nest`.
  - **`bn add <addon>`**: Dynamically install and configure addons into existing projects (`bullmq`, `cache`, `storage`, `docker`, `mcp`, `husky`).
  - **`bn g resource <name>` (Next-Gen Nest Schematic)**: Scaffolds complete enterprise CRUD resources with Drizzle/Mongoose schema models, Zod / Standard Schema DTOs, Service with DI, Controller with Swagger/Scalar decorators, `@repo/contracts` integration for monorepos, and Vitest test specs.
  - Granular schematics: `bn g controller <name>`, `bn g service <name>`, and `bn g module <name>`.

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
