## Better Auth sessions

Use the official Better Auth documentation MCP and skills listed on the AI resources page when available. Its documentation is the fallback. Follow the Nest integration and Drizzle adapter instructions for the resolved versions. Check the Nest integration package's own peers and Fastify support before adopting it.

Mount email/password sign-up and sign-in under /api/auth, reuse the app's database provider, and include generated auth tables in the Drizzle migrations. Read BETTER_AUTH_URL and BETTER_AUTH_SECRET from the environment. Implement GET /me through session validation. Return 401 for an anonymous request and a JSON object with the signed-in user's email for an authenticated request.
