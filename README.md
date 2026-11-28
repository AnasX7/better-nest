# Better Nest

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

## Agent-first v2 preview

From a checkout of this branch, install the workspace dependencies and build the CLI:

```bash
bun install --frozen-lockfile
bun run build
node packages/cli/dist/index.cjs preview my-api
```

Choose Better Auth or no authentication, then choose Codex CLI or a manual handoff. The first recipe builds a standalone NestJS REST API with Fastify, Zod, PostgreSQL, Drizzle and npm. The CLI resolves the stable Nest CLI release, runs its standard ESM generator with tests, and installs the official project-local Nest skills. Selecting Better Auth adds its maintainer-published skills for authentication and email/password. The handoff includes the official documentation for environments where skill installation is unavailable. It writes the confirmed choices into the scaffold and places the Markdown instructions, official resources and verifier in `.better-nest-my-api/`. Open the project with your agent and point it at the printed `BUILD.md` to resume. Codex receives the Better Auth documentation MCP for this session when authentication is selected.

New projects keep Drizzle schemas in `src/database/schema/` and migrations in `drizzle/`. Selecting Better Auth adds `src/auth/` for the Nest integration, shared configuration and CLI entry point. Its generated tables live in `src/database/schema/auth.schema.ts`. The session example is `GET /me` on `AppController`. Auth-free projects expose the public root and health endpoints.

For a scripted handoff, use `bn preview my-api --auth better-auth --agent manual --yes` with the built CLI on your PATH. Use `--no-git` to skip Git initialization or `--no-install` to leave install and runtime checks pending. Explicit `--agent codex` requires an installed, signed-in Codex CLI. Scripted launches use its configured execution permissions. The agent needs project write access and access to the npm registry and official sources. The manual handoff can resume a run blocked by local agent permissions.

After an interruption, run `bn resume my-api` from the original parent directory. It checks the project against its saved choices and reopens Codex in place. Use `bn resume my-api --agent manual` to print the recovery prompt for another agent.

Run `bn verify` from the generated project or use the Node verifier included in the handoff. Verification requires Node and npm compatible with the selected releases, plus local Docker. For new previews it uses an isolated clean copy and a disposable PostgreSQL database. It tests environment-file loading, schema regeneration, migration drift, lint, unit and end-to-end tests, production startup and database health. Automatic Codex builds also run verification on return from the agent. Older preview projects retain their original checks. With Better Auth selected it also checks anonymous access, signup, signin and session identity.

The Preview acceptance workflow installs the npm tarball and exercises interruption after scaffolding and dependency installation. Pull requests use a verified auth-free test fixture. Weekly runs on the default branch and manual dispatches on a trusted ref use Codex for a fresh Better Auth build and both recovery cases. The live job needs the repository Actions secret `OPENAI_API_KEY` and access to the OpenAI API. A missing credential fails the live check. To run the same gate locally on a signed-in Linux runner with Docker and npm registry access, build the CLI and run `bash .github/scripts/preview-check.sh live`.

## ✨ What's Inside

| Domain                | Highlights                                                                                                                  |
| :-------------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| **Architecture**      | **Standalone NestJS API** or **Turborepo Fullstack Monorepo**                                                               |
| **Type Safety & RPC** | **oRPC** router contracts (`@repo/contracts`) + typed client & React Query hooks (`@repo/api`)                              |
| **Databases**         | **PostgreSQL** & **SQLite** (via Drizzle ORM) or **MongoDB** (via `@nestjs/mongoose` + `mongoose`)                          |
| **Validation**        | **Zod** (Standard Schema pipe) or **class-validator** (classic NestJS `ValidationPipe`)                                     |
| **Auth**              | **Better Auth** (Dual-World: Web sessions, Mobile Bearer, Stateless JWT cookie cache & JWKS)                                |
| **HTTP Layer**        | **Fastify** (high performance default) or **Express**                                                                       |
| **Frontend**          | **Next.js 16 App Router** (with Tailwind CSS v4 & shadcn/ui), **TanStack Start**, **TanStack Router SPA**, or pure backend  |
| **Addons**            | **BullMQ & Redis**, **Cache Manager**, **Cloud Storage (S3/R2/MinIO)**, **Docker Compose**, **Husky**, and **AI Agent MCP** |
| **Tooling**           | **Oxlint** & **Oxfmt** (Rust-based ultra-fast linter & formatter) + **Vitest** + **Rspack**                                 |

---

## 🏗️ Repository Structure

- **`packages/cli`**: Source code for the `create-better-nest` CLI tool (built with `tsdown` powered by Rolldown).
- **`templates/`**: Production base templates:
  - `api`: Standalone NestJS v12 + Fastify + Drizzle ORM + Better Auth + Scalar + Pino.
  - `fullstack-monorepo`: Turborepo with NestJS server + Next.js 16 App Router + oRPC contracts + shadcn/ui.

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

## 🔐 Dual-World Authentication (Web Sessions & Bearer/JWT)

`better-nest` integrates **Better Auth** with a dual-world architecture configured out of the box:

- **Browser Web Apps**: Automatic secure HTTP-only cookies with built-in CSRF protection.
- **Mobile Apps & REST Clients (React Native, Flutter, cURL, Postman)**: Send `Authorization: Bearer <token>` in headers. The `bearer()` plugin validates the token automatically for all `@Session()` protected routes.
- **Stateless JWT Cookie Cache**: Configured with `session.cookieCache` (`strategy: 'jwt'`) and `maxAge: 5 * 60` (5 minutes). Repeated requests verify signatures in CPU memory (<0.1ms) with **zero database queries**.
- **RFC JWT & JWKS Endpoint**: The `jwt({ sessionCookieCache: true })` plugin exposes `GET /api/auth/token` (signed JWT) and `GET /api/auth/jwks` (public key sets) for downstream microservices and API gateways.
- **Unified NestJS Guards**: Use standard `@thallesp/nestjs-better-auth` decorators (`@Session()`, `@Roles()`, `@AllowAnonymous()`) identically across web, mobile, and microservices.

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

## 🤝 Contributing

Contributions are warmly welcomed! Whether you are reporting a bug, proposing an improvement, updating documentation, or submitting code, your help is appreciated.

### Guidelines

1. **Fork and clone** the repository:
   ```bash
   git clone https://github.com/AnasX7/better-nest.git
   cd better-nest
   ```
2. **Install dependencies**:
   ```bash
   bun install
   ```
3. **Create a branch** for your feature or fix:
   ```bash
   git checkout -b feat/my-feature
   ```
4. **Ensure all checks pass** before submitting:
   ```bash
   bun run check
   bunx tsc -b --noEmit
   bun run test
   ```
5. **Commit your changes** following [Conventional Commits](https://www.conventionalcommits.org/):
   ```bash
   git commit -m "feat: add support for new feature"
   ```
6. **Open a Pull Request** against the `main` branch.

---

## 🚀 Release Process

1. Bump version in `packages/cli/package.json`:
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

This project is licensed under the [MIT License](LICENSE).
