import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const directory = await mkdtemp(path.join(tmpdir(), 'auth-models-'))
try {
  const file = path.join(directory, 'auth.prisma')
  await writeFile(file, '')
  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL('./index.mjs', import.meta.resolve('auth/api'))),
      'generate',
      '--config',
      'src/auth/auth.cli.ts',
      '--output',
      file,
      '--yes',
    ],
    { stdio: 'inherit' },
  )
  if (result.error || result.status !== 0)
    throw result.error ?? new Error('Auth model generation failed')
  await writeFile('prisma/models/auth.prisma', await readFile(file))
} finally {
  await rm(directory, { recursive: true, force: true })
}
