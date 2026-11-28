import path from 'node:path'
import os from 'node:os'
import fs from 'fs-extra'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { executeGenerator } from '../src/generator/index'
import { availableAddons } from '../src/addons/index'
import { loadProjectMeta, saveProjectMeta } from '../src/project'

describe('Phase 3: Better-Nest CLI Developer Workflow', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bn-workflow-test-'))
  })

  afterEach(async () => {
    await fs.remove(tempDir)
  })

  describe('better-nest add <addon> dynamic addon installation', () => {
    it('installs bullmq and storage addons dynamically into an existing project', async () => {
      const projectDir = path.join(tempDir, 'my-existing-app')

      // 1. Scaffold base standalone project with no addons
      await executeGenerator({
        projectName: 'my-existing-app',
        targetDir: projectDir,
        pm: 'bun',
        arch: 'standalone',
        frontend: 'none',
        http: 'fastify',
        db: 'postgres',
        orm: 'drizzle',
        auth: 'better-auth',
        docs: 'scalar',
        validation: 'zod',
        git: false,
        addons: [],
        install: false,
      })

      // Check better-nest.json is present
      const metaPath = path.join(projectDir, 'better-nest.json')
      expect(await fs.pathExists(metaPath)).toBe(true)

      let meta = await loadProjectMeta(projectDir)
      expect(meta.addons).toEqual([])

      // 2. Add BullMQ dynamically
      const bullmq = availableAddons.find((a) => a.id === 'bullmq')!
      await bullmq.setup({
        projectName: 'my-existing-app',
        targetDir: projectDir,
        template: 'api',
        arch: 'standalone',
        pm: 'bun',
        db: 'postgres',
        frontend: 'none',
        auth: 'better-auth',
        git: false,
        selectedAddons: ['bullmq'],
      })

      meta.addons.push('bullmq')
      await saveProjectMeta(projectDir, { addons: meta.addons })

      // Verify BullMQ files
      expect(
        await fs.pathExists(path.join(projectDir, 'src/jobs/jobs.module.ts')),
      ).toBe(true)
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/jobs/sample.processor.ts'),
        ),
      ).toBe(true)
      const appModule = await fs.readFile(
        path.join(projectDir, 'src/app.module.ts'),
        'utf8',
      )
      expect(appModule).toContain('JobsModule')

      // 3. Add Storage dynamically
      const storage = availableAddons.find((a) => a.id === 'storage')!
      await storage.setup({
        projectName: 'my-existing-app',
        targetDir: projectDir,
        template: 'api',
        arch: 'standalone',
        pm: 'bun',
        db: 'postgres',
        frontend: 'none',
        auth: 'better-auth',
        git: false,
        selectedAddons: ['storage'],
      })

      meta.addons.push('storage')
      await saveProjectMeta(projectDir, { addons: meta.addons })

      // Verify Storage files
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/storage/storage.module.ts'),
        ),
      ).toBe(true)
      expect(
        await fs.pathExists(
          path.join(projectDir, 'src/storage/storage.service.ts'),
        ),
      ).toBe(true)

      const updatedMeta = await loadProjectMeta(projectDir)
      expect(updatedMeta.addons).toContain('bullmq')
      expect(updatedMeta.addons).toContain('storage')
    })
  })
})
