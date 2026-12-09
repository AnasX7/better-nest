## Better Auth API documentation

Register openAPI from better-auth/plugins alongside the selected plugins only when Nest docs are enabled by the validated environment. The auth JSON is served at /api/auth/open-api/generate-schema and includes the configured auth plugins. Keep these docs on the existing HTTP base path. Verify that the auth docs routes return 404 when production docs are disabled.

With Scalar, set disableDefaultReference: true and pass two sources to the existing nonce-aware apiReference middleware: Application API (slug api, URL /openapi.json) and Authentication (slug auth, URL /api/auth/open-api/generate-schema). Verify both sources render in the browser at /docs. Identify both sources on the development docs log line.
