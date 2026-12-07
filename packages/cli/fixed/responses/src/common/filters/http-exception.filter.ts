import {
  Catch,
  Inject,
  Logger,
  HttpException,
  type ArgumentsHost,
} from '@nestjs/common'
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core'
import { STATUS_CODES } from 'node:http'

@Catch()
export class HttpExceptionFilter extends BaseExceptionFilter {
  constructor(@Inject(HttpAdapterHost) private host: HttpAdapterHost) {
    super(host.httpAdapter)
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const adapter = this.host.httpAdapter
    const response = host.switchToHttp().getResponse()
    if (adapter.isHeadersSent(response)) {
      adapter.end(response)
      return
    }
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : this.isHttpError(exception)
          ? exception.statusCode
          : 500
    let body: {
      message: string
      errors?: { field: string; message: string }[]
    } = {
      message: STATUS_CODES[status] ?? 'Error',
    }
    if (status < 500 && exception instanceof HttpException) {
      const payload = exception.getResponse()
      if (typeof payload === 'string') body.message = payload
      else if ('message' in payload && typeof payload.message === 'string') {
        body.message = payload.message
        if (
          status === 400 &&
          'errors' in payload &&
          Array.isArray(payload.errors)
        )
          body.errors = payload.errors.map(({ field, message }) => ({
            field,
            message,
          }))
      }
    } else if (status === 500) {
      new Logger('HttpExceptionFilter').error(exception)
      body = { message: 'Internal server error' }
    }
    adapter.reply(response, body, status)
  }
}
