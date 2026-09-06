import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'
import { addDependencies, removeDependencies } from '../transforms/package-json'

export const httpRecipe: Recipe = {
  id: 'http',
  name: 'HTTP Platform Adapter',
  async apply(config: ProjectConfig) {
    if (config.http === 'fastify') {
      // Default template is already configured with Fastify
      return
    }

    // Apply Express adapter
    const serverDirs =
      config.arch === 'monorepo'
        ? [path.join(config.targetDir, 'apps/server')]
        : [config.targetDir]

    for (const serverDir of serverDirs) {
      // 1. Update package.json
      const pkgPath = path.join(serverDir, 'package.json')
      if (await fs.pathExists(pkgPath)) {
        await removeDependencies(pkgPath, [
          '@nestjs/platform-fastify',
          '@fastify/compress',
          '@fastify/cors',
          '@fastify/helmet',
          'fastify',
        ])
        await addDependencies(pkgPath, {
          '@nestjs/platform-express': '^12.0.1',
          compression: '^1.8.0',
          cors: '^2.8.5',
          helmet: '^8.1.0',
        })
        await addDependencies(
          pkgPath,
          {
            '@types/compression': '^1.7.5',
            '@types/cors': '^2.8.17',
          },
          true,
        )
      }

      // 2. Update src/common/filters/http-exception.filter.ts
      const filterPath = path.join(
        serverDir,
        'src/common/filters/http-exception.filter.ts',
      )
      if (await fs.pathExists(filterPath)) {
        let content = await fs.readFile(filterPath, 'utf8')
        content = content.replace(
          /import type \{ FastifyReply \} from 'fastify'/,
          "import type { Response } from 'express'",
        )
        content = content.replace(/<FastifyReply>/g, '<Response>')
        await fs.writeFile(filterPath, content, 'utf8')
      }
    }
  },
}
