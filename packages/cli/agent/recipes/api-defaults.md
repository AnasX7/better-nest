## API defaults

Use `nestjs-pino`, `pino`, `pino-http` and `@nestjs/throttler` as direct API runtime dependencies. Resolve compatible releases with Nest and the selected adapter. Keep configuration in the API workspace. Register LoggerModule and ThrottlerModule in AppModule. In bootstrap use `bufferLogs: true` with the selected adapter and install `app.useLogger(app.get(Logger))` using Logger from nestjs-pino. Merge existing Nest options such as bodyParser. Use one HTTP request logger.

Use Pino JSON request completion logs on stdout. In LoggerModule.forRoot configure pinoHttp request and response serializers to allow only request id, method, path without its query string, and response statusCode. Keep credentials, headers (including Authorization, Cookie and Set-Cookie), bodies and query values out of logs. Preserve numeric level and HTTP status on failures.

```ts
LoggerModule.forRoot({
  pinoHttp: {
    serializers: {
      req: (req) => ({
        id: req.id,
        method: req.method,
        url: req.url?.split('?')[0],
      }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  },
})
```

In the shared envSchema validate RATE_LIMIT_MAX and RATE_LIMIT_TTL_MS as positive integers with defaults 100 and 60000. Use ThrottlerModule.forRootAsync with ConfigService and the validated env. Return `[{ limit: env.RATE_LIMIT_MAX, ttl: env.RATE_LIMIT_TTL_MS }]`. Register ThrottlerGuard once through APP_GUARD so Nest controller routes return 429 when the limit is exceeded. Use the adapter's client IP and default in-memory storage. Document that limits apply per client, handler and process. Leave proxy trust at the adapter default. Keep requests to distinct controllers independent.

Register Helmet before mounting any selected documentation routes and before listening. Keep the default Content-Security-Policy and other security headers on API responses, including 429 responses. Document the rate limit settings in .env.example and the quickstart. Forward API runtime settings to the API's dev and start tasks in a monorepo.
