import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

async function SessionDashboard() {
  const cookie = (await headers()).get('cookie') ?? ''
  const url = new URL(
    '/api/me',
    process.env.API_ORIGIN ?? 'http://localhost:3001',
  )
  const response = await fetch(url, {
    headers: { cookie },
    cache: 'no-store',
    redirect: 'error',
  })
  if (response.status === 401) redirect('/')
  if (!response.ok) throw new Error('Could not load the session')
  const user = await response.json()
  if (typeof user?.email !== 'string')
    throw new Error('Invalid session response')
  return (
    <main className="mx-auto max-w-lg p-6 md:py-16">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Dashboard</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p>{user.email}</p>
        </CardContent>
      </Card>
    </main>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <SessionDashboard />
    </Suspense>
  )
}
