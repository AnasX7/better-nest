## NestJS with native Node HTTP

Use @nestjs/platform-node and compatible Nest packages (12.3 or newer). Create a NestNodeApplication with an explicit new NodeAdapter() in both the application and e2e bootstrap. Use node:http-compatible middleware. Exercise real requests and check app.getHttpAdapter().getType() is node.
