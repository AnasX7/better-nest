import {
  Inject,
  Injectable,
  StreamableFile,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { map } from 'rxjs'

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  constructor(@Inject(Reflector) private reflector: Reflector) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const targets = [ctx.getHandler(), ctx.getClass()]
    const http = ctx.switchToHttp()
    if (
      this.reflector.getAllAndOverride('response:skip', targets) ||
      http.getRequest().method === 'HEAD'
    )
      return next.handle()
    const message =
      this.reflector.getAllAndOverride<string>('response:message', targets) ??
      'OK'
    return next
      .handle()
      .pipe(
        map((data) =>
          data instanceof StreamableFile ||
          [204, 304].includes(http.getResponse().statusCode)
            ? data
            : { message, data: data ?? null },
        ),
      )
  }
}
