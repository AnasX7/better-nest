# create-better-nest

The ultimate CLI tool for scaffolding modern, production-ready NestJS applications. Whether you need a standalone backend API or a fullstack Turborepo monorepo with end-to-end type safety, `create-better-nest` has you covered.

[![npm version](https://badge.fury.io/js/create-better-nest.svg)](https://www.npmjs.com/package/create-better-nest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## Try v2.0.0-rc.1

Use Node.js 24 LTS. To try the fixed templates once, run:

```sh
npx create-better-nest@2.0.0-rc.1 my-app
```

For the Codex app, install the CLI and skill:

```sh
npm install --global create-better-nest@2.0.0-rc.1
bn skill install codex
```

Open a Codex chat in the parent folder of your new project and select `/better-nest`. The skill presents the CLI choices and starts agent mode after your review. The npm `rc` tag tracks release candidates.

## Scaffold modes

`bn my-app` and `bn new my-app` use fixed templates bundled with the CLI. Use `bn my-app --mode agent` to build with official initializers and an agent. The Codex skill selects agent mode automatically. The existing `bn preview my-app` command also selects agent mode.

Both modes support standalone API or full-stack Turborepo with Next.js or TanStack Start, Express/Fastify/native Node, PostgreSQL with Drizzle or Prisma 7, optional Better Auth, Zod or class-validator, optional Swagger UI or Scalar, npm/pnpm/Bun and Prettier or Oxfmt with Oxlint.

```sh
bn my-api --mode fixed --http node --orm prisma --docs swagger --yes
bn my-app --mode agent --setup fullstack --frontend next
bn my-api --db none
```

Both modes offer **No database** (`--db none`). This skips the ORM and Better Auth questions. The API serves `/health` without external services.

Application routes use a global `/api` prefix. The public greeting is `GET /api` and the selected Better Auth session example is `GET /api/me`. Health, docs and Better Auth keep their existing URLs.

Enable Better Auth’s bearer plugin with `--bearer yes` (default `no`). API clients can use the sign-in response’s `set-auth-token` header to authenticate with `Authorization: Bearer <token>`. Browser sessions use cookies.

With Better Auth, enable user administration with `--admin yes` (default `no`). The generated README shows how to grant the first admin role to an existing account. New signups receive the user role.

With Better Auth, select `--jwt yes` to issue signed JWTs for other services (default `no`). A signed-in client requests a token from `/api/auth/token` and a consuming service verifies it with the public keys at `/api/auth/jwks`. This choice is independent of admin and bearer tokens.

Opt into Husky and lint-staged with `--hooks yes` (default `no`). One root pre-commit hook runs Oxlint fixes and the selected formatter on staged files. The CLI and Codex skill skip this choice with `--no-git`.

Select `--docker yes` to include application Dockerfiles and Compose. The default is `no`. Images use the selected package manager and root lockfile. PostgreSQL setups include a migration service. Full-stack setups publish the web app and proxy API requests internally.

Select `--cross-subdomain-cookies yes` with Better Auth to configure shared sign-in across sibling subdomains. The default is `no`. The generated README shows how to set a deployment cookie domain and exact trusted origins. Local development uses host-only cookies by default.

PostgreSQL projects can include a shared Posts CRUD example with `--posts yes` (default `no`). All five routes under `/api/posts` require a session when Better Auth is selected. With authentication disabled they are public.

Both modes offer `--responses native|standard`. Native Nest responses are the default. With `--responses standard`, JSON endpoints return `{ message, data }`, validation errors include field/message pairs, and health checks and Better Auth endpoints use their native formats. A signed-in user's email is at `data.email` on `GET /api/me`.

Generated APIs include structured Pino request logs, Helmet headers, and a global Nest throttler. The default is 100 requests per client per controller handler in 60 seconds, with counters local to each server process. Configure the API with `RATE_LIMIT_MAX` and `RATE_LIMIT_TTL_MS`. If you select Swagger or Scalar, `/docs` and `/openapi.json` are available locally. Set `ENABLE_DOCS=true` to expose them with `NODE_ENV=production`.

Both modes offer the same stack choices. Fixed mode uses pinned direct dependencies, writes the selected manager’s lockfile, and sets up a local environment. See the generated README for migrations and startup. Use `--no-install` for a lockfile-only scaffold. In fixed mode, `--agent codex|claude|cursor` selects the client for project MCP configuration. Installed builds also add the upstream Nest skills and the skills for selected auth and ORM integrations. The v1 workflow is available via `bn legacy <name>`.

## Agent-first preview

To start in the Codex app, run `bn skill install codex` once on the machine where Codex runs. Open a chat in the parent folder, type `/better-nest` and select the skill (or mention `$better-nest`). The agent reads the installed CLI's options with `bn --mode agent --choices-json`, presents native choices when available, and builds in the same chat after one review. Keep `bn` on the agent's PATH. After a CLI upgrade, use `bn skill install codex --force` to refresh the installed skill.

Run `bn preview my-api` for a standalone Nest REST API with Express, Fastify or native Node HTTP with PostgreSQL. Choose `--orm drizzle|prisma` (Drizzle by default, or Prisma ORM 7), `--pm npm|pnpm|bun`, `--formatter oxfmt|prettier`, `--validation zod|class-validator` and `--docs none|swagger|scalar`. Standalone setups run focused checks using the installed dependencies. Add `--full-verify` for a clean install and the full suite. All setups use Oxlint. Nest Config, the selected ORM and Better Auth share the same Zod environment schema. Choose Better Auth email/password sessions or no auth. Use `bn resume my-api` from the parent directory to continue interrupted setup. For a full-stack Turborepo, use `bn preview my-app --setup fullstack` with Nest in apps/api and your frontend in apps/web. Select TanStack Start using `--frontend tanstack-start` or Next.js using `--frontend next`. The agent runs the setup checks once and removes the Git-ignored `.better-nest/` directory on success. Run the selected manager’s dev command from the workspace root. Select the MCP client with `--agent codex|claude|cursor|other`. Use `--handoff` to get instructions inside an existing agent session.

## Legacy features and architecture

| Capability            | Options Supported                                                                                    |
| :-------------------- | :--------------------------------------------------------------------------------------------------- |
| **Architecture**      | **Standalone API** (single package) or **Turborepo Monorepo** (`apps/` & `packages/`)                |
| **HTTP Platform**     | **Fastify**, **Express** or **native Node HTTP**                                                     |
| **Type-Safety & RPC** | **oRPC** (contract-first router with `@orpc/contract` & inferred client) or **REST**                 |
| **Database & ODM**    | **PostgreSQL** with Drizzle, or no database                                                          |
| **Validation**        | **Zod** (Standard Schema pipe) or **class-validator** (classic NestJS `ValidationPipe`)              |
| **Authentication**    | **Better Auth** (with Drizzle) or **None**                                                           |
| **API Documentation** | **Scalar** (modern interactive API reference) or **Swagger UI**                                      |
| **Frontend**          | **Next.js 16 App Router**, **TanStack Start**, **TanStack Router SPA** (Vite 8), or **Pure Backend** |
| **Containerization**  | **Docker Addon** (multi-stage Dockerfile + Docker Compose with PostgreSQL)                           |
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
# Fullstack Turborepo with Next.js, oRPC and PostgreSQL
bn legacy my-app \
  --arch monorepo \
  --frontend next \
  --api orpc \
  --db postgres \
  --auth better-auth \
  --docs scalar \
  --docker \
  --pm bun \
  --git \
  --install
```

```bash
# Standalone Backend with Fastify, Drizzle (PostgreSQL), and Class-Validator
bn legacy my-api \
  --arch standalone \
  --http fastify \
  --validation class-validator \
  --db postgres \
  --auth better-auth \
  --docs scalar \
  --docker \
  --pm bun \
  --install
```

---

## Legacy CLI workflow (`better-nest` / `bn`)

`better-nest` is more than an initial scaffolding generator—it is an ongoing developer companion throughout your project's lifecycle. You can invoke commands with `better-nest` or the shorthand **`bn`**.

### Dynamic Addon Installation (`bn add <addon>`)

Install and configure modules into an existing project at any time:

```bash
# Add Docker multi-stage build & Docker Compose
bn add docker
```

The CLI automatically installs required dependencies using your detected package manager (`bun`, `pnpm`, or `npm`), generates boilerplate modules, registers them in `app.module.ts`, and updates `better-nest.json`.

---

## Legacy CLI flags

| Flag                       | Values                                              | Description                                       | Default               |
| :------------------------- | :-------------------------------------------------- | :------------------------------------------------ | :-------------------- |
| `[projectName]`            | `string`                                            | Directory name for the new project                | `my-nest-app`         |
| `--arch`                   | `standalone`, `monorepo`                            | Architecture type                                 | Interactive prompt    |
| `--frontend`               | `next`, `tanstack-start`, `tanstack-router`, `none` | Frontend application framework                    | `next`                |
| `--api`                    | `orpc`, `none`                                      | End-to-end type safety transport                  | `orpc`                |
| `--validation`             | `zod`, `class-validator`                            | DTO and schema validation library                 | `zod`                 |
| `--http`                   | `fastify`, `express`, `node`                        | NestJS HTTP platform adapter                      | `fastify`             |
| `--db`                     | `postgres`, `none`                                  | Database backend                                  | `postgres`            |
| `--orm`                    | `drizzle`, `none`                                   | ORM / ODM library                                 | Inferred from `--db`  |
| `--auth`                   | `better-auth`, `none`                               | Dual-world Better Auth (Sessions + Bearer + JWT)  | `better-auth`         |
| `--docs`                   | `scalar`, `swagger`, `none`                         | Interactive API documentation                     | `scalar`              |
| `--pm`                     | `bun`, `pnpm`, `npm`                                | Package manager                                   | Detected from runtime |
| `-a, --addons`             | `string[]`                                          | Addons list (`husky`, `docker`)                   | Default enabled       |
| `--docker / --no-docker`   | `boolean`                                           | Include multi-stage Dockerfile and Docker Compose | `true`                |
| `--husky / --no-husky`     | `boolean`                                           | Setup Git hooks with Husky and lint-staged        | `true` (if git)       |
| `--git / --no-git`         | `boolean`                                           | Initialize a git repository                       | `true`                |
| `--install / --no-install` | `boolean`                                           | Automatically install dependencies                | `true`                |
| `-y, --yes`                | `boolean`                                           | Skip all prompts and accept defaults              | `false`               |

---

## Legacy authentication (Web Sessions & Bearer/JWT)

`better-nest` integrates **Better Auth** with a dual-world architecture configured out of the box:

- **Browser Web Apps**: Automatic secure HTTP-only cookies with built-in CSRF protection.
- **Mobile Apps & REST Clients (React Native, Flutter, cURL, Postman)**: Send `Authorization: Bearer <token>` in headers. The `bearer()` plugin validates the token automatically for all `@Session()` protected routes.
- **Stateless JWT Cookie Cache**: Configured with `session.cookieCache` (`strategy: 'jwt'`) and `maxAge: 5 * 60` (5 minutes). Repeated requests verify signatures in CPU memory (<0.1ms) with **zero database queries**.
- **RFC JWT & JWKS Endpoint**: The `jwt({ sessionCookieCache: true })` plugin exposes `GET /api/auth/token` (signed JWT) and `GET /api/auth/jwks` (public key sets) for downstream microservices and API gateways.
- **Unified NestJS Guards**: Use standard `@thallesp/nestjs-better-auth` decorators (`@Session()`, `@Roles()`, `@AllowAnonymous()`) identically across web, mobile, and microservices.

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
