## Better Auth on native Node HTTP

Use `bodyParser: false` for the Nest application and e2e bootstrap so Better Auth receives the original request stream. The tested integration (@thallesp/nestjs-better-auth 2.8.0) uses Express 5 body-parsing middleware on its non-Fastify path. Declare express as a direct runtime dependency for this version and use NodeAdapter as the sole Nest platform. Check the installed integration when updating versions. Exercise anonymous GET /api/me, email signup, signin, the session cookie and authenticated GET /api/me over HTTP.
