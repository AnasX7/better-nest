## No database

Use the shared API env schema and the Nest ConfigModule. Keep GET /health as a public liveness check that returns HTTP 200 and a small JSON status from the health controller. Exercise it in the generated tests without an external service.

Omit the database and auth modules, ORM and driver packages, migrations, CLI env helper, database scripts, credentials, database tooling and service provisioning. For a full-stack project, keep the web health view and proxy. Leave session UI and routes out of the web app. Verify that the quickstart works with just the selected package manager and Node.
