import path from 'node:path'
import fs from 'fs-extra'
import pc from 'picocolors'
import { cancel, intro, isCancel, outro, select, spinner } from '@clack/prompts'
import { availableAddons, type AddonContext } from '../addons/index'
import { findProjectRoot, loadProjectMeta, saveProjectMeta } from '../project'
import { execSync } from 'node:child_process'
import { getInstallCommand } from '../utils/pm'

/**
 * Handles 'better-nest add <addon>' command
 */
export async function handleAddCommand(addonArg?: string): Promise<void> {
  intro(pc.bgCyan(pc.black(' better-nest add ')))

  // A full-stack preview can be entered from either app workspace.
  for (
    let dir = process.cwd();
    dir !== path.dirname(dir);
    dir = path.dirname(dir)
  ) {
    if (await fs.pathExists(path.join(dir, 'better-nest.json'))) break
    const pkg = await fs
      .readJson(path.join(dir, 'package.json'))
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error
      })
    if (['fixed', 'agent-first'].includes(pkg?.betterNest))
      throw new Error(
        'bn add is a legacy command. Choose API documentation while scaffolding this project.',
      )
  }
  const rootPath = await findProjectRoot()
  if (!rootPath) {
    cancel(
      'Could not find a Better-Nest project in this directory or its parents.',
    )
    process.exit(1)
  }

  const meta = await loadProjectMeta(rootPath)
  if (meta.recipeVersion !== undefined)
    throw new Error(
      'bn add is a legacy command. The agent-first preview currently offers no selectable add-ons.',
    )
  if (meta.db !== 'postgres' && meta.db !== 'none')
    throw new Error(
      'This database is no longer supported by the legacy add-on installer.',
    )
  let targetAddonId = addonArg

  if (!targetAddonId) {
    const choices = availableAddons.map((addon) => ({
      value: addon.id,
      label: addon.label,
      hint: meta.addons.includes(addon.id) ? 'Already installed' : addon.hint,
    }))

    const selected = await select({
      message: 'Select an addon to install and configure:',
      options: choices,
    })

    if (isCancel(selected)) {
      cancel('Operation cancelled.')
      process.exit(0)
    }

    targetAddonId = selected as string
  }

  const addon = availableAddons.find((a) => a.id === targetAddonId)
  if (!addon) {
    cancel(
      `Unknown addon "${targetAddonId}". Available addons: ${availableAddons.map((a) => a.id).join(', ')}`,
    )
    process.exit(1)
  }

  if (meta.addons.includes(addon.id)) {
    outro(
      pc.yellow(
        `Addon "${addon.label}" is already configured in this project.`,
      ),
    )
    return
  }

  const s = spinner()
  s.start(`Configuring addon: ${addon.label}...`)

  try {
    const ctx: AddonContext = {
      projectName: path.basename(meta.rootPath),
      targetDir: meta.rootPath,
      template: meta.arch === 'monorepo' ? 'fullstack-monorepo' : 'api',
      arch: meta.arch,
      pm: meta.pm,
      db: meta.db,
      frontend: meta.frontend || 'none',
      auth: meta.auth,
      git: await fs.pathExists(path.join(meta.rootPath, '.git')),
      selectedAddons: [addon.id],
    }

    await addon.setup(ctx)

    s.message(`Installing dependencies for ${addon.label}...`)
    execSync(getInstallCommand(meta.pm), { cwd: meta.rootPath, stdio: 'pipe' })

    // Update addons list in meta
    meta.addons.push(addon.id)
    await saveProjectMeta(meta.rootPath, { addons: meta.addons })

    s.stop(pc.green(`Successfully installed and configured ${addon.label}!`))
  } catch (err: any) {
    s.stop(pc.red(`Failed to configure addon ${addon.label}: ${err.message}`))
    process.exit(1)
  }

  outro(pc.green(`✨ Addon ${addon.id} is ready to use!`))
}
