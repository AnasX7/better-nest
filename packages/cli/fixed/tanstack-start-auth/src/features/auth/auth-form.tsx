import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { authClient } from '../../lib/auth-client'

export function AuthForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [identity, setIdentity] = useState('')
  const [error, setError] = useState('')

  async function submit(signUp: boolean) {
    setIdentity('')
    setError('')
    try {
      const result = signUp
        ? await authClient.signUp.email({
            email,
            password,
            name: 'Local developer',
          })
        : await authClient.signIn.email({ email, password })
      if (result.error) throw new Error()
      const me = await fetch('/api/me')
      if (!me.ok) throw new Error()
      setIdentity((await me.json()).email)
    } catch {
      setError('Authentication failed')
    }
  }

  return (
    <>
      <label>
        Email
        <input value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Password
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <button onClick={() => submit(true)}>Sign up</button>
      <button onClick={() => submit(false)}>Sign in</button>
      {error && <p role="alert">{error}</p>}
      {identity && (
        <>
          <p>Signed in as {identity}</p>
          <Link preload={false} to="/dashboard">
            Dashboard
          </Link>
        </>
      )}
    </>
  )
}
