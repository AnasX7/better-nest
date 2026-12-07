import { createFileRoute } from '@tanstack/react-router'

import { forward } from '../lib/nest.server'

export const Route = createFileRoute('/openapi.json')({
  server: {
    handlers: {
      GET: ({ request }) => forward(request, '/openapi.json'),
    },
  },
})
