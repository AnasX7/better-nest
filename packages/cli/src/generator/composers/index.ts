import type { ProjectConfig } from '../types'
import { writeMainTs } from './main.composer'
import { writeAppModuleTs } from './app-module.composer'
import { writeHealthControllerTs } from './health.composer'
import { writeAppControllerTs } from './app-controller.composer'
import { writeAppE2eSpec } from './e2e.composer'
import { writeEnvFiles } from './env.composer'

export * from './main.composer'
export * from './app-module.composer'
export * from './health.composer'
export * from './app-controller.composer'
export * from './e2e.composer'
export * from './env.composer'

/**
 * Deterministically composes and writes all dynamic core files for the project.
 */
export async function composeProject(config: ProjectConfig): Promise<void> {
  await writeMainTs(config.targetDir, config)
  await writeAppModuleTs(config.targetDir, config)
  await writeHealthControllerTs(config.targetDir, config)
  await writeAppControllerTs(config.targetDir, config)
  await writeAppE2eSpec(config.targetDir, config)
  await writeEnvFiles(config.targetDir, config)
}
