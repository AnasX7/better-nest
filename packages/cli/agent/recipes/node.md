## NestJS with native Node HTTP

Use @nestjs/platform-node and compatible Nest packages (12.3 or newer). Import NodeAdapter from @nestjs/platform-node. In bootstrap(), let TypeScript infer the application type with `const app = await NestFactory.create(AppModule, new NodeAdapter(), { bufferLogs: true })`. Omit the application type argument and its type import. In e2e tests use `moduleFixture.createNestApplication(new NodeAdapter())`. When Better Auth is selected, add `bodyParser: false` to the options after the adapter in both calls. Use node:http-compatible middleware. Exercise real requests and check app.getHttpAdapter().getType() is node.

Install helmet and use app.use(helmet()) on the native Node request/response pair before mounting docs.
