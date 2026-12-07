import { Inject, Injectable, NotFoundException } from '@nestjs/common'

import type { CreatePostDto } from './dto/create-post.dto.js'
import type { UpdatePostDto } from './dto/update-post.dto.js'
import { PrismaService } from '../database/prisma.service.js'

@Injectable()
export class PostsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  create(dto: CreatePostDto) {
    return this.prisma.post.create({ data: dto })
  }

  list() {
    return this.prisma.post.findMany({ orderBy: { id: 'asc' } })
  }

  async findOne(id: string) {
    const post = await this.prisma.post.findUnique({ where: { id } })
    if (!post) throw new NotFoundException('Post not found')
    return post
  }

  async update(id: string, dto: UpdatePostDto) {
    const [post] = await this.prisma.post.updateManyAndReturn({
      where: { id },
      data: dto,
    })
    if (!post) throw new NotFoundException('Post not found')
    return post
  }

  async remove(id: string) {
    const { count } = await this.prisma.post.deleteMany({ where: { id } })
    if (!count) throw new NotFoundException('Post not found')
  }
}
