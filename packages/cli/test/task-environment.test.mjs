import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { checkTaskEnvironment } from '../agent/check-workspace.mjs'
import { configureFullstack } from '../src/fullstack-scaffold'

it('rejects session credentials forwarded only during web production startup', async () => {
  const scratch = await mkdtemp(path.join(tmpdir(), 'bn-task-env-'))
  const root = path.join(scratch, 'project')
  try {
    await mkdir(path.join(root, 'apps/api'), { recursive: true })
    await mkdir(path.join(root, 'apps/web'), { recursive: true })
    await writeFile(
      path.join(root, 'apps/web/package.json'),
      JSON.stringify({
        name: 'web',
        scripts: { dev: 'next dev' },
        dependencies: { next: '16' },
      }),
    )
    await configureFullstack(
      root,
      'demo',
      { name: 'api', scripts: {} },
      '2.10.12',
      '11.0.0',
      true,
    )
    await writeFile(
      path.join(root, 'package-lock.json'),
      JSON.stringify({
        name: 'demo',
        lockfileVersion: 3,
        packages: {
          '': { workspaces: ['apps/api', 'apps/web'] },
          'apps/api': { name: '@app/api' },
          'apps/web': { name: '@app/web' },
        },
      }),
    )
    const turboFile = path.join(root, 'turbo.json')
    const turbo = JSON.parse(await readFile(turboFile, 'utf8'))
    turbo.tasks['@app/web#start:prod'].passThroughEnv.push('BETTER_AUTH_SECRET')
    await writeFile(turboFile, JSON.stringify(turbo))
    const apiFile = path.join(root, 'apps/api/package.json')
    const original = await readFile(apiFile, 'utf8')
    const binaries = path.resolve(
      import.meta.dirname,
      '../../../node_modules/.bin',
    )
    vi.stubEnv('PATH', binaries + path.delimiter + process.env.PATH)
    await expect(
      checkTaskEnvironment(root, { auth: 'better-auth' }),
    ).rejects.toThrow('web task start must exclude BETTER_AUTH_SECRET')
    expect(await readFile(apiFile, 'utf8')).toBe(original)
  } finally {
    vi.unstubAllEnvs()
    await rm(scratch, { recursive: true, force: true })
  }
}, 30_000)
