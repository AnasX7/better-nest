import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

export async function configureFullstack(
  stage: string,
  projectName: string,
  pkg: { name: string; scripts: Record<string, string> },
  turbo: string,
  npmVersion: string,
  sessions: boolean,
  start = false,
) {
  const json = (file: string, value: unknown) =>
    writeFile(path.join(stage, file), JSON.stringify(value, null, 2) + '\n')
  const web = JSON.parse(
    await readFile(path.join(stage, 'apps/web/package.json'), 'utf8'),
  )
  if (
    !web.dependencies?.[start ? '@tanstack/react-start' : 'next'] ||
    !web.scripts?.dev
  )
    throw new Error('The selected web starter did not produce a web workspace.')
  pkg.name = '@app/api'
  pkg.scripts.dev = 'npm run start:dev'
  web.name = '@app/web'
  web.scripts['start:prod'] = start
    ? 'node .output/server/index.mjs'
    : 'next start'
  if (!/^\d+\.\d+\.\d+$/.test(turbo))
    throw new Error('Could not resolve a stable Turborepo release.')
  await json('apps/api/package.json', pkg)
  await json('apps/web/package.json', web)
  await json('package.json', {
    name: projectName,
    betterNest: 'agent-first',
    private: true,
    workspaces: ['apps/api', 'apps/web'],
    packageManager: 'npm@' + npmVersion,
    scripts: {
      dev: 'turbo run dev',
      build: 'turbo run build',
      start: 'turbo run start:prod',
    },
    devDependencies: { turbo },
  })
  const service = {
    cache: false,
    persistent: true,
  }
  const apiService = {
    ...service,
    passThroughEnv: [
      'DATABASE_URL',
      'API_PORT',
      ...(sessions ? ['BETTER_AUTH_URL', 'BETTER_AUTH_SECRET'] : []),
    ],
  }
  const webService = { ...service, passThroughEnv: ['API_ORIGIN', 'PORT'] }
  await json('turbo.json', {
    $schema: 'https://turborepo.dev/schema.json',
    tasks: {
      build: {
        dependsOn: ['^build'],
        outputs: start
          ? ['dist/**', '.output/**']
          : ['dist/**', '.next/**', '!.next/cache/**'],
        env: ['API_ORIGIN'],
      },
      dev: service,
      'start:prod': service,
      '@app/api#start:prod': apiService,
      '@app/api#dev': apiService,
      '@app/web#start:prod': webService,
      '@app/web#dev': webService,
    },
  })
}
