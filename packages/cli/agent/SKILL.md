---
name: better-nest
description: Scaffold a standalone Nest API or a full-stack Turborepo with the Better Nest CLI and verify the finished project.
---

Ask for the project name and setup: Standalone Nest API or Full-stack Turborepo with Nest and Next.js. Then present the HTTP adapters shown by `bn preview --help`. Explain that Express matches the Nest starter, Fastify supports its plugin ecosystem, and native Node uses the built-in HTTP server. Ask whether the project needs Better Auth email/password sessions. Confirm the choices together with Git and installation preferences. Project MCPs and Nest skills are configured automatically.

From the parent directory run `bn preview <name> --setup <standalone|fullstack> --http <adapter> --auth <better-auth|none> --agent manual --yes` with the confirmed flags. Open the resulting BUILD.md, work inside the project, and run its verifier. For an interrupted build use `bn resume <name> --agent manual` and read the saved handoff.
