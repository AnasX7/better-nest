import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

export const referenceNonce = new AsyncLocalStorage<string>()

export function allowReferenceScripts(
  _req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) {
  const nonce = randomBytes(18).toString('base64')
  const policy = String(
    res.getHeader('content-security-policy') ?? "default-src 'self'",
  )
  res.setHeader(
    'Content-Security-Policy',
    policy.replace(/(?:^|;)script-src [^;]*/, '') +
      ";script-src 'self' 'nonce-" +
      nonce +
      "'",
  )
  referenceNonce.run(nonce, next)
}
