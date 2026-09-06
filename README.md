# Better Nest (Source Repository)

[![npm version](https://badge.fury.io/js/create-better-nest.svg)](https://www.npmjs.com/package/create-better-nest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A modular, type-safe CLI for scaffolding production-grade NestJS applications and Turborepo monorepos. Built with Fastify/Express, Drizzle/Mongoose ORM, Better Auth, and contract-first oRPC end-to-end type safety.

If you are looking to **scaffold a project**, run:

```bash
# Using Bun (recommended)
bun create better-nest@latest

# Using pnpm
pnpm create better-nest@latest

# Using npm
npx create-better-nest@latest
```

---

## ✨ What's Inside

| Domain                | Highlights                                                                                                                  |
| :-------------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| **Architecture**      | **Standalone NestJS API** or **Turborepo Fullstack Monorepo**                                                               |
| **Type Safety & RPC** | **oRPC** router contracts (`@repo/contracts`) + typed client & React Query hooks (`@repo/api`)                              |
| **Databases**         | **PostgreSQL** & **SQLite** (via Drizzle ORM) or **MongoDB** (via `@nestjs/mongoose` + `mongoose`)                          |
| **Validation**        | **Zod** (Standard Schema pipe) or **class-validator** (classic NestJS `ValidationPipe`)                                     |
| **Auth**              | **Better Auth** with native Drizzle or MongoDB adapters                                                                     |
| **HTTP Layer**        | **Fastify** (high performance default) or **Express**                                                                       |
| **Frontend**          | **Next.js 16 App Router** (with Tailwind CSS v4 & shadcn/ui), **TanStack Start**, or pure backend                           |
| **Addons**            | **BullMQ & Redis**, **Cache Manager**, **Cloud Storage (S3/R2/MinIO)**, **Docker Compose**, **Husky**, and **AI Agent MCP** |
| **Tooling**           | **Oxlint** & **Oxfmt** (Rust-based ultra-fast linter & formatter) + **Vitest** + **Rspack**                                 |

---

## 🏗️ Repository Structure

- **`packages/cli`**: Source code for the `create-better-nest` CLI tool (built with `tsdown` powered by Rolldown).
- **`templates/`**: Production base templates:
  - `api`: Standalone NestJS v12 + Fastify + Drizzle ORM + Better Auth + Scalar + Pino.
  - `fullstack-monorepo`: Turborepo with NestJS server + Next.js 16 App Router + oRPC contracts + shadcn/ui.

---

## 📖 CLI Flags

```bash
bun create better-nest@latest my-app \
  --arch monorepo \
  --frontend next \
  --api orpc \
  --validation zod \
  --db mongodb \
  --auth better-auth \
  --docs scalar \
  --bullmq \
  --cache \
  --storage \
  --docker \
  --pm bun \
  --install
```

### Full Flag Reference

- `--arch <standalone|monorepo>`
- `--frontend <next|tanstack-start|tanstack-router|none>`
- `--api <orpc|none>`
- `--validation <zod|class-validator>`
- `--http <fastify|express>`
- `--db <postgres|sqlite|mongodb|none>`
- `--orm <drizzle|mongoose|none>`
- `--auth <better-auth|none>`
- `--docs <scalar|swagger|none>`
- `--pm <bun|pnpm|npm>`
- `--docker / --no-docker`
- `--husky / --no-husky`
- `--mcp / --no-mcp`
- `--bullmq / --no-bullmq`
- `--cache / --no-cache`
- `--storage / --no-storage`
- `--git / --no-git`
- `--install / --no-install`
- `-y, --yes`

---

## 👩‍💻 Development

### Prerequisites

- [Bun](https://bun.sh) >= 1.3
- Node.js >= 20

### Setup

1. Install dependencies:
   ```bash
   bun install
   ```
2. Build CLI and packages:
   ```bash
   bun run build
   ```
3. Run linting & formatting checks (Oxlint & Oxfmt):
   ```bash
   bun run check
   ```
4. Run integration tests:
   ```bash
   bun test
   ```
5. Test the CLI locally:
   ```bash
   bun run --filter create-better-nest cli
   ```

---

## 🚀 Release Process

1. Bump version in [packages/cli/package.json](file:///Users/anas/Code/Personal/better-nest/packages/cli/package.json):
   ```bash
   cd packages/cli
   npm version minor
   ```
2. Build and verify:
   ```bash
   bun run build
   bun run check
   bun test
   ```
3. Publish to NPM:
   ```bash
   npm publish
   ```
4. Push tags to GitHub:
   ```bash
   git push origin main --tags
   ```

---

## ❤️ Acknowledgements & Inspiration

- [**create-better-t-stack**](https://github.com/AmanVarshney01/create-better-t-stack) by [Aman Varshney](https://github.com/AmanVarshney01): For pioneering the modern modular stack builder pattern and addons architecture.
- [**create-t3-app**](https://create.t3.gg/): For popularizing end-to-end type safety and minimalist stack composition.

---

## 📄 License

MIT © Anas
