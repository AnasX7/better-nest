## Better Auth user administration

In src/auth/auth.ts import `admin` from `better-auth/plugins` and add `admin()` to the plugins array in the existing `createAuth` factory. Keep other selected plugins in that array. Use the built-in user and admin roles and the plugin's own endpoints under /api/auth/admin. Leave public signups on the default user role. Do not seed an administrator or accept public role assignments.

Generate the auth schema from this same factory with the locked Better Auth CLI, then generate the selected ORM's migration. The plugin adds role and ban fields on the user and impersonation metadata on the session. Keep these in the ORM's existing generated auth schema. Keep the one-time, account-ID-based first-admin instructions in the project README.
