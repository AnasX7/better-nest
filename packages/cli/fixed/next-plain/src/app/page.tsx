'use client'
import { useEffect, useState } from 'react'

export default function Home() {
  const [health, setHealth] = useState('Checking')
  useEffect(() => {
    fetch('/api/health').then((r) =>
      setHealth(r.ok ? 'API online' : 'API offline'),
    )
  }, [])
  return (
    <main>
      <h1>Workspace</h1>
      <p>{health}</p>
    </main>
  )
}
