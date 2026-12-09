## NestJS with Fastify

Use the Nest Fastify adapter and a NestFastifyApplication. Match the adapter's declared Nest and Fastify ranges. Apply Fastify-compatible plugins and request/response handling. Use the official integration guide and the documentation for the selected Fastify major.

Check app.getHttpAdapter().getType() is fastify in the e2e tests.

Install fastify at the version used by @nestjs/platform-fastify and the matching @fastify/helmet. Import { fastify } from fastify. Inside bootstrap, pass `new FastifyAdapter(fastify().register(fastifyHelmet))` directly to NestFactory.create. Nest registers its middleware plugin during creation. Registering Helmet first ensures its headers also reach middleware-served responses such as Scalar. Keep Fastify request logging disabled when nestjs-pino owns it.
