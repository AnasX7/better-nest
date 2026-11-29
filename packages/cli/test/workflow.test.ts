import { spawnSync } from 'node:child_process'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { it, expect } from 'vitest'
import { availableAddons } from '../src/addons/index'

it('rejects retired database and add-on choices before creating a project', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'bn-options-'))
  const cli = path.resolve(import.meta.dirname, '../src/index.ts')
  try {
    expect(availableAddons.map((a) => a.id).sort()).toEqual(['docker', 'husky'])
    for (const flags of [
      ['--db', 'mongodb'],
      ['--db', 'sqlite'],
      ['--orm', 'mongoose'],
      ['--bullmq'],
      ['--cache'],
      ['--storage'],
      ['--mcp'],
      ['--addons', 'docker', 'cache'],
    ]) {
      const result = spawnSync('bun', [cli, 'new', 'demo', '--yes', ...flags], {
        cwd: root,
        encoding: 'utf8',
      })
      expect(result.status, result.stderr).toBe(1)
      expect(result.stderr).toMatch(/invalid|unknown option/i)
    }
    expect(await readdir(root)).toEqual([])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
