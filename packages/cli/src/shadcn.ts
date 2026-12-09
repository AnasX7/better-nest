import { execFileSync } from 'node:child_process'
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** Initialize outside the workspace so the starter's install and git hooks stay local to it. */
export async function scaffoldShadcn(
  web: string,
  start: boolean,
  sessions: boolean,
  pm: string,
  version: string,
) {
  const scratch = await mkdtemp(path.join(tmpdir(), 'better-nest-web-'))
  const project = path.join(scratch, 'web')
  const components = sessions ? ['card', 'button', 'input', 'label'] : ['card']
  try {
    const runner =
      pm === 'npm' ? ['exec', '--yes', '--'] : [pm === 'pnpm' ? 'dlx' : 'x']
    execFileSync(
      pm,
      [
        ...runner,
        'shadcn@' + version,
        'init',
        '--template',
        start ? 'start' : 'next',
        '--name',
        'web',
        '--no-monorepo',
        '--base',
        'radix',
        '--preset',
        'nova',
        '--yes',
        ...components,
      ],
      {
        cwd: scratch,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        env: { ...process.env, npm_config_user_agent: pm, CI: '1' },
      },
    )
    const manifest = JSON.parse(
      await readFile(path.join(project, 'package.json'), 'utf8'),
    )
    const config = JSON.parse(
      await readFile(path.join(project, 'components.json'), 'utf8'),
    )
    const rootFiles = await readdir(project)
    const source = rootFiles.includes('components') ? '' : 'src'
    const copy = async (from: string, to = from) => {
      const dest = path.join(web, to)
      await mkdir(path.dirname(dest), { recursive: true })
      await cp(path.join(project, from), dest)
    }
    for (const file of [
      'lib/utils.ts',
      ...components.map((name) => 'components/ui/' + name + '.tsx'),
    ])
      await copy(path.join(source, file), path.join('src', file))
    const css = path.normalize(config.tailwind.css)
    if (path.isAbsolute(css) || css.startsWith('..'))
      throw new Error(
        'Expected a project-local Tailwind stylesheet from shadcn.',
      )
    config.tailwind.css = start ? 'src/styles.css' : 'src/app/globals.css'
    await copy(css, config.tailwind.css)
    await writeFile(
      path.join(web, 'components.json'),
      JSON.stringify(config, null, 2) + '\n',
    )
    if (!start) await copy('postcss.config.mjs')
    if (rootFiles.includes('AGENTS.md')) await copy('AGENTS.md')
    if (pm === 'pnpm' && rootFiles.includes('pnpm-workspace.yaml'))
      await copy('pnpm-workspace.yaml')

    const packages = { ...manifest.devDependencies, ...manifest.dependencies }
    const retained = [
      'shadcn',
      'tailwindcss',
      start ? '@tailwindcss/vite' : '@tailwindcss/postcss',
      'class-variance-authority',
      'clsx',
      'tailwind-merge',
      'tw-animate-css',
      'radix-ui',
      'lucide-react',
      'next',
      'react',
      'react-dom',
      '@tanstack/react-router',
      '@tanstack/react-start',
      'vite',
      '@vitejs/plugin-react',
    ]
    return Object.fromEntries(
      Object.entries<string>(packages).filter(
        ([name]) =>
          retained.includes(name) ||
          name.startsWith('@fontsource') ||
          name.startsWith('@radix-ui/'),
      ),
    )
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}
