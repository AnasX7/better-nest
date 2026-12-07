## Pre-commit checks

The handoff includes one root .husky/pre-commit, the selected manager's lint:staged script and hook dev dependencies. Use the installed Husky and lint-staged versions and check their Node engines. Install from the workspace root. With --no-install, keep setup pending until the first development install. For a normal install confirm that Git's core.hooksPath points to the project-local Husky hooks.

Keep Oxlint --fix and the selected formatter in an ordered task array for staged JS/TS files. The separate formatter-only pattern covers Markdown, CSS and selected manifests. Keep lint-staged's default stash and partially staged file handling. Run on the filenames lint-staged passes. Use workspace-local configs for API and web so each uses its own ignore patterns. Preserve exclusions for generated code, migrations, lockfiles, and build output when adjusting app configs. Keep the staged checks fast.

If Docker is selected, copy .husky/install.mjs before the package install layer. The prepare script skips hook installation in production, with HUSKY=0, or outside a Git checkout. Keep Git and development tooling out of the runtime image.
