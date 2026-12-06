# Better Nest

[![npm version](https://badge.fury.io/js/create-better-nest.svg)](https://www.npmjs.com/package/create-better-nest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A modular, type-safe CLI for scaffolding production-grade NestJS applications and Turborepo monorepos. Built with Express, Fastify or native Node, Drizzle ORM, Better Auth, and contract-first oRPC end-to-end type safety.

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

Choose Codex, Claude Code, Cursor or Other, then choose the setup, HTTP adapter and authentication. A recognized active agent session skips the client question. All setups use PostgreSQL, Drizzle and Oxlint. Choose npm (default), pnpm or Bun, Oxfmt (default) or Prettier, and Zod Standard Schema (default) or class-validator for HTTP requests. The API documentation add-on offers Swagger UI or Scalar at `/docs` with the schema at `/openapi.json`. Documentation is off by default. Nest Config validates the API environment at startup with the Zod schema in `src/config/env.validation.ts` and exposes the parsed object under `env`. Drizzle Kit and the Better Auth CLI use the same schema. Better Nest runs the official initializers and installs Nest skills, plus the maintainer’s email/password and auth skills when Better Auth is selected. The confirmed stack lives in `.better-nest-my-api/better-nest.json` beside `BUILD.md` and the verifier. Keep this folder next to the app for resume and verification. The root package.json identifies the agent-first workflow so legacy add-on commands can recognize a cloned project.

New projects keep Drizzle schemas in `src/database/schema/` and migrations in `drizzle/`. Selecting Better Auth adds `src/auth/` for the Nest integration, shared configuration and CLI entry point. Its generated tables live in `src/database/schema/auth.schema.ts`. The session example is `GET /me` on `AppController`. Auth-free projects expose the public root and health endpoints.

For a scripted handoff, use `bn preview my-api --pm pnpm --formatter oxfmt --validation class-validator --docs scalar --auth better-auth --agent other --yes` with the built CLI on your PATH. Use `--no-git` to skip Git initialization or `--no-install` to leave install and runtime checks pending. Use `--agent codex --handoff` to configure Codex without launching it. Launching Codex requires an installed, signed-in CLI. Scripted launches use its configured execution permissions. The agent needs project write access and access to the npm registry and official sources. The manual handoff can resume a run blocked by local agent permissions.

For an agent-led setup, give your agent the packaged [Better Nest skill](packages/cli/agent/SKILL.md). It collects the same stack and tooling choices and then runs the same CLI. For a scripted native Node setup use `bn preview my-api --http node --auth better-auth --agent other --yes`. Fastify remains the default for scripted calls that omit `--http`.

The client choice determines the MCP file: Codex uses `.codex/config.toml`, Claude Code uses `.mcp.json`, and Cursor uses `.cursor/mcp.json`. Other agents receive URLs and commands in BUILD.md. A client may ask you to trust the project on first open. The build instructions also check the locked Drizzle Kit for its local MCP command before registering it. [Nest HTTP adapters](https://docs.nestjs.com/http/performance) · [Zod MCP](https://share.inkeep.com/zod/mcp) · [Better Auth MCP](https://better-auth.com/docs/ai-resources/mcp) · [Drizzle Kit MCP](https://orm.drizzle.team/docs/drizzle-kit-mcp)

To repeat a test with the same project name after removing the app, move the sibling `.better-nest-<name>/` folder to a backup location and run `bn preview <name>` again. The new preview uses the current CLI recipes.

After an interruption, run `bn resume my-api` from the directory containing the app and its sibling handoff folder. You can move the two folders together. It reuses the saved client and handoff mode. If an initializer was interrupted before publishing the project, resume restarts it in staging when the target is absent or empty. Use `bn resume my-api --handoff` to print the recovery instructions.

Run `bn verify` from the generated project or use the Node verifier included in the handoff. Verification requires the selected package manager, a compatible Node.js release and local Docker. The full-stack browser check also uses npm to install its temporary browser tooling. For new previews it uses an isolated clean copy and a disposable PostgreSQL database. It tests environment-file loading, schema regeneration, migration drift, lint, unit and end-to-end tests, production startup and database health. Automatic Codex builds also run verification on return from the agent. New full-stack previews check that Turbo passes database and session settings only to the API in development and production. They also exercise the home page in Chromium and start from injected API credentials with no API environment file. The verifier installs Playwright Core in a temporary directory. It can use local Chromium on Linux, an executable selected with BETTER_NEST_CHROMIUM, or a Playwright-managed Chromium download. The installed CLI runs its current checks. Running the Node verifier beside BUILD.md uses the checks shipped with that handoff. With Better Auth selected it also checks anonymous access, signup, signin and session identity.

### Setup coverage

| Layout                                    | Legacy CLI (`bn new`) | Agent-first preview (`bn preview`)                                                                                     |
| ----------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Standalone Nest API                       | Available             | Express, Fastify or native Node HTTP with PostgreSQL, Drizzle and the selected tooling. Optional Better Auth sessions. |
| Standalone Nest API + TanStack Router SPA | Available             | Deferred                                                                                                               |
| Turborepo with only the Nest API          | Available             | Deferred                                                                                                               |
| Turborepo with Next.js                    | Available             | Nest + Next.js App Router                                                                                              |
| Turborepo with TanStack Start             | Available             | Nest + TanStack Start SSR                                                                                              |
| Turborepo with TanStack Router SPA        | Available             | Deferred                                                                                                               |

Docker/Compose and Husky are the selectable legacy add-ons. The preview configures documentation MCPs automatically. Its database verifier uses local Docker.

On a local machine, build two fresh projects using the same CLI with `--auth better-auth` and `--auth none`. Run `bn verify` in each finished app. The verifier checks the selected dependencies, layout, database and routes, including the absence of auth in the plain API.

For the full-stack setup run `bn preview my-app --setup fullstack`. Select Next.js (the scripted default) or TanStack Start. For a scripted Start build use `bn preview my-app --setup fullstack --frontend tanstack-start --yes`. The official initializers create Nest in `apps/api` and the selected React framework in `apps/web`. The root owns the package-manager workspace, Turborepo, agent settings and the lockfile. Once the agent finishes, initialize the API environment, provision PostgreSQL and migrate as described in the generated README. Use the dev, build and start commands in the generated quickstart with the selected manager. With Better Auth selected, the public home page links signed-in users to `/dashboard`. Next.js uses Proxy for the cookie redirect. TanStack Start uses a server-validated route guard. The dashboard asks Nest to validate the session before showing the user’s email. Run `bn verify` from the workspace root to test this flow.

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
bun create better-nest@latest my-app \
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
