## Bearer tokens for API clients

In src/auth/auth.ts import `bearer` from `better-auth/plugins` and register `bearer()` in the existing betterAuth plugins array inside createAuth. This built-in plugin uses the same session, database and community Nest guard as cookie sign-in. Keep the browser auth client on cookies. No extra schema, secret, controller or guard is needed.

The signed-in API client reads the opaque `set-auth-token` response header from POST /api/auth/sign-in/email. Send the value verbatim as `Authorization: Bearer <token>` on GET /api/me. Keep tokens out of output, logs, URLs and browser storage. In full-stack setups, preserve Authorization when forwarding session/auth requests to the configured Nest origin and pass set-auth-token back on auth responses, alongside Set-Cookie. Keep the existing cache and redirect protections.

Extend the session e2e test with a request carrying only the bearer header, compare the returned email with the signed-in user, and assert that an invalid token returns 401. Keep the independent cookie-only assertion.
