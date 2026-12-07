import { appendFile, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

export function formattingIgnores(
  orm: string | undefined,
  sessions: boolean,
  start: boolean,
) {
  return [
    '**/node_modules/**',
    '**/dist/**',
    '**/coverage/**',
    '**/.next/**',
    '**/.output/**',
    '**/.nitro/**',
    '**/.tanstack/**',
    '**/.turbo/**',
    '**/.better-nest/**',
    '**/.husky/_/**',
    '**/.agents/skills/**',
    '**/.claude/skills/**',
    '**/.cursor/skills/**',
    '**/skills-lock.json',
    '**/pnpm-lock.yaml',
    '**/package-lock.json',
    '**/bun.lock',
    '**/next-env.d.ts',
    ...(start ? ['**/src/routeTree.gen.ts'] : []),
    ...(orm === 'prisma'
      ? ['**/src/database/generated/**', '**/prisma/migrations/**']
      : []),
    ...(orm === 'drizzle'
      ? [
          '**/drizzle/**',
          ...(sessions ? ['**/src/database/schema/auth.schema.ts'] : []),
        ]
      : []),
  ]
}

export async function configureFormatting(
  dir: string,
  formatter: string,
  version: string,
  ignores: string[],
  lint: boolean,
) {
  const manifest = path.join(dir, 'package.json')
  const pkg = JSON.parse(await readFile(manifest, 'utf8'))
  pkg.devDependencies[formatter] = version
  pkg.scripts.format = formatter + ' --write .'
  pkg.scripts['format:check'] = formatter + ' --check .'
  await writeFile(manifest, JSON.stringify(pkg, null, 2) + '\n')

  const configs = [
    ...(lint ? ['.oxlintrc.json'] : []),
    ...(formatter === 'oxfmt' ? ['.oxfmtrc.json'] : []),
  ]
  for (const name of configs) {
    const file = path.join(dir, name)
    const original = await readFile(file, 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error
        return '{}'
      },
    )
    const config = JSON.parse(original)
    config.ignorePatterns = [
      ...new Set([...(config.ignorePatterns ?? []), ...ignores]),
    ]
    await writeFile(file, JSON.stringify(config, null, 2) + '\n')
  }
  if (formatter === 'prettier') {
    await appendFile(
      path.join(dir, '.prettierignore'),
      '\n' + ignores.join('\n') + '\n',
    )
  }
}
