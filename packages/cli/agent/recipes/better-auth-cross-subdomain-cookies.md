## Share sign-in across subdomains

Add these optional fields to the existing Zod settings object in src/config/env.validation.ts:

```ts
BETTER_AUTH_COOKIE_DOMAIN: z.hostname().toLowerCase().optional(),
BETTER_AUTH_TRUSTED_ORIGINS: z.string().optional().refine(
  (value) => !value || value.split(',').every((entry) => {
    const url = URL.parse(entry)
    return url !== null && ['https:', 'http:'].includes(url.protocol)
      && url.origin === entry && !entry.includes('*')
  }),
  'Use exact HTTP(S) origins separated by commas, without spaces or wildcards.',
),
```

Apply the following refinement to that object before the existing preprocessing. Keep Nest and the CLI on the same schema.

```ts
.refine(({ BETTER_AUTH_URL, BETTER_AUTH_COOKIE_DOMAIN: domain }) => {
  if (!domain) return true
  const host = URL.parse(BETTER_AUTH_URL)?.hostname
  return host === domain || host?.endsWith('.' + domain) === true
}, {
  path: ['BETTER_AUTH_COOKIE_DOMAIN'],
  message: 'Use the auth hostname or its parent domain.',
})
```

In the existing createAuth factory, merge this option into betterAuth. Keep the existing database, plugins and validated `env: Env` parameter.

```ts
advanced: env.BETTER_AUTH_COOKIE_DOMAIN
  ? { crossSubDomainCookies: { enabled: true, domain: env.BETTER_AUTH_COOKIE_DOMAIN } }
  : undefined,
```

Better Auth 1.7.29 reads BETTER_AUTH_TRUSTED_ORIGINS as a comma-separated list and trusts its base URL's origin. Confirm that behavior with the installed release. If it does not read the variable, pass the validated list via trustedOrigins. Keep Better Auth's origin checks and cookie security defaults. The same-origin frontend proxy must preserve the incoming Origin and Set-Cookie headers.

In the API .env.example include these as comments so a fresh localhost setup gets a host-only cookie:

```dotenv
# BETTER_AUTH_COOKIE_DOMAIN=example.com
# BETTER_AUTH_TRUSTED_ORIGINS=https://admin.example.com
```

Deployment uses a public BETTER_AUTH_URL such as https://app.example.com. All sibling apps must proxy to the same auth service. The cookie covers every subdomain under the configured parent, so choose the narrowest domain whose subdomains you trust. A trusted origin only authorizes requests; it does not narrow the cookie's domain.
