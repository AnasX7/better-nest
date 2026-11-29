## Better Auth React client

Install `better-auth` as a runtime dependency of `apps/web` using the same release as the API. Create the shared client in `apps/web/src/lib/auth-client.ts` following the maintainer’s React example:

```ts
import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient()
```

Import this client in the auth form and use `authClient.signUp.email(...)` and `authClient.signIn.email(...)`. The existing Next.js rewrite forwards same-origin requests under `/api/auth` to Nest, so the client uses its default base URL and path. After a successful action read `/api/me` to display the signed-in email.

## Dashboard and session redirects

Keep the home page public. After successful signup or signin, show the verified email and a Dashboard link to `/dashboard`.

Create `apps/web/src/proxy.ts` beside `src/app`. Export the named Next.js `proxy` function, use `getSessionCookie(request)` from `better-auth/cookies` with the configured cookie naming, and scope the matcher to `/dashboard/:path*`. Redirect requests without the cookie to `/`. Pass other matching requests through for server-side session validation.

Create `apps/web/src/app/dashboard/page.tsx` as a Server Component. On every request, read the incoming Cookie header with Next's request APIs and forward it only to the configured Nest `API_ORIGIN` (default `http://localhost:3001`) at `/me`. Use `cache: 'no-store'` and reject unexpected upstream redirects. Redirect a Nest 401 to `/`. Handle other upstream failures as errors. Only render the Dashboard heading and the current user's email after Nest returns a valid identity. With Next Cache Components enabled, put the request-dependent content under Suspense with a neutral loading fallback. Keep the browser auth client and API rewrites in their existing roles.
