import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authClient } from '../../lib/auth-client'

export function AuthForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [identity, setIdentity] = useState('')
  const [error, setError] = useState('')

  const [pending, setPending] = useState(false)

  async function submit(signUp: boolean) {
    setPending(true)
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
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const button = (event.nativeEvent as SubmitEvent).submitter
        void submit(button?.getAttribute('value') === 'signup')
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" value="signin" disabled={pending}>
          Sign in
        </Button>
        <Button
          type="submit"
          value="signup"
          variant="outline"
          disabled={pending}
        >
          Sign up
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {identity && (
        <>
          <p>Signed in as {identity}</p>
          <Link preload={false} to="/dashboard">
            Dashboard
          </Link>
        </>
      )}
    </form>
  )
}
