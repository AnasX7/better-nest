# create-better-nest

The ultimate CLI tool for scaffolding modern, production-ready NestJS applications. Whether you need a standalone backend API or a fullstack Turborepo monorepo with end-to-end type safety, `create-better-nest` has you covered.

[![npm version](https://badge.fury.io/js/create-better-nest.svg)](https://www.npmjs.com/package/create-better-nest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## ✨ Features & Architecture

| Capability            | Options Supported                                                                                    |
| :-------------------- | :--------------------------------------------------------------------------------------------------- |
| **Architecture**      | **Standalone API** (single package) or **Turborepo Monorepo** (`apps/` & `packages/`)                |
| **HTTP Platform**     | **Fastify** (blazing fast default) or **Express**                                                    |
| **Type-Safety & RPC** | **oRPC** (contract-first router with `@orpc/contract` & inferred client) or **REST**                 |
| **Database & ODM**    | **PostgreSQL** / **SQLite** (via Drizzle ORM) or **MongoDB** (via `@nestjs/mongoose` + `mongoose`)   |
| **Validation**        | **Zod** (Standard Schema pipe) or **class-validator** (classic NestJS `ValidationPipe`)              |
| **Authentication**    | **Better Auth** (with native Drizzle or MongoDB adapters) or **None**                                |
| **API Documentation** | **Scalar** (modern interactive API reference) or **Swagger UI**                                      |
| **Frontend**          | **Next.js 16 App Router**, **TanStack Start**, **TanStack Router SPA** (Vite 8), or **Pure Backend** |
| **Background Jobs**   | **BullMQ Addon** (Redis-backed queues & workers via `@nestjs/bullmq`)                                |
| **Caching**           | **Cache Manager Addon** (`@nestjs/cache-manager` in-memory/global caching)                           |
| **Cloud Storage**     | **Cloud Storage Addon** (`@aws-sdk/client-s3` for S3 / R2 / MinIO)                                   |
| **Containerization**  | **Docker Addon** (multi-stage Dockerfile + Docker Compose with Postgres/Mongo/Redis/MinIO)           |
| **Tooling & Quality** | **Oxlint** + **Oxfmt** (Rust-based linter/formatter) & **Vitest** for fast unit/e2e testing          |

---

## 🚀 Quick Start

### Interactive Mode

Simply run the command with your package manager of choice:

```bash
# Using Bun (recommended)
bun create better-nest@latest

# Using pnpm
pnpm create better-nest@latest

# Using npm
npx create-better-nest@latest
```

Follow the interactive prompts to customize your stack.

---

### Non-Interactive (Headless / CI) Mode

Pass flags directly for scripted or CI environments:

```bash
# Fullstack Turborepo with Next.js 16, oRPC, MongoDB, and MinIO Storage
bun create better-nest@latest my-app \
  --arch monorepo \
  --frontend next \
  --api orpc \
  --db mongodb \
  --auth better-auth \
  --docs scalar \
  --bullmq \
  --storage \
  --docker \
  --pm bun \
  --git \
  --install
```

```bash
# Standalone Backend with Fastify, Drizzle (PostgreSQL), and Class-Validator
bun create better-nest@latest my-api \
  --arch standalone \
  --http fastify \
  --validation class-validator \
  --db postgres \
  --auth better-auth \
  --docs scalar \
  --cache \
  --storage \
  --docker \
  --pm bun \
  --install
```

---

## 🛠️ Ongoing Developer Workflow (`better-nest` / `bn`)

`better-nest` is more than an initial scaffolding generator—it is an ongoing developer companion throughout your project's lifecycle. You can invoke commands with `better-nest` or the shorthand **`bn`**.

### 1. Dynamic Addon Installation (`bn add <addon>`)

Install and configure modules into an existing project at any time:

```bash
# Add BullMQ background queues & Redis
bn add bullmq

# Add S3 / MinIO Cloud Storage
bn add storage

# Add Cache Manager
bn add cache

# Add Docker multi-stage build & Docker Compose
bn add docker
```

The CLI automatically installs required dependencies using your detected package manager (`bun`, `pnpm`, or `npm`), generates boilerplate modules, registers them in `app.module.ts`, and updates `better-nest.json`.

---

### 2. Next-Gen Enterprise Schematics (`bn g resource <name>`)

Generate full-stack, production-grade resources tailored to your exact architecture:

```bash
# Generate a complete CRUD resource
bn g resource product
# Or using shorthand alias:
bn g res product
```

Unlike default Nest schematics, `better-nest g resource` automatically creates:

- **Database Schema**: Drizzle table (`pgTable` / `sqliteTable`) or Mongoose schema with `@Schema()` and `@Prop()`.
- **Validation DTOs**: Zod / Standard Schema schemas (`create-*.dto.ts`, `update-*.dto.ts`) or class-validator DTOs based on project configuration.
- **Service with DI**: Injects database connection or model with CRUD logic.
- **Controller**: Decorated with `@ApiTags`, `@ApiOperation`, and OpenAPI specs.
- **Module**: Declarative NestJS module automatically wired into `AppModule`.
- **Shared Router Contract**: In Turborepo monorepos, exports router contract in `@repo/contracts` for end-to-end oRPC type safety.
- **Vitest Unit Specs**: Ready-to-run test suite using Vitest.

Granular schematics are also supported:

```bash
bn g controller <name>   # Generates controller
bn g service <name>      # Generates service + Vitest spec
bn g module <name>       # Generates module and registers in AppModule
```

---

## 📖 CLI Flag Reference

| Flag                       | Values                                              | Description                                                          | Default               |
| :------------------------- | :-------------------------------------------------- | :------------------------------------------------------------------- | :-------------------- |
| `[projectName]`            | `string`                                            | Directory name for the new project                                   | `my-nest-app`         |
| `--arch`                   | `standalone`, `monorepo`                            | Architecture type                                                    | Interactive prompt    |
| `--frontend`               | `next`, `tanstack-start`, `tanstack-router`, `none` | Frontend application framework                                       | `next`                |
| `--api`                    | `orpc`, `none`                                      | End-to-end type safety transport                                     | `orpc`                |
| `--validation`             | `zod`, `class-validator`                            | DTO and schema validation library                                    | `zod`                 |
| `--http`                   | `fastify`, `express`                                | NestJS HTTP platform adapter                                         | `fastify`             |
| `--db`                     | `postgres`, `sqlite`, `mongodb`, `none`             | Database backend                                                     | `postgres`            |
| `--orm`                    | `drizzle`, `mongoose`, `none`                       | ORM / ODM library                                                    | Inferred from `--db`  |
| `--auth`                   | `better-auth`, `none`                               | Dual-world Better Auth (Sessions + Bearer + JWT)                     | `better-auth`         |
| `--docs`                   | `scalar`, `swagger`, `none`                         | Interactive API documentation                                        | `scalar`              |
| `--pm`                     | `bun`, `pnpm`, `npm`                                | Package manager                                                      | Detected from runtime |
| `-a, --addons`             | `string[]`                                          | Addons list (`husky`, `docker`, `mcp`, `bullmq`, `cache`, `storage`) | Default enabled       |
| `--docker / --no-docker`   | `boolean`                                           | Include multi-stage Dockerfile and Docker Compose                    | `true`                |
| `--husky / --no-husky`     | `boolean`                                           | Setup Git hooks with Husky and lint-staged                           | `true` (if git)       |
| `--mcp / --no-mcp`         | `boolean`                                           | AI Agent Model Context Protocol config (`.mcp.json`)                 | `true`                |
| `--bullmq / --no-bullmq`   | `boolean`                                           | BullMQ & Redis queue setup with sample worker                        | `false`               |
| `--cache / --no-cache`     | `boolean`                                           | Cache Manager setup with `@nestjs/cache-manager`                     | `false`               |
| `--storage / --no-storage` | `boolean`                                           | Cloud Storage setup with `@aws-sdk/client-s3` (MinIO/S3)             | `false`               |
| `--git / --no-git`         | `boolean`                                           | Initialize a git repository                                          | `true`                |
| `--install / --no-install` | `boolean`                                           | Automatically install dependencies                                   | `true`                |
| `-y, --yes`                | `boolean`                                           | Skip all prompts and accept defaults                                 | `false`               |

---

## 🔐 Dual-World Authentication (Web Sessions & Bearer/JWT)

`better-nest` integrates **Better Auth** with a dual-world architecture configured out of the box:

- **Browser Web Apps**: Automatic secure HTTP-only cookies with built-in CSRF protection.
- **Mobile Apps & REST Clients (React Native, Flutter, cURL, Postman)**: Send `Authorization: Bearer <token>` in headers. The `bearer()` plugin validates the token automatically for all `@Session()` protected routes.
- **Stateless JWT Cookie Cache**: Configured with `session.cookieCache` (`strategy: 'jwt'`) and `maxAge: 5 * 60` (5 minutes). Repeated requests verify signatures in CPU memory (<0.1ms) with **zero database queries**.
- **RFC JWT & JWKS Endpoint**: The `jwt({ sessionCookieCache: true })` plugin exposes `GET /api/auth/token` (signed JWT) and `GET /api/auth/jwks` (public key sets) for downstream microservices and API gateways.
- **Unified NestJS Guards**: Use standard `@thallesp/nestjs-better-auth` decorators (`@Session()`, `@Roles()`, `@AllowAnonymous()`) identically across web, mobile, and microservices.

---

## 🧩 Addons Deep Dive

### 1. BullMQ (`--bullmq`)

- Installs `@nestjs/bullmq`, `bullmq`, and `ioredis`.
- Generates a sample queue processor (`sample.processor.ts`) and queue module (`jobs.module.ts`).
- Configures dynamic environment variables (`REDIS_HOST`, `REDIS_PORT`).
- When combined with `--docker`, adds a production-ready `redis:7-alpine` container with automated health checks to `docker-compose.yml`.

### 2. Cache Manager (`--cache`)

- Installs `@nestjs/cache-manager` and `cache-manager`.
- Registers a global `CacheModule` with configurable TTL for endpoint caching and controller interceptors.

### 3. Cloud Storage (`--storage`)

- Installs `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`.
- Provides an injectable `StorageService` with `upload`, `getPresignedUploadUrl`, `getPresignedDownloadUrl`, and `delete`.
- Works out-of-the-box with AWS S3, Cloudflare R2, MinIO, and Supabase Storage.
- When combined with `--docker`, adds a local `minio` container with web console on port 9001 and API on port 9000.

### 4. Docker & Compose (`--docker`)

- Generates multi-stage Dockerfiles optimized for production.
- Docker Compose tailored to your stack:
  - **PostgreSQL**: `postgres:17-alpine` with healthcheck & `pgdata` volume.
  - **MongoDB**: `mongo:7-jammy` with `mongosh` healthcheck & `mongodata` volume.
  - **Redis**: `redis:7-alpine` with healthcheck & `redisdata` volume (when BullMQ is selected).
  - **MinIO**: `minio/minio` with healthcheck & `miniodata` volume (when Cloud Storage is selected).

### 5. AI Agent / MCP (`--mcp`)

- Configures `.mcp.json` following the Model Context Protocol standard.
- Compatible with Claude Code, Antigravity, Cursor, and Windsurf out of the box.

---

## 🤝 Contributing

We welcome contributions!

1. Clone the repository:
   ```bash
   git clone https://github.com/AnasX7/better-nest.git
   cd better-nest
   ```
2. Install dependencies:
   ```bash
   bun install
   ```
3. Build the CLI:
   ```bash
   bun run build
   ```
4. Run tests:
   ```bash
   bun test
   ```
5. Test the CLI locally:
   ```bash
   bun run --filter create-better-nest cli
   ```
