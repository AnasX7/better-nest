import { z } from 'zod'

export const createPostSchema = z.strictObject({
  title: z.string().min(1).max(120),
  content: z.string().min(1),
})
export type CreatePostDto = z.infer<typeof createPostSchema>
