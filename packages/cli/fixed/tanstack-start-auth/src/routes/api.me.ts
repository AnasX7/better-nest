import { createFileRoute } from '@tanstack/react-router'

import { forward } from '../lib/nest.server'

export const Route = createFileRoute('/api/me')({
  server: {
    handlers: {
      GET: ({ request }) => forward(request, '/api/me'),
    },
  },
})
