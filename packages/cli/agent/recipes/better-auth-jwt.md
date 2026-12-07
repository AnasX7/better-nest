## JWT issuance and public signing keys

In src/auth/auth.ts import `jwt` from `better-auth/plugins`. Add this entry to the plugins array in the existing `createAuth` factory alongside all other selected plugins.

```ts
jwt({
  disableSettingJwtHeader: true,
  jwt: { definePayload: () => ({}) },
})
```

Use the plugin's session-protected GET /api/auth/token and public GET /api/auth/jwks. Issue JWTs on explicit request. Keep browser sessions and /api/me on the existing guard. The built-in claims include the user ID as sub, issuer, audience and expiry. Keep profile data and roles out of the payload. Reuse the validated BETTER_AUTH_URL as Better Auth's baseURL.

Run the locked Better Auth schema generator against the shared factory, then generate and commit the selected ORM's migration for the jwks table. Keep its model with the other generated auth models. Let Better Auth manage the signing keys in PostgreSQL. The consuming service can cache the public JWKS and verify signature, issuer, audience and expiry using jose. Never print issued tokens or key material.
