## Shared Posts CRUD

Create src/posts/posts.module.ts, posts.controller.ts and posts.service.ts. Import PostsModule in AppModule and DatabaseModule in PostsModule. Keep request DTOs in src/posts/dto/create-post.dto.ts and update-post.dto.ts. Use the already selected global pipe and response format. Keep the feature in the API workspace.

Expose five operations on @Controller('posts') under the global /api prefix. POST creates and returns a post (201), GET lists posts (200, an array), GET :id returns one (200), PATCH :id updates supplied fields and returns the updated row (200), DELETE :id returns an empty 204. Use a database-generated UUID id and required title (1–120 characters) and content (1 or more characters). Treat id as read-only. Validate IDs with ParseUUIDPipe, reject null fields, unknown input keys and an empty patch with 400. For valid but missing IDs return 404 on read, update and delete. Keep queries in PostsService and persist writes in the selected PostgreSQL database.

Use the existing global session guard on all five routes when Better Auth is enabled. Every signed-in user may read, edit or delete any post. Omit anonymous decorators, author IDs, ownership checks and role checks. With auth disabled all five routes are public. Describe the selected access policy in the README. Include CRUD, validation and missing-record coverage in test/posts.e2e-spec.ts.
