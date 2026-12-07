import { createFileRoute } from '@tanstack/react-router'

import { forward } from '../lib/nest.server'

export const Route = createFileRoute('/api/posts/')({
  server: {
    handlers: {
      GET: ({ request }) => forward(request, '/api/posts'),
      POST: ({ request }) => forward(request, '/api/posts'),
    },
  },
})
