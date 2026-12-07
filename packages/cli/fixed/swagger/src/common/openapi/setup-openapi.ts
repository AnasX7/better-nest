import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

export function setupOpenApi(app: INestApplication) {
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Example').setVersion('1').build(),
  )
  SwaggerModule.setup('docs', app, doc, { jsonDocumentUrl: '/openapi.json' })
}
