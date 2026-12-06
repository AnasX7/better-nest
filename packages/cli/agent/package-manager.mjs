export function lockfileFor(pm) {
  const files = {
    npm: 'package-lock.json',
    pnpm: 'pnpm-lock.yaml',
    bun: 'bun.lock',
  }
  if (!Object.hasOwn(files, pm))
    throw new Error('Unsupported package manager: ' + pm)
  return files[pm]
}

export function frozenInstall(pm) {
  return pm === 'npm' ? 'npm ci' : pm + ' install --frozen-lockfile'
}

export function apiScript(pm, fullstack, script) {
  if (!fullstack) return pm + ' run ' + script
  if (pm === 'npm') return 'npm run ' + script + ' --workspace @app/api'
  if (pm === 'bun') return 'bun run --filter @app/api ' + script
  return 'pnpm --filter @app/api run ' + script
}
