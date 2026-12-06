import { createFileRoute } from '@tanstack/react-router'

import { useEffect, useState } from 'react'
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
    <main>
      <h1>Workspace</h1>
      <p>{health}</p>
      <AuthForm />
    </main>
  )
}
