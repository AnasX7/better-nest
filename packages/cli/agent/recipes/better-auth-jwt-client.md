## Request JWTs from the web client

Add `jwtClient()` from `better-auth/client/plugins` to the existing React client in apps/web/src/lib/auth-client.ts alongside the other selected client plugins. Use `authClient.token()` when a signed-in user needs a token for another service. Forward GET /api/auth/token with the session cookie through the existing same-origin proxy, and allow anonymous GET /api/auth/jwks. Preserve private, uncached token responses. Keep the dashboard on its existing cookie flow.
