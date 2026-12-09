import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { scaffoldShadcn } from './shadcn'
import { render } from './render-template'

export interface WebFeatures {
  sessions: boolean
  posts: boolean
  openapi: boolean
  admin: boolean
  bearer: boolean
  jwt: boolean
  organization: boolean
}

interface WebOptions extends WebFeatures {
  frontend: string
  pm: string
  formatter: string
  backend: boolean
  docker: boolean
}

export async function scaffoldWebApp(
  web: string,
  opts: WebOptions,
  fixed: boolean,
) {
  const templates = path.resolve(__dirname, '../fixed')
  const versions: Record<string, string> = JSON.parse(
    await readFile(path.join(templates, 'versions.json'), 'utf8'),
  )
  const start = opts.frontend === 'tanstack-start'
  const generated = await scaffoldShadcn(
    web,
    start,
    opts.sessions,
    opts.pm,
    fixed ? versions.shadcn : 'latest',
  )
  const context = {
    ...opts,
    clientPlugins: opts.admin || opts.jwt || opts.organization,
  }
  const variant = opts.backend ? (opts.sessions ? 'auth' : 'plain') : 'only'
  for (const layer of [
    opts.frontend,
    opts.frontend + '-' + variant,
    ...(start && opts.backend ? ['tanstack-start-api'] : []),
    ...(opts.sessions ? ['web-auth'] : []),
    ...(start && opts.posts ? ['tanstack-start-posts'] : []),
    ...(start && opts.openapi ? ['tanstack-start-docs'] : []),
  ])
    await render(path.join(templates, layer), web, context)
  const dependency = (name: string) =>
    fixed
      ? (versions[name] ?? generated[name])
      : (generated[name] ?? versions[name])
  const deps = (names: string[]) =>
    Object.fromEntries(names.map((name) => [name, dependency(name)]))
  const dev = [
    '@types/react',
    '@types/react-dom',
    '@types/node',
    'typescript',
    'oxlint',
    opts.formatter,
    ...(start ? ['vite', '@vitejs/plugin-react'] : []),
  ]
  await writeFile(
    path.join(web, 'package.json'),
    JSON.stringify(
      {
        name: '@app/web',
        private: true,
        type: 'module',
        scripts: {
          dev: start ? 'vite dev --port 3000' : 'next dev',
          build: start ? 'vite build && tsc --noEmit' : 'next build',
          'start:prod': start ? 'node .output/server/index.mjs' : 'next start',
          lint: 'oxlint src',
        },
        dependencies: deps([
          ...new Set([
            ...Object.keys(generated).filter((name) => !dev.includes(name)),
            'react',
            'react-dom',
            ...(start
              ? ['@tanstack/react-start', '@tanstack/react-router', 'nitro']
              : ['next']),
            ...(opts.sessions ? ['better-auth'] : []),
          ]),
        ]),
        devDependencies: deps(dev),
      },
      null,
      2,
    ) + '\n',
  )
}
