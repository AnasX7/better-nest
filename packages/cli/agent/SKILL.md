---
name: better-nest
description: Scaffold a standalone Nest API or a full-stack Turborepo with the Better Nest CLI and verify the finished project.
---

Use the current client when known (codex, claude, or cursor). Otherwise ask which agent the user will use, including other. Ask for the project name and setup: Standalone Nest API or Full-stack Turborepo with Nest and Next.js. Then present the HTTP adapters shown by `bn preview --help`. Explain that Express matches the Nest starter, Fastify supports its plugin ecosystem, and native Node uses the built-in HTTP server. Ask whether the project needs Better Auth email/password sessions. Before confirmation, show the client, layout, adapter, auth, Git and installation preferences. List Zod Docs, Better Auth Docs when auth is selected, and Next DevTools for full-stack. Explain that Drizzle Kit MCP is added only if its installed CLI supports it. Show the destination for the selected client: Codex uses .codex/config.toml, Claude Code uses .mcp.json and Cursor uses .cursor/mcp.json. Other agents receive the URLs and commands in BUILD.md.

From the parent directory run `bn preview <name> --setup <standalone|fullstack> --http <adapter> --auth <better-auth|none> --agent <codex|claude|cursor|other> --handoff --yes` with the confirmed flags. Open the resulting BUILD.md, work inside the project, and run its verifier. For an interrupted build use `bn resume <name> --handoff` and read the saved handoff.
