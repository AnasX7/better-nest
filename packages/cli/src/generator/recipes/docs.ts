import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'
import { addDependencies, removeDependencies } from '../transforms/package-json'

export const docsRecipe: Recipe = {
  id: 'docs',
  name: 'API Documentation',
  async apply(config: ProjectConfig) {
    if (config.docs === 'scalar') {
      // Default template already includes Scalar
      return
    }

    const serverDirs =
      config.arch === 'monorepo'
        ? [path.join(config.targetDir, 'apps/server')]
        : [config.targetDir]

    for (const serverDir of serverDirs) {
      const pkgPath = path.join(serverDir, 'package.json')
      if (!(await fs.pathExists(pkgPath))) continue

      if (config.docs === 'none') {
        await removeDependencies(pkgPath, [
          '@scalar/nestjs-api-reference',
          '@nestjs/swagger',
        ])
      } else if (config.docs === 'swagger') {
        await removeDependencies(pkgPath, ['@scalar/nestjs-api-reference'])
        if (config.http === 'express') {
          await addDependencies(pkgPath, {
            'swagger-ui-express': '^5.0.1',
          })
          await addDependencies(
            pkgPath,
            {
              '@types/swagger-ui-express': '^4.1.8',
            },
            true,
          )
        } else {
          await addDependencies(pkgPath, {
            '@fastify/swagger-ui': '^5.2.2',
          })
        }
      }
    }
  },
}
