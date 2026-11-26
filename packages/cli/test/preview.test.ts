import { spawnSync } from 'node:child_process'
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, expect, it } from 'vitest'

const cli = path.resolve(import.meta.dirname, '../src/index.ts')
const roots: string[] = []

async function workspace() {
  const root = await mkdtemp(path.join(tmpdir(), 'bn-preview-'))
  roots.push(root)
  return root
}

function run(root: string, ...args: string[]) {
  return spawnSync('bun', [cli, 'preview', ...args], {
    cwd: root,
    encoding: 'utf8',
  })
}

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  )
})

it('hands an empty project and its confirmed stack to a manual agent', async () => {
  const root = await workspace()
  const result = run(root, 'demo', '--yes', '--agent', 'manual')
  expect(result.status, result.stderr).toBe(0)
  expect(await readdir(path.join(root, 'demo'))).toEqual([])
  const handoff = path.join(root, '.better-nest-demo')
  const config = JSON.parse(
    await readFile(path.join(handoff, 'better-nest.json'), 'utf8'),
  )
  expect(config).toMatchObject({
    projectName: 'demo',
    arch: 'standalone',
    http: 'fastify',
    pm: 'npm',
    db: 'postgres',
    orm: 'drizzle',
    auth: 'better-auth',
  })
  expect(await readFile(path.join(handoff, 'BUILD.md'), 'utf8')).toContain(
    'GET /me',
  )
  expect(result.stdout).toContain('BUILD.md')
})

it('reports why verification cannot run in a directory without a confirmed project', async () => {
  const root = await workspace()
  const result = spawnSync('bun', [cli, 'verify'], {
    cwd: root,
    encoding: 'utf8',
  })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain(
    'Run bn verify from the generated Better Nest preview project',
  )
})

it('omits auth resources for an API without auth and preserves the first handoff on retry', async () => {
  const root = await workspace()
  const result = run(
    root,
    'demo',
    '--yes',
    '--auth',
    'none',
    '--no-install',
    '--no-git',
  )
  expect(result.status, result.stderr).toBe(0)
  const dir = path.join(root, '.better-nest-demo')
  const plan = await readFile(path.join(dir, 'BUILD.md'), 'utf8')
  expect(plan).not.toContain('mcp.better-auth.com')
  expect(
    JSON.parse(await readFile(path.join(dir, 'better-nest.json'), 'utf8')),
  ).toMatchObject({
    auth: 'none',
    install: false,
    git: false,
  })
  expect(run(root, 'demo', '--yes').status).toBe(1)
  expect(await readFile(path.join(dir, 'BUILD.md'), 'utf8')).toBe(plan)
  expect(await readdir(dir)).toContain('verify.mjs')
})

it('launches Codex in the target with the selected documentation MCP and handoff', async () => {
  const root = await workspace()
  const bin = path.join(root, 'bin')
  await mkdir(bin)
  await writeFile(
    path.join(bin, 'codex'),
    `#!/usr/bin/env node
console.log(JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) }))
`,
    { mode: 0o755 },
  )
  const result = spawnSync(
    'bun',
    [cli, 'preview', 'demo', '--agent', 'codex', '--yes'],
    {
      cwd: root,
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH },
      encoding: 'utf8',
    },
  )
  expect(result.status, result.stderr).toBe(0)
  const launch = JSON.parse(result.stdout.trim().split('\n').at(-1)!)
  expect(launch.cwd).toBe(path.join(root, 'demo'))
  expect(launch.args).toContain('exec')
  expect(launch.args).toContain(
    'mcp_servers.better_auth_docs.url="https://mcp.better-auth.com/mcp"',
  )
  expect(launch.args.at(-1)).toContain(
    path.join(root, '.better-nest-demo', 'BUILD.md'),
  )
})

it('rejects a generated manifest that drops the confirmed auth choice', async () => {
  const root = await workspace()
  expect(run(root, 'demo', '--yes').status).toBe(0)
  const plan = JSON.parse(
    await readFile(
      path.join(root, '.better-nest-demo/better-nest.json'),
      'utf8',
    ),
  )
  const project = path.join(root, 'demo')
  await writeFile(
    path.join(project, 'better-nest.json'),
    JSON.stringify({ ...plan, auth: 'none' }),
  )
  const result = spawnSync('bun', [cli, 'verify'], {
    cwd: project,
    encoding: 'utf8',
  })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('settings differ from the confirmed handoff')
})
