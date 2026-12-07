## Enable API docs in production

In the shared Zod envSchema add the following fields to the validated object.

```ts
NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
ENABLE_DOCS: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
```

After configuring the logger and Helmet, call the helper in `src/common/openapi/setup-openapi.ts` only when `env.NODE_ENV !== 'production' || env.ENABLE_DOCS`. Create the document after configureRouting(app) using the default global prefix handling. Keep the docs mount independent of the global prefix (leave useGlobalPrefix disabled). Verify the spec describes GET /api and GET /health, plus GET /api/me when auth is selected. Gate the entire setup, including the OpenAPI document, UI and static assets. Keep `ENABLE_DOCS=false` in the API's .env.example. With NODE_ENV=production the operator must explicitly set ENABLE_DOCS=true and restart the API to publish docs.
