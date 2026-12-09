import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { eq } from 'drizzle-orm'

import type { CreatePostDto } from './dto/create-post.dto.js'
import type { UpdatePostDto } from './dto/update-post.dto.js'
import type { Database } from '../database/database.js'
import { posts } from '../database/schema/index.js'

@Injectable()
export class PostsService {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async create(dto: CreatePostDto) {
    const [post] = await this.database.insert(posts).values(dto).returning()
    return post
  }

  list() {
    return this.database.select().from(posts).orderBy(posts.id)
  }

  async findOne(id: string) {
    const [post] = await this.database
      .select()
      .from(posts)
      .where(eq(posts.id, id))
    if (!post) throw new NotFoundException('Post not found')
    return post
  }

  async update(id: string, dto: UpdatePostDto) {
    const [post] = await this.database
      .update(posts)
      .set(dto)
      .where(eq(posts.id, id))
      .returning()
    if (!post) throw new NotFoundException('Post not found')
    return post
  }

  async remove(id: string) {
    const [post] = await this.database
      .delete(posts)
      .where(eq(posts.id, id))
      .returning({ id: posts.id })
    if (!post) throw new NotFoundException('Post not found')
  }
}
