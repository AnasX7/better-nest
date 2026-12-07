import { createFileRoute } from '@tanstack/react-router'

import { forward } from '../lib/nest.server'

export const Route = createFileRoute('/docs/$')({
  server: {
    handlers: {
      GET: ({ request }) => forward(request, new URL(request.url).pathname),
    },
  },
})
