## Full-stack containers

Use apps/api/Dockerfile and apps/web/Dockerfile, both with the repository root as build context. Copy the root lockfile, workspace definition, manager settings and each required workspace manifest before installing. Build each image for its own app and transitive workspace dependencies. Use a supported workspace filter or Turborepo prune --docker when it preserves the selected manager's lockfile. Verify the runtime tree includes both hoisted and workspace-local dependencies. Ship the frontend's production server output and static assets.

Keep the API internal on port 3001. Start web after the API healthcheck succeeds. The public web service listens on port 3000 and forwards same-origin API requests to http://api:3001. Keep the upstream address server-side. Pass API secrets only to services that read them. Probe the published /api/health through the web service and check the home page loads. With Better Auth, exercise the proxy's session cookie on /api/me.
