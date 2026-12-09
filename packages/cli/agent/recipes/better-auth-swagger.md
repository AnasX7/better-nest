## Better Auth API documentation

Register openAPI from better-auth/plugins alongside the selected plugins only when Nest docs are enabled by the validated environment. The auth JSON is served at /api/auth/open-api/generate-schema and includes the configured auth plugins. Keep these docs on the existing HTTP base path. Verify that the auth docs routes return 404 when production docs are disabled.

With Swagger UI, serve the plugin’s own Scalar page at /api/auth/reference alongside Swagger at /docs. Allow its scripts using a fresh nonce on that response, retaining the other Helmet directives. For versions with a string nonce option, pass a getter backed by request-scoped AsyncLocalStorage, and run the next middleware inside that scope. Log both UI URLs after listen in development. Verify the authentication reference renders with its content security policy enforced.
