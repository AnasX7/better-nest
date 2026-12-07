## PostgreSQL in Compose

Use the official PostgreSQL image with a supported major, a named data volume at that major's documented data location, and a pg_isready healthcheck. Keep the database on the internal network. Have env:init generate a URL-safe random POSTGRES_PASSWORD in the ignored API .env for Compose. Preserve existing values on repeat runs. Document the setting in .env.example without a credential. Set the internal DATABASE_URL for api and migrate using that password and the service hostname db. Keep the host development URL usable outside Compose. Pass only the settings each service needs.

Build a separate migrate target from the API Dockerfile. Include the pinned package manager, ORM CLI, its config and imports, schema files, and committed migrations. Run the confirmed db:migrate script once per startup as a one-shot service after db is healthy. Gate api on service_completed_successfully. A failing migration must block API startup. Keep the migration CLI out of the final API image.

Smoke-test on an empty disposable volume. Confirm the migration exits zero and /health can query the database. Restart the stack with the same volume and confirm data survives. When auth is selected, sign up through the published origin before restarting and sign in with that account afterwards. Use the browser-facing origin for BETTER_AUTH_URL.
