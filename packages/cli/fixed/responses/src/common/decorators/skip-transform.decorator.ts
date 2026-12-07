import {
  applyDecorators,
  Catch,
  Inject,
  SetMetadata,
  UseFilters,
} from '@nestjs/common'
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core'

@Catch()
class NativeFilter extends BaseExceptionFilter {
  constructor(@Inject(HttpAdapterHost) host: HttpAdapterHost) {
    super(host.httpAdapter)
  }
}
export const SkipTransform = () =>
  applyDecorators(SetMetadata('response:skip', true), UseFilters(NativeFilter))
