import { huskyAddon } from './husky'
import { dockerAddon } from './docker'
import { mcpAddon } from './mcp'
import { bullmqAddon } from './bullmq'
import { cacheAddon } from './cache'
import { storageAddon } from './storage'
import type { Addon, AddonContext } from './types'

export const availableAddons: Addon[] = [
  huskyAddon,
  dockerAddon,
  mcpAddon,
  bullmqAddon,
  cacheAddon,
  storageAddon,
]

export function getAddonOptions() {
  return availableAddons.map((addon) => ({
    value: addon.id,
    label: addon.label,
    hint: addon.hint,
  }))
}

export function getDefaultAddonIds(): string[] {
  return availableAddons
    .filter((addon) => addon.default)
    .map((addon) => addon.id)
}

export async function runAddonEngine(ctx: AddonContext): Promise<void> {
  for (const addon of availableAddons) {
    await addon.setup(ctx)
  }
}

export * from './types'
export { bullmqAddon } from './bullmq'
export { cacheAddon } from './cache'
export { dockerAddon } from './docker'
export { huskyAddon } from './husky'
export { mcpAddon } from './mcp'
export { storageAddon } from './storage'
