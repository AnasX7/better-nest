## Enable API docs in production

In the shared Zod envSchema add the following fields to the validated object.

```ts
NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
ENABLE_DOCS: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
```

After configuring the logger and Helmet, call the helper in `src/common/openapi/setup-openapi.ts` only when `env.NODE_ENV !== 'production' || env.ENABLE_DOCS`. Create the document after app.setGlobalPrefix using the default global prefix handling. Keep the docs mount independent of the global prefix (leave useGlobalPrefix disabled). Verify the spec describes GET /api and GET /health, plus GET /api/me when auth is selected. Gate the entire setup, including the OpenAPI document, UI and static assets. Keep `ENABLE_DOCS=false` in the API's .env.example. With NODE_ENV=production the operator must explicitly set ENABLE_DOCS=true and restart the API to publish docs.

Use the same controllers for Swagger UI and Scalar. Nest discovers routes, tags and parameters from the existing decorators. For either validator, enable the official [Swagger CLI plugin](https://docs.nestjs.com/openapi/cli-plugin) with ESM-compatible imports in nest-cli.json so Nest documents the normal success status alongside explicit errors. With Zod, let @nestjs/swagger read the Standard Schema from `@Query({ schema })` and `@Body({ schema })`. With class-validator, export the greeting query and Posts DTO classes from `*.dto.ts` files. Check the compiled spec for the optional name query and the selected Posts request bodies.

Add a short `@ApiServiceUnavailableResponse({ description: 'Database unavailable' })` to PostgreSQL readiness. With Better Auth, use `@ApiUnauthorizedResponse({ description: 'Sign-in required' })` on GET /api/me and once on the protected Posts controller if selected.

Name each controller group with @ApiTags (Application, Health, Posts) and each operation with a short @ApiOperation summary, for example “Create a post”. Keep validation in the existing DTO. Add useful field examples with @ApiProperty or @ApiPropertyOptional on class DTOs, or .meta({ example }) on Zod fields. Give the class-based create and update DTOs public names CreatePostRequest and UpdatePostRequest with @ApiSchema. Keep status, type and validation metadata inferred whenever possible. Add the active /docs URL to the development startup log.
