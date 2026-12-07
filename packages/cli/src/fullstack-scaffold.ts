import { readFile, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { parse, stringify } from 'yaml'

export async function configureFullstack(
  stage: string,
  projectName: string,
  pkg: { name: string; scripts: Record<string, string> },
  turbo: string,
  pmVersion: string,
  sessions: boolean,
  start = false,
  pm = 'npm',
  {
    mode = 'agent-first',
    prismaBuild = false,
    postgres = true,
    apiEnv = [] as string[],
  } = {},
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
  pkg.scripts.dev = pm + ' run start:dev'
  web.name = '@app/web'
  web.scripts['start:prod'] = start
    ? 'node .output/server/index.mjs'
    : 'next start'
  if (!/^\d+\.\d+\.\d+$/.test(turbo))
    throw new Error('Could not resolve a stable Turborepo release.')
  if (pm === 'pnpm') {
    // Official starters may write pnpm build policies in the child project.
    const child = path.join(stage, 'apps/web/pnpm-workspace.yaml')
    const source = await readFile(child, 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error
        return ''
      },
    )
    const workspace = { ...web.pnpm, ...parse(source), packages: ['apps/*'] }
    if (
      Number.parseInt(pmVersion, 10) >= 11 &&
      workspace.onlyBuiltDependencies
    ) {
      workspace.allowBuilds = {
        ...Object.fromEntries(
          workspace.onlyBuiltDependencies.map((name: string) => [name, true]),
        ),
        ...workspace.allowBuilds,
      }
      delete workspace.onlyBuiltDependencies
    }
    await writeFile(
      path.join(stage, 'pnpm-workspace.yaml'),
      stringify(workspace),
    )
    await rm(child, { force: true })
  }
  delete web.pnpm
  delete web.packageManager
  await json('apps/api/package.json', pkg)
  await json('apps/web/package.json', web)
  await json('package.json', {
    name: projectName,
    betterNest: mode,
    private: true,
    workspaces: ['apps/api', 'apps/web'],
    packageManager: pm + '@' + pmVersion,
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
      ...(postgres ? ['DATABASE_URL'] : []),
      'API_PORT',
      ...apiEnv,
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
      ...(prismaBuild
        ? {
            '@app/api#build': {
              dependsOn: ['^build'],
              outputs: ['dist/**', 'src/database/generated/**'],
              passThroughEnv: [
                ...apiService.passThroughEnv,
                'PRISMA_SCHEMA_ENGINE_BINARY',
                'PRISMA_ENGINES_MIRROR',
              ],
            },
          }
        : {}),
      dev: service,
      'start:prod': service,
      '@app/api#start:prod': apiService,
      '@app/api#dev': apiService,
      '@app/web#start:prod': webService,
      '@app/web#dev': webService,
    },
  })
}
