import { createFileRoute } from '@tanstack/react-router'

import { forward } from '../lib/nest.server'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: ({ request }) => forward(request, '/health'),
    },
  },
})
