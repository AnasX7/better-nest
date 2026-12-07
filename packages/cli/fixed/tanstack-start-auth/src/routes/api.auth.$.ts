import { createFileRoute } from '@tanstack/react-router'

import { forward } from '../lib/nest.server'

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => forward(request, new URL(request.url).pathname),
      POST: ({ request }) => forward(request, new URL(request.url).pathname),
    },
  },
})
