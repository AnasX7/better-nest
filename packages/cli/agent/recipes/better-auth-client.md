## Better Auth React client

Install `better-auth` as a runtime dependency of `apps/web` using the same release as the API. Create the shared client in `apps/web/src/lib/auth-client.ts` following the maintainer’s React example:

```ts
import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient()
```

Import this client in the auth form and use `authClient.signUp.email(...)` and `authClient.signIn.email(...)`. The web app forwards same-origin requests under `/api/auth` to Nest, so the client uses its default base URL and path. After a successful action read `/api/me` to display the signed-in email.

## Dashboard and session redirects

Keep the home page public. After successful signup or signin, show the verified email and a Dashboard link to `/dashboard`.
