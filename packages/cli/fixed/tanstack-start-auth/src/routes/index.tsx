import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { AuthForm } from '../features/auth/auth-form'

export const Route = createFileRoute('/')({ component: Home })
function Home() {
  const [health, setHealth] = useState('Checking')
  useEffect(() => {
    fetch('/api/health')
      .then((r) => setHealth(r.ok ? 'API online' : 'API offline'))
      .catch(() => setHealth('API offline'))
  }, [])
  return (
    <main className="mx-auto max-w-lg p-6 md:py-16">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Workspace</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p>{health}</p>
          <AuthForm />
        </CardContent>
      </Card>
    </main>
  )
}
