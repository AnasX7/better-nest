import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

async function SessionDashboard() {
  const cookie = (await headers()).get('cookie') ?? ''
  const url = new URL('/me', process.env.API_ORIGIN ?? 'http://localhost:3001')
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
    <main>
      <h1>Dashboard</h1>
      <p>{user.email}</p>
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
