import { createFileRoute } from '@tanstack/react-router'

import { forward } from '../lib/nest.server'

export const Route = createFileRoute('/api/posts/$id')({
  server: {
    handlers: {
      GET: ({ request }) => forward(request, new URL(request.url).pathname),
      PATCH: ({ request }) => forward(request, new URL(request.url).pathname),
      DELETE: ({ request }) => forward(request, new URL(request.url).pathname),
    },
  },
})
