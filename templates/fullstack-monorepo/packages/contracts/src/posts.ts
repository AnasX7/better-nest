import { z } from 'zod'

export const createPostSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(200),
  content: z.string().optional(),
})

export type CreatePostDto = z.infer<typeof createPostSchema>

export const updatePostSchema = createPostSchema.partial()
export type UpdatePostDto = z.infer<typeof updatePostSchema>

export const postAuthorSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  image: z.string().nullable(),
})

export type PostAuthor = z.infer<typeof postAuthorSchema>

export const postResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string().nullable(),
  userId: z.string(),
  createdAt: z.union([z.string(), z.date()]),
  updatedAt: z.union([z.string(), z.date()]),
  author: postAuthorSchema.nullish(),
})

export type PostResponse = z.infer<typeof postResponseSchema>
