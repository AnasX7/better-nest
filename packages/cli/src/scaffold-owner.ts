import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { createConnection, createServer } from 'node:net'

// A local IPC listener belongs to this CLI invocation. A reboot or reused PID
// cannot keep its interrupted stage locked. Only generated UUIDs enter the path.
function endpoint(stage: string) {
  return process.platform === 'win32'
    ? '\\\\.\\pipe\\better-nest-' + stage
    : '/tmp/better-nest-' + stage + '.sock'
}

export async function withScaffoldOwner<T>(run: (stage: string) => Promise<T>) {
  const stage = 'stage-' + randomUUID()
  const owner = createServer((connection) => connection.destroy())
  await new Promise<void>((resolve, reject) =>
    owner.once('error', reject).listen(endpoint(stage), resolve),
  )
  try {
    return await run(stage)
  } finally {
    owner.close()
  }
}

export async function checkInterruptedOwner(stage: string) {
  const active = await new Promise<boolean>((resolve, reject) => {
    const probe = createConnection(endpoint(stage))
    probe.once('connect', () => {
      probe.destroy()
      resolve(true)
    })
    probe.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ECONNREFUSED')
        resolve(false)
      else reject(error)
    })
  })
  if (active)
    throw new Error('Scaffolding is already running for this project.')
  if (process.platform !== 'win32') await rm(endpoint(stage), { force: true })
}
