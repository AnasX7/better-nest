## PostgreSQL with Drizzle

Use DATABASE_URL to configure one application database provider and the migration runner. Generate and include executable SQL migrations plus Drizzle metadata. The db:migrate script must apply committed migrations on an empty PostgreSQL database. Close the pool when the application shuts down. GET /health must query the database and report success only when that query works.
