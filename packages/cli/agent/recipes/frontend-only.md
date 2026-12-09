# Standalone web project

Project directory relative to this guide: ..

Read the confirmed settings in `better-nest.json` beside this guide. The official shadcn CLI initialized the selected framework. Keep the package manifest, source, lockfile and framework configuration at this repository root. Build on the generated Card, theme, Tailwind stylesheet and `components.json`.

Check the framework's current engines and peers before installing from the repository root with the selected package manager. Honor the Docker, Git and pre-commit selections. With installation enabled, install the dependencies and format the finished project. For TanStack Start, run `npx --yes @tanstack/intent install --map` from the repository root after installation. With `--no-install`, generate only the root lockfile using the selected manager and format using its package runner.

Finish with `node .better-nest/verify.mjs --finish` from the project root. The verifier checks the selected framework and standalone layout. With installation enabled it also lints, checks formatting, builds and requests the production homepage.

- [shadcn CLI](https://ui.shadcn.com/docs/cli)
- [Next.js App Router](https://nextjs.org/docs/app)
- [TanStack Start](https://tanstack.com/start/latest/docs/framework/react/overview)
