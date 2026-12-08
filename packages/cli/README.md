![Better Nest CLI with the red NestJS logo](https://raw.githubusercontent.com/AnasX7/better-nest/main/assets/better-nest.webp)

# Better Nest

Build a NestJS API on its own or pair it with Next.js or TanStack Start in a Turborepo. Choose your stack in the terminal, or use the `/better-nest` skill in Codex.

[![npm version](https://img.shields.io/npm/v/create-better-nest)](https://www.npmjs.com/package/create-better-nest)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/AnasX7/better-nest/blob/v2.0.0/LICENSE)
![Repository views](https://komarev.com/ghpvc/?username=AnasX7-better-nest&label=Repository+views&color=red&style=flat)

## Quick start

Use **Node.js 24.15+ (LTS releases)**.

```sh
npm install --global create-better-nest
bn new my-app
```

The full command is `better-nest new my-app`. You can also use `bn my-app` as a shortcut.

For a one-time run, choose either command.

```sh
npx create-better-nest@latest new my-app
# or with Bun
bunx create-better-nest@latest new my-app --pm bun
```

Choose your stack in the prompts. Open `my-app/README.md` for the exact startup command and any database migrations your choices require.

For a standalone API with npm and no database, run these three commands.

```sh
npx create-better-nest@latest new my-api --setup standalone --db none --pm npm --yes
cd my-api
npm run start:dev
```

Visit [the greeting](http://localhost:3000/api) or [the health endpoint](http://localhost:3000/health).

## Scaffold modes

| Mode            | Command                      | How it builds                                                                                                             |
| --------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Fixed (default) | `bn new my-app`              | Generates from bundled templates with pinned dependencies.                                                                |
| Agent           | `bn new my-app --mode agent` | Uses official framework initializers and gives your coding agent the integration and verification steps for your choices. |

## Use the Codex skill

Install the skill once on the machine where Codex runs.

```sh
npx --yes create-better-nest@latest skill install codex
```

The skill uses `bn` when available and falls back to `npx`. To update an existing copy, rerun the install command with `--force`.

Open a new Codex chat in the parent folder and select `/better-nest`. Pick your stack and confirm once. Codex scaffolds and verifies the project in the same chat. For agent-mode PostgreSQL verification, have Docker running.

## Stack choices

|                | Options                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Layout         | Standalone Nest API or full-stack Turborepo with Next.js or TanStack Start                                                   |
| HTTP adapter   | Fastify, Express, or native Node                                                                                             |
| Database       | PostgreSQL with Drizzle or Prisma 7, or no database                                                                          |
| Authentication | Optional Better Auth with PostgreSQL. Add bearer tokens, admin, JWT/JWKS, or cross-subdomain cookies.                        |
| API            | Zod or class-validator, native or standardized responses, optional Swagger UI or Scalar, optional Posts CRUD with PostgreSQL |
| Tooling        | npm, pnpm, or Bun. Oxlint with Oxfmt or Prettier. Optional Docker Compose and Husky pre-commit hooks.                        |

Every API includes Pino logging, Helmet, and global rate limiting. Run `bn --help` to see the flags for scripting your choices.

[Changelog](https://github.com/AnasX7/better-nest/blob/main/packages/cli/CHANGELOG.md) · [Report an issue](https://github.com/AnasX7/better-nest/issues) · [MIT license](https://github.com/AnasX7/better-nest/blob/v2.0.0/LICENSE)
