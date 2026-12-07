import { z } from 'zod'

import { createPostSchema } from './create-post.dto.js'

export const updatePostSchema = createPostSchema
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    'Provide at least one field',
  )
export type UpdatePostDto = z.infer<typeof updatePostSchema>
