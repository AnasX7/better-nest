import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const target = new URL(
          '/health',
          process.env.API_ORIGIN ?? 'http://localhost:3001',
        )
        target.search = new URL(request.url).search
        const upstream = await fetch(target, { redirect: 'manual' })
        return new Response(upstream.body, {
          status: upstream.status,
          headers: {
            'content-type':
              upstream.headers.get('content-type') ?? 'application/json',
            'cache-control': 'no-store',
          },
        })
      },
    },
  },
})
