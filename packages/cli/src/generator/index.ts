import { projectServers, writeProjectMcp } from '../agent-tools'
import { saveProjectMeta } from '../project'
import { httpRecipe } from './recipes/http'
import { databaseRecipe } from './recipes/database'
import { authRecipe } from './recipes/auth'
import { docsRecipe } from './recipes/docs'
import { frontendRecipe } from './recipes/frontend'
import { apiRecipe } from './recipes/api'
import { validationRecipe } from './recipes/validation'
import { composeProject } from './composers/index'
import { runAddonEngine } from '../addons/index'
import { copyTemplate } from '../utils/template'
import type { ProjectConfig, Recipe } from './types'

export const recipes: Recipe[] = [
  httpRecipe,
  databaseRecipe,
  authRecipe,
  docsRecipe,
  frontendRecipe,
  apiRecipe,
  validationRecipe,
]

export async function executeGenerator(config: ProjectConfig): Promise<void> {
  // If class-validator is selected, enforce api: 'none' (oRPC requires Standard Schema / Zod)
  if (config.validation === 'class-validator') {
    config.api = 'none'
  }

  // 1. Copy base template
  const baseTemplate = config.arch === 'monorepo' ? 'fullstack-monorepo' : 'api'

  await copyTemplate({
    projectName: config.projectName,
    targetDir: config.targetDir,
    template: baseTemplate,
    pm: config.pm,
  })

  // 2. Apply all recipes in sequence
  for (const recipe of recipes) {
    await recipe.apply(config)
  }

  // 3. Compose dynamic core files deterministically
  await composeProject(config)

  // 4. Apply addons engine
  await runAddonEngine({
    projectName: config.projectName,
    targetDir: config.targetDir,
    template: baseTemplate,
    arch: config.arch,
    pm: config.pm,
    db: config.db,
    frontend: config.frontend,
    auth: config.auth,
    git: config.git,
    selectedAddons: config.addons,
  })

  const servers = await projectServers(
    config.auth,
    false,
    config.validation !== 'class-validator',
  )
  for (const client of ['codex', 'claude', 'cursor'] as const)
    await writeProjectMcp(config.targetDir, client, servers)

  // 5. Persist better-nest.json project manifest
  await saveProjectMeta(config.targetDir, {
    version: '0.5.0',
    arch: config.arch,
    http: config.http,
    db: config.db,
    orm: config.orm,
    validation: config.validation,
    api: config.api,
    auth: config.auth,
    docs: config.docs,
    frontend: config.frontend,
    pm: config.pm,
    addons: config.addons,
  })
}

export * from './types'
export * from './composers'
export * from './transforms'
