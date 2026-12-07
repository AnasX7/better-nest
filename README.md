# Better Nest

[![npm version](https://badge.fury.io/js/create-better-nest.svg)](https://www.npmjs.com/package/create-better-nest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Repository Views](https://komarev.com/ghpvc/?username=AnasX7-better-nest&label=Repository+views&color=red&style=flat)

Scaffold a NestJS API or a full-stack Turborepo using bundled templates or a coding agent.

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

Generated APIs include structured Pino request logs, Helmet headers, and a global Nest throttler. The default is 100 requests per client per controller handler in 60 seconds, with counters local to each server process. Configure the API with `RATE_LIMIT_MAX` and `RATE_LIMIT_TTL_MS`. If you select Swagger or Scalar, `/docs` and `/openapi.json` are available locally. Set `ENABLE_DOCS=true` to expose them with `NODE_ENV=production`.

Both modes offer the same stack choices. Fixed mode uses pinned direct dependencies, writes the selected manager’s lockfile, and sets up a local environment. See the generated README for migrations and startup. Use `--no-install` for a lockfile-only scaffold. In fixed mode, `--agent codex|claude|cursor` selects the client for project MCP configuration. Installed builds also add the upstream Nest skills and the skills for selected auth and ORM integrations. The v1 workflow is available via `bn legacy <name>`.

## Agent-first v2 preview

From a checkout of this branch, install the workspace dependencies and build the CLI:

```bash
bun install --frozen-lockfile
bun run build
cd packages/cli
npm link
bn my-api --mode agent
```

Choose Codex, Claude Code, Cursor or Other, then choose the setup, HTTP adapter and database. With PostgreSQL, choose the ORM and authentication. A recognized active agent session skips the client question. PostgreSQL is the default database. All preview setups use Oxlint. Choose Drizzle (default) or Prisma ORM 7 with `--orm drizzle|prisma`. Both support Better Auth. Choose npm (default), pnpm or Bun, Oxfmt (default) or Prettier, and Zod Standard Schema (default) or class-validator for HTTP requests. The API documentation add-on offers Swagger UI or Scalar at `/docs` with the schema at `/openapi.json`. Documentation is off by default. Nest Config validates the API environment at startup with the Zod schema in `src/config/env.validation.ts` and exposes the parsed object under `env`. The selected ORM and Better Auth CLI use the same schema. Better Nest runs the official initializers and installs Nest skills. Prisma projects also receive the Prisma CLI and Client skills. Selecting Better Auth adds its email/password and auth skills. During setup the agent reads the confirmed choices and build guide from the temporary, Git-ignored `.better-nest/` inside the app. The final setup check removes that entire directory. The root package.json identifies the agent-first workflow so legacy add-on commands can recognize a cloned project.

Drizzle projects keep schemas in `src/database/schema/` and migrations in `drizzle/`. Selecting Better Auth adds `src/auth/` for the Nest integration, shared configuration and CLI entry point. Its generated models live in `src/database/schema/auth.schema.ts` for Drizzle or `prisma/models/auth.prisma` for Prisma. Prisma projects keep `prisma/schema.prisma` and `prisma/migrations/` at the API root. The Nest DatabaseModule exports PrismaService from `src/database/prisma.service.ts`. The generated client lives in `src/database/generated/`. The greeting is `GET /api` and the session example is `GET /api/me` on `AppController`. Health stays at `GET /health` and Better Auth stays at `/api/auth/*`.

Enable Better Auth’s bearer plugin with `--bearer yes` (default `no`). API clients can use the sign-in response’s `set-auth-token` header to authenticate with `Authorization: Bearer <token>`. Browser sessions use cookies.

With Better Auth, enable user administration with `--admin yes` (default `no`). The generated README shows how to grant the first admin role to an existing account. New signups receive the user role.

With Better Auth, select `--jwt yes` to issue signed JWTs for other services (default `no`). A signed-in client requests a token from `/api/auth/token` and a consuming service verifies it with the public keys at `/api/auth/jwks`. This choice is independent of admin and bearer tokens.

Opt into Husky and lint-staged with `--hooks yes` (default `no`). One root pre-commit hook runs Oxlint fixes and the selected formatter on staged files. The CLI and Codex skill skip this choice with `--no-git`.

Select `--docker yes` to include application Dockerfiles and Compose. The default is `no`. Images use the selected package manager and root lockfile. PostgreSQL setups include a migration service. Full-stack setups publish the web app and proxy API requests internally.

Select `--cross-subdomain-cookies yes` with Better Auth to configure shared sign-in across sibling subdomains. The default is `no`. The generated README shows how to set a deployment cookie domain and exact trusted origins. Local development uses host-only cookies by default.

PostgreSQL projects can include a shared Posts CRUD example with `--posts yes` (default `no`). All five routes under `/api/posts` require a session when Better Auth is selected. With authentication disabled they are public.

Both modes offer `--responses native|standard`. Native Nest responses are the default. With `--responses standard`, JSON endpoints return `{ message, data }`, validation errors include field/message pairs, and health checks and Better Auth endpoints use their native formats. A signed-in user's email is at `data.email` on `GET /api/me`.

For a scripted handoff, use `bn preview my-api --pm pnpm --formatter oxfmt --validation class-validator --docs scalar --auth better-auth --agent other --yes` with the built CLI on your PATH. Use `--no-git` to skip Git initialization or `--no-install` to leave install and runtime checks pending. Use `--agent codex --handoff` to configure Codex without launching it. Launching Codex requires an installed, signed-in CLI. Scripted launches use its configured execution permissions. The agent needs project write access and access to the npm registry and official sources. The manual handoff can resume a run blocked by local agent permissions.

To start in the Codex app, run `bn skill install codex` once on the machine where Codex runs. Open a chat in the parent folder, type `/better-nest` and select the skill (or mention `$better-nest`). The agent reads the installed CLI's options with `bn --mode agent --choices-json`, presents native choices when available, and builds in the same chat after one review. Keep `bn` on the agent's PATH. After a CLI upgrade, use `bn skill install codex --force` to refresh the installed skill.

For an agent-led setup, give your agent the packaged [Better Nest skill](packages/cli/agent/SKILL.md). It collects the same stack and tooling choices and then runs the same CLI. For a scripted native Node setup use `bn preview my-api --http node --auth better-auth --agent other --yes`. With native Node and Better Auth, Nest uses NodeAdapter and the integration uses Express body-parsing middleware. Fastify remains the default for scripted calls that omit `--http`.

The client choice determines the MCP file: Codex uses `.codex/config.toml`, Claude Code uses `.mcp.json`, and Cursor uses `.cursor/mcp.json`. Other agents receive URLs and commands in BUILD.md. A client may ask you to trust the project on first open. The build instructions also check the selected ORM CLI for its local MCP command before registering it. [Nest HTTP adapters](https://docs.nestjs.com/http/performance) · [Zod MCP](https://share.inkeep.com/zod/mcp) · [Better Auth MCP](https://better-auth.com/docs/ai-resources/mcp) · [Drizzle Kit MCP](https://orm.drizzle.team/docs/drizzle-kit-mcp)

After deleting a test app, run `bn preview <name>` to use the same name again. A completed handoff from an older release can stay in the parent folder. To continue an interrupted build with its saved choices, use `bn resume <name>` from the app’s parent directory.

The agent runs setup verification once. Standalone API setups reuse the installed dependencies in a scratch checkout and check formatting, lint, the production build and selected HTTP routes. PostgreSQL setups also apply migrations against a disposable database. Use `bn preview my-api --full-verify` to also check a clean install, regeneration, unit and end-to-end tests, the dev quickstart and database outages. Full-stack setups run full verification by default. Full-stack builds also exercise both apps in Chromium. This requires the selected package manager, a compatible Node.js release and local Docker for PostgreSQL setups. Full-stack browser tooling uses npm. With `--no-install`, setup checks the selected lockfile and reports that runtime checks were skipped. Failed checks retain the temporary files for retry. After setup, use the scripts in the app’s README.

### Setup coverage

| Layout                                    | Legacy CLI (`bn new`) | Agent-first preview (`bn preview`)                                                                                             |
| ----------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Standalone Nest API                       | Available             | Express, Fastify or native Node HTTP, with no database or PostgreSQL using Drizzle or Prisma 7. Optional Better Auth sessions. |
| Standalone Nest API + TanStack Router SPA | Available             | Deferred                                                                                                                       |
| Turborepo with only the Nest API          | Available             | Deferred                                                                                                                       |
| Turborepo with Next.js                    | Available             | Nest + Next.js App Router                                                                                                      |
| Turborepo with TanStack Start             | Available             | Nest + TanStack Start SSR                                                                                                      |
| Turborepo with TanStack Router SPA        | Available             | Deferred                                                                                                                       |

Docker/Compose and Husky are the selectable legacy add-ons. The preview configures documentation MCPs automatically. Its database verifier uses local Docker for PostgreSQL setups.

On a local machine, build two fresh projects using the same CLI with `--auth better-auth` and `--auth none`. The verifier checks the selected dependencies, layout, database and routes, including the absence of auth in the plain API.

For the full-stack setup run `bn preview my-app --setup fullstack`. Select Next.js (the scripted default) or TanStack Start. For a scripted Start build use `bn preview my-app --setup fullstack --frontend tanstack-start --yes`. The official initializers create Nest in `apps/api` and the selected React framework in `apps/web`. The root owns the package-manager workspace, Turborepo, agent settings and the lockfile. Once the agent finishes, initialize the API environment, provision PostgreSQL and migrate as described in the generated README. Use the dev, build and start commands in the generated quickstart with the selected manager. With Better Auth selected, the public home page links signed-in users to `/dashboard`. Next.js uses Proxy for the cookie redirect. TanStack Start uses a server-validated route guard. The dashboard asks Nest to validate the session before showing the user’s email.

## Legacy scaffolding options

| Domain                | Highlights                                                                                                                 |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| **Architecture**      | **Standalone NestJS API** or **Turborepo Fullstack Monorepo**                                                              |
| **Type Safety & RPC** | **oRPC** router contracts (`@repo/contracts`) + typed client & React Query hooks (`@repo/api`)                             |
| **Databases**         | **PostgreSQL** with Drizzle, or no database                                                                                |
| **Validation**        | **Zod** (Standard Schema pipe) or **class-validator** (classic NestJS `ValidationPipe`)                                    |
| **Auth**              | **Better Auth** (Dual-World: Web sessions, Mobile Bearer, Stateless JWT cookie cache & JWKS)                               |
| **HTTP Layer**        | **Fastify**, **Express** or **native Node HTTP**                                                                           |
| **Frontend**          | **Next.js 16 App Router** (with Tailwind CSS v4 & shadcn/ui), **TanStack Start**, **TanStack Router SPA**, or pure backend |
| **Add-ons**           | Docker Compose and Husky                                                                                                   |
| **Tooling**           | **Oxlint** & **Oxfmt** (Rust-based ultra-fast linter & formatter) + **Vitest** + **Rspack**                                |

---

## 🏗️ Repository Structure

- **`packages/cli`**: Source code for the `create-better-nest` CLI tool (built with `tsdown` powered by Rolldown).
- **`templates/`**: Production base templates:
  - `api`: Standalone NestJS v12 + Fastify + Drizzle ORM + Better Auth + Scalar + Pino.
  - `fullstack-monorepo`: Turborepo with NestJS server + Next.js 16 App Router + oRPC contracts + shadcn/ui.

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

```bash
bn legacy my-app \
  --arch monorepo \
  --frontend next \
  --api orpc \
  --validation zod \
  --db postgres \
  --auth better-auth \
  --docs scalar \
  --docker \
  --pm bun \
  --install
```

### Full Flag Reference

- `--arch <standalone|monorepo>`
- `--frontend <next|tanstack-start|tanstack-router|none>`
- `--api <orpc|none>`
- `--validation <zod|class-validator>`
- `--http <fastify|express|node>`
- `--db <postgres|none>`
- `--orm <drizzle|none>`
- `--auth <better-auth|none>`
- `--docs <scalar|swagger|none>`
- `--pm <bun|pnpm|npm>`
- `--docker / --no-docker`
- `--husky / --no-husky`
- `--git / --no-git`
- `--install / --no-install`
- `-y, --yes`

---

## Legacy authentication (Web Sessions & Bearer/JWT)

`better-nest` integrates **Better Auth** with a dual-world architecture in the legacy templates:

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

## Release candidate checks

From the repository root, run the following on Linux or macOS with Node 24, Bun, and Docker. The smoke test installs the packed CLI in a temporary directory, compares the two choice catalogs, signs in through the Next.js proxy after applying Prisma migrations, then starts a fresh standalone API after stopping PostgreSQL.

```sh
bun install --frozen-lockfile
bun run build
pack_dir=$(mktemp -d)
npm pack --workspace create-better-nest --pack-destination "$pack_dir"
node scripts/check-release.mjs "$pack_dir"/*.tgz
```

The Release candidate workflow runs the smoke test on release PRs. A version-matched RC tag on a commit in `main` runs it again and publishes the tested tarball to npm under `rc`. For npm trusted publishing, configure the GitHub Actions publisher for `AnasX7/better-nest` and workflow `release-candidate.yml`. The workflow also accepts the existing `NPM_TOKEN` repository secret.
