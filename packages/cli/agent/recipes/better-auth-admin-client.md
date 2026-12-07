## Better Auth admin client

Add `adminClient()` from `better-auth/client/plugins` to the existing React client in apps/web/src/lib/auth-client.ts so the user can call `authClient.admin.listUsers()`. Use the existing same-origin auth proxy and cookie session. No admin dashboard or additional Nest controller is required.
