import { createFileRoute, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import {
  getRequestHeader,
  setResponseHeader,
} from '@tanstack/react-start/server'

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { nestUrl } from '../lib/nest.server'

const readIdentity = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  const me = await fetch(nestUrl('/api/me'), {
    headers: { cookie: getRequestHeader('cookie') ?? '' },
    redirect: 'error',
    cache: 'no-store',
  })
  if (me.status === 401) return null
  if (!me.ok) throw new Error('Unable to load dashboard')
  const user = await me.json()
  if (typeof user.email !== 'string') throw new Error('Invalid identity')
  return { email: user.email as string }
})
export const Route = createFileRoute('/dashboard')({
  beforeLoad: async () => {
    const identity = await readIdentity()
    if (!identity) throw redirect({ to: '/' })
    return { identity }
  },
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  component: Dashboard,
})
function Dashboard() {
  const { identity } = Route.useRouteContext()
  return (
    <main className="mx-auto max-w-lg p-6 md:py-16">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Dashboard</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p>{identity.email}</p>
        </CardContent>
      </Card>
    </main>
  )
}
