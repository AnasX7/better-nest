import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** Husky is installed once. lint-staged runs each app's tasks in its own directory. */
export async function configurePreCommit(
  root: string,
  appDirs: string[],
  pm: string,
  formatter: string,
  versions: { husky: string; 'lint-staged': string },
) {
  const format =
    formatter === 'prettier'
      ? 'prettier --write --ignore-unknown'
      : 'oxfmt --write --no-error-on-unmatched-pattern'
  const tasks = {
    '*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}': [
      'oxlint --fix --no-error-on-unmatched-pattern',
      format,
    ],
    '!(*.{js,jsx,mjs,cjs,ts,tsx,mts,cts})': format,
  }
  const api = JSON.parse(
    await readFile(path.join(appDirs[0], 'package.json'), 'utf8'),
  )
  for (const dir of new Set([root, ...appDirs])) {
    const file = path.join(dir, 'package.json')
    const pkg = JSON.parse(await readFile(file, 'utf8'))
    pkg['lint-staged'] = tasks
    if (dir === root) {
      Object.assign((pkg.devDependencies ??= {}), versions, {
        oxlint: api.devDependencies.oxlint,
        [formatter]: api.devDependencies[formatter],
      })
      const install = 'node .husky/install.mjs'
      pkg.scripts.prepare = pkg.scripts.prepare
        ? pkg.scripts.prepare + ' && ' + install
        : install
      pkg.scripts['lint:staged'] = 'lint-staged'
    }
    await writeFile(file, JSON.stringify(pkg, null, 2) + '\n')
  }
  const husky = path.join(root, '.husky')
  await mkdir(husky, { recursive: true })
  await writeFile(path.join(husky, 'pre-commit'), pm + ' run lint:staged\n', {
    mode: 0o755,
  })
  await writeFile(
    path.join(husky, 'install.mjs'),
    `import { existsSync } from 'node:fs'

if (process.env.HUSKY !== '0' && process.env.NODE_ENV !== 'production' && existsSync('.git')) {
  const { default: install } = await import('husky')
  const error = install()
  if (error) throw new Error(error)
}
`,
  )
}
