import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'

export const frontendRecipe: Recipe = {
  id: 'frontend',
  name: 'Frontend Framework',
  async apply(config: ProjectConfig) {
    const isMonorepo = config.arch === 'monorepo'
    const webAppDir = path.join(config.targetDir, 'apps/web')
    const uiPkgDir = path.join(config.targetDir, 'packages/ui')

    if (isMonorepo) {
      if (config.frontend === 'none') {
        // Pure backend monorepo: remove apps/web and packages/ui
        if (await fs.pathExists(webAppDir)) await fs.remove(webAppDir)
        if (await fs.pathExists(uiPkgDir)) await fs.remove(uiPkgDir)
        return
      }

      if (config.frontend === 'tanstack-start') {
        // Monorepo: Setup TanStack Start fullstack SSR app
        if (await fs.pathExists(webAppDir)) {
          await fs.remove(webAppDir)
        }
        await createTanStackStartApp(webAppDir)
      } else if (config.frontend === 'tanstack-router') {
        // Monorepo: Setup TanStack Router client SPA
        if (await fs.pathExists(webAppDir)) {
          await fs.remove(webAppDir)
        }
        await createTanStackRouterMonorepoApp(webAppDir, config)
      }
    } else {
      // Standalone architecture
      if (config.frontend === 'tanstack-router') {
        const clientDir = path.join(config.targetDir, 'client')
        await createTanStackRouterClient(clientDir)

        // Add client workspace and scripts to root package.json
        const rootPkgPath = path.join(config.targetDir, 'package.json')
        if (await fs.pathExists(rootPkgPath)) {
          const pkg = await fs.readJson(rootPkgPath)
          pkg.workspaces = pkg.workspaces || []
          if (!pkg.workspaces.includes('client')) {
            pkg.workspaces.push('client')
          }
          pkg.scripts = pkg.scripts || {}
          pkg.scripts['dev:client'] =
            config.pm === 'bun'
              ? 'bun run --cwd client dev'
              : 'npm --prefix client run dev'
          pkg.scripts['build:client'] =
            config.pm === 'bun'
              ? 'bun run --cwd client build'
              : 'npm --prefix client run build'
          await fs.writeJson(rootPkgPath, pkg, { spaces: 2 })
        }

        // Exclude client from root tsconfig.json so backend tsc doesn't check React JSX
        const rootTsconfigPath = path.join(config.targetDir, 'tsconfig.json')
        if (await fs.pathExists(rootTsconfigPath)) {
          const rootTsconfig = await fs.readJson(rootTsconfigPath)
          rootTsconfig.exclude = rootTsconfig.exclude || [
            'node_modules',
            'dist',
          ]
          if (!rootTsconfig.exclude.includes('client')) {
            rootTsconfig.exclude.push('client')
          }
          await fs.writeJson(rootTsconfigPath, rootTsconfig, { spaces: 2 })
        }
      }
    }
  },
}

/**
 * Creates a modern TanStack Start fullstack SSR application for Monorepos
 */
async function createTanStackStartApp(appDir: string) {
  await fs.ensureDir(appDir)

  // 1. package.json
  const pkg = {
    name: '@repo/web',
    private: true,
    version: '0.0.1',
    type: 'module',
    scripts: {
      dev: 'vite dev --port 3000',
      build: 'vite build',
      start: 'node .output/server/index.mjs',
      preview: 'vite preview',
    },
    dependencies: {
      '@repo/contracts': 'workspace:*',
      '@repo/ui': 'workspace:*',
      '@tanstack/react-router': '^1.170.33',
      '@tanstack/react-start': '^1.168.49',
      clsx: '^2.1.1',
      'lucide-react': '^1.38.0',
      react: '^19.2.8',
      'react-dom': '^19.2.8',
      'tailwind-merge': '^3.0.2',
    },
    devDependencies: {
      '@repo/tsconfig': 'workspace:*',
      '@tailwindcss/postcss': '^4.0.9',
      '@tanstack/router-plugin': '^1.168.36',
      '@types/node': '^24.0.0',
      '@types/react': '^19.2.18',
      '@types/react-dom': '^19.2.5',
      '@vitejs/plugin-react': '^6.1.1',
      tailwindcss: '^4.0.9',
      typescript: '^6.0.3',
      vite: '^8.2.2',
    },
  }

  await fs.writeJson(path.join(appDir, 'package.json'), pkg, { spaces: 2 })

  // 2. vite.config.ts
  const viteConfig = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'

export default defineConfig({
  plugins: [TanStackRouterVite({ autoCodeSplitting: true }), react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
`
  await fs.writeFile(path.join(appDir, 'vite.config.ts'), viteConfig, 'utf8')

  // 3. tsconfig.json
  const tsconfig = {
    extends: '@repo/tsconfig/base.json',
    compilerOptions: {
      target: 'ES2022',
      useDefineForClassFields: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      skipLibCheck: true,
      moduleResolution: 'bundler',
      resolveJsonModule: true,
      isolatedModules: true,
      noEmit: true,
      jsx: 'react-jsx',
      strict: true,
      types: ['vite/client'],
    },
    include: ['src'],
  }
  await fs.writeJson(path.join(appDir, 'tsconfig.json'), tsconfig, {
    spaces: 2,
  })

  // 4. Source structure
  const srcDir = path.join(appDir, 'src')
  const routesDir = path.join(srcDir, 'routes')
  await fs.ensureDir(routesDir)

  // src/index.css
  const indexCss = `@import "tailwindcss";
`
  await fs.writeFile(path.join(srcDir, 'index.css'), indexCss, 'utf8')

  // src/routes/__root.tsx
  const rootRoute = `import { createRootRoute, Link, Outlet } from '@tanstack/react-router'
import '../index.css'

export const Route = createRootRoute({
  component: () => (
    <div className="flex min-h-screen flex-col bg-neutral-950 text-neutral-50 antialiased font-sans">
      <header className="border-b border-neutral-800 bg-neutral-900/50 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-bold text-lg text-emerald-400">Better-Nest</span>
          <span className="text-xs px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800 text-emerald-300 font-mono">
            TanStack Start (Monorepo)
          </span>
        </div>
        <nav className="flex gap-4 text-sm font-medium">
          <Link to="/" className="text-neutral-400 hover:text-white transition">
            Home
          </Link>
          <a
            href="http://localhost:3001/docs"
            target="_blank"
            rel="noreferrer"
            className="text-neutral-400 hover:text-white transition"
          >
            API Docs (Scalar)
          </a>
        </nav>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  ),
})
`
  await fs.writeFile(path.join(routesDir, '__root.tsx'), rootRoute, 'utf8')

  // src/routes/index.tsx
  const indexRoute = `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: Index,
})

function Index() {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-800/80 bg-emerald-950/40 text-xs text-emerald-300 mb-6 font-mono">
        <span>Turborepo</span> • <span>TanStack Start</span> • <span>NestJS v12</span>
      </div>
      <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight">
        Modern NestJS with <span className="text-emerald-400">TanStack Start</span>
      </h1>
      <p className="mt-4 max-w-xl text-neutral-400 sm:text-lg">
        Fullstack type-safe monorepo powered by TanStack Start, Fastify, and Drizzle ORM.
      </p>
      <div className="mt-8 flex flex-wrap gap-4 justify-center">
        <a
          href="http://localhost:3001/health"
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-neutral-950 hover:bg-emerald-400 transition"
        >
          Check API Health
        </a>
        <a
          href="http://localhost:3001/docs"
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-neutral-700 bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 transition"
        >
          Explore OpenAPI Docs
        </a>
      </div>
    </div>
  )
}
`
  await fs.writeFile(path.join(routesDir, 'index.tsx'), indexRoute, 'utf8')

  // src/routeTree.gen.ts
  const routeTreeGen = `/* eslint-disable */
// @ts-nocheck
// noinspection JSUnusedGlobalSymbols

import { Route as rootRoute } from './routes/__root'
import { Route as IndexImport } from './routes/index'

const IndexRoute = IndexImport.update({
  id: '/',
  path: '/',
  getParentRoute: () => rootRoute,
} as any)

declare module '@tanstack/react-router' {
  interface FileRoutesByPath {
    '/': {
      id: '/'
      path: '/'
      fullPath: '/'
      preLoaderRoute: typeof IndexImport
      parentRoute: typeof rootRoute
    }
  }
}

export const routeTree = rootRoute.addChildren([IndexRoute])
`
  await fs.writeFile(
    path.join(srcDir, 'routeTree.gen.ts'),
    routeTreeGen,
    'utf8',
  )

  // src/main.tsx
  const mainTsx = `import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import './index.css'

const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)
`
  await fs.writeFile(path.join(srcDir, 'main.tsx'), mainTsx, 'utf8')

  // index.html
  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Better Nest + TanStack Start</title>
  </head>
  <body class="min-h-screen bg-neutral-950 text-neutral-50 antialiased font-sans">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
  await fs.writeFile(path.join(appDir, 'index.html'), indexHtml, 'utf8')
}

/**
 * Creates a modern TanStack Router Vite SPA for Standalone projects
 */
async function createTanStackRouterClient(clientDir: string) {
  await fs.ensureDir(clientDir)

  // 1. package.json
  const pkg = {
    name: 'client',
    private: true,
    version: '0.0.1',
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'vite build',
      preview: 'vite preview',
    },
    dependencies: {
      '@tanstack/react-router': '^1.170.33',
      clsx: '^2.1.1',
      'lucide-react': '^1.38.0',
      react: '^19.2.8',
      'react-dom': '^19.2.8',
      'tailwind-merge': '^3.0.2',
    },
    devDependencies: {
      '@tailwindcss/postcss': '^4.0.9',
      '@tanstack/router-plugin': '^1.168.36',
      '@types/node': '^24.0.0',
      '@types/react': '^19.2.18',
      '@types/react-dom': '^19.2.5',
      '@vitejs/plugin-react': '^6.1.1',
      tailwindcss: '^4.0.9',
      typescript: '^6.0.3',
      vite: '^8.2.2',
    },
  }

  await fs.writeJson(path.join(clientDir, 'package.json'), pkg, { spaces: 2 })

  // 2. vite.config.ts
  const viteConfig = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'

export default defineConfig({
  plugins: [TanStackRouterVite({ autoCodeSplitting: true }), react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
`
  await fs.writeFile(path.join(clientDir, 'vite.config.ts'), viteConfig, 'utf8')

  // 3. tsconfig.json
  const tsconfig = {
    compilerOptions: {
      target: 'ES2022',
      useDefineForClassFields: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      skipLibCheck: true,
      moduleResolution: 'bundler',
      resolveJsonModule: true,
      isolatedModules: true,
      noEmit: true,
      jsx: 'react-jsx',
      strict: true,
      types: ['vite/client'],
    },
    include: ['src'],
  }
  await fs.writeJson(path.join(clientDir, 'tsconfig.json'), tsconfig, {
    spaces: 2,
  })

  // 4. index.html
  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Better Nest + TanStack Router</title>
  </head>
  <body class="min-h-screen bg-neutral-950 text-neutral-50 antialiased font-sans">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
  await fs.writeFile(path.join(clientDir, 'index.html'), indexHtml, 'utf8')

  // 5. Source code
  const srcDir = path.join(clientDir, 'src')
  const routesDir = path.join(srcDir, 'routes')
  await fs.ensureDir(routesDir)

  // src/index.css
  const indexCss = `@import "tailwindcss";
`
  await fs.writeFile(path.join(srcDir, 'index.css'), indexCss, 'utf8')

  // src/routes/__root.tsx
  const rootRoute = `import { createRootRoute, Link, Outlet } from '@tanstack/react-router'
import '../index.css'

export const Route = createRootRoute({
  component: () => (
    <div className="flex min-h-screen flex-col bg-neutral-950 text-neutral-50 antialiased font-sans">
      <header className="border-b border-neutral-800 bg-neutral-900/50 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-bold text-lg text-emerald-400">Better-Nest</span>
          <span className="text-xs px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800 text-emerald-300 font-mono">
            TanStack Router (SPA)
          </span>
        </div>
        <nav className="flex gap-4 text-sm font-medium">
          <Link to="/" className="text-neutral-400 hover:text-white transition">
            Home
          </Link>
          <a
            href="http://localhost:3001/docs"
            target="_blank"
            rel="noreferrer"
            className="text-neutral-400 hover:text-white transition"
          >
            API Docs (Scalar)
          </a>
        </nav>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  ),
})
`
  await fs.writeFile(path.join(routesDir, '__root.tsx'), rootRoute, 'utf8')

  // src/routes/index.tsx
  const indexRoute = `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: Index,
})

function Index() {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight">
        Modern NestJS with <span className="text-emerald-400">TanStack Router</span>
      </h1>
      <p className="mt-4 max-w-xl text-neutral-400 sm:text-lg">
        Fullstack type safety powered by TanStack Router, Vite, Fastify, and Drizzle ORM.
      </p>
      <div className="mt-8 flex flex-wrap gap-4 justify-center">
        <a
          href="http://localhost:3001/health"
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-neutral-950 hover:bg-emerald-400 transition"
        >
          Check API Health
        </a>
        <a
          href="http://localhost:3001/docs"
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-neutral-700 bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 transition"
        >
          Explore OpenAPI Docs
        </a>
      </div>
    </div>
  )
}
`
  await fs.writeFile(path.join(routesDir, 'index.tsx'), indexRoute, 'utf8')

  // src/routeTree.gen.ts
  const routeTreeGen = `/* eslint-disable */
// @ts-nocheck
// noinspection JSUnusedGlobalSymbols

import { Route as rootRoute } from './routes/__root'
import { Route as IndexImport } from './routes/index'

const IndexRoute = IndexImport.update({
  id: '/',
  path: '/',
  getParentRoute: () => rootRoute,
} as any)

declare module '@tanstack/react-router' {
  interface FileRoutesByPath {
    '/': {
      id: '/'
      path: '/'
      fullPath: '/'
      preLoaderRoute: typeof IndexImport
      parentRoute: typeof rootRoute
    }
  }
}

export const routeTree = rootRoute.addChildren([IndexRoute])
`
  await fs.writeFile(
    path.join(srcDir, 'routeTree.gen.ts'),
    routeTreeGen,
    'utf8',
  )

  // src/main.tsx
  const mainTsx = `import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import './index.css'

const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)
`
  await fs.writeFile(path.join(srcDir, 'main.tsx'), mainTsx, 'utf8')
}

/**
 * Scaffolds TanStack Router client SPA for Turborepo Monorepo (apps/web)
 */
async function createTanStackRouterMonorepoApp(
  appDir: string,
  config: ProjectConfig,
) {
  await fs.ensureDir(appDir)

  // 1. package.json
  const dependencies: Record<string, string> = {
    '@repo/contracts': 'workspace:*',
    '@repo/ui': 'workspace:*',
    '@tanstack/react-router': '^1.170.33',
    '@tanstack/react-query': '^5.90.2',
    clsx: '^2.1.1',
    'lucide-react': '^1.38.0',
    react: '^19.2.8',
    'react-dom': '^19.2.8',
    'tailwind-merge': '^3.0.2',
  }

  if (config.api === 'orpc') {
    dependencies['@repo/api'] = 'workspace:*'
  }

  const pkg = {
    name: '@repo/web',
    private: true,
    version: '0.0.1',
    type: 'module',
    scripts: {
      dev: 'vite dev --port 3000',
      build: 'vite build',
      preview: 'vite preview',
      'check-types': 'tsc --noEmit',
    },
    dependencies,
    devDependencies: {
      '@repo/tsconfig': 'workspace:*',
      '@tailwindcss/postcss': '^4.0.9',
      '@tanstack/router-plugin': '^1.168.36',
      '@types/node': '^24.0.0',
      '@types/react': '^19.2.18',
      '@types/react-dom': '^19.2.5',
      '@vitejs/plugin-react': '^6.1.1',
      tailwindcss: '^4.0.9',
      typescript: '^6.0.3',
      vite: '^8.2.2',
    },
  }

  await fs.writeJson(path.join(appDir, 'package.json'), pkg, { spaces: 2 })

  // 2. vite.config.ts
  const viteConfig = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'

export default defineConfig({
  plugins: [TanStackRouterVite({ autoCodeSplitting: true }), react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
`
  await fs.writeFile(path.join(appDir, 'vite.config.ts'), viteConfig, 'utf8')

  // 3. tsconfig.json
  const tsconfig = {
    extends: '@repo/tsconfig/base.json',
    compilerOptions: {
      target: 'ES2022',
      useDefineForClassFields: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      skipLibCheck: true,
      moduleResolution: 'bundler',
      resolveJsonModule: true,
      isolatedModules: true,
      noEmit: true,
      jsx: 'react-jsx',
      strict: true,
      types: ['vite/client'],
    },
    include: ['src'],
  }
  await fs.writeJson(path.join(appDir, 'tsconfig.json'), tsconfig, {
    spaces: 2,
  })

  // 4. index.html
  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Better Nest + TanStack Router</title>
  </head>
  <body class="min-h-screen bg-neutral-950 text-neutral-50 antialiased font-sans">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
  await fs.writeFile(path.join(appDir, 'index.html'), indexHtml, 'utf8')

  // 5. Source code
  const srcDir = path.join(appDir, 'src')
  const routesDir = path.join(srcDir, 'routes')
  await fs.ensureDir(routesDir)

  // src/index.css
  const indexCss = `@import "tailwindcss";
`
  await fs.writeFile(path.join(srcDir, 'index.css'), indexCss, 'utf8')

  // src/routes/__root.tsx
  const rootRoute = `import { createRootRoute, Link, Outlet } from '@tanstack/react-router'
import '../index.css'

export const Route = createRootRoute({
  component: () => (
    <div className="flex min-h-screen flex-col bg-neutral-950 text-neutral-50 antialiased font-sans">
      <header className="border-b border-neutral-800 bg-neutral-900/50 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-bold text-lg text-emerald-400">Better-Nest</span>
          <span className="text-xs px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800 text-emerald-300 font-mono">
            TanStack Router (SPA)
          </span>
        </div>
        <nav className="flex gap-4 text-sm font-medium">
          <Link to="/" className="text-neutral-400 hover:text-white transition">
            Home
          </Link>
          <Link to="/posts" className="text-neutral-400 hover:text-white transition">
            Posts
          </Link>
          <a
            href="http://localhost:3001/docs"
            target="_blank"
            rel="noreferrer"
            className="text-neutral-400 hover:text-white transition"
          >
            API Docs (Scalar)
          </a>
        </nav>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  ),
})
`
  await fs.writeFile(path.join(routesDir, '__root.tsx'), rootRoute, 'utf8')

  // src/routes/index.tsx
  const indexRoute = `import { createFileRoute, Link } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: Index,
})

function Index() {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-800/80 bg-emerald-950/40 text-xs text-emerald-300 mb-6 font-mono">
        <span>Turborepo</span> • <span>TanStack Router</span> • <span>NestJS v12</span>
      </div>
      <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight">
        Modern NestJS with <span className="text-emerald-400">TanStack Router</span>
      </h1>
      <p className="mt-4 max-w-xl text-neutral-400 sm:text-lg">
        Pure client-side Vite SPA with end-to-end type safety, Tailwind CSS v4, and Fastify backend.
      </p>
      <div className="mt-8 flex flex-wrap gap-4 justify-center">
        <Link
          to="/posts"
          className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-neutral-950 hover:bg-emerald-400 transition"
        >
          View Posts Demo
        </Link>
        <a
          href="http://localhost:3001/health"
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-neutral-700 bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 transition"
        >
          API Health
        </a>
        <a
          href="http://localhost:3001/docs"
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-neutral-700 bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 transition"
        >
          OpenAPI Docs
        </a>
      </div>
    </div>
  )
}
`
  await fs.writeFile(path.join(routesDir, 'index.tsx'), indexRoute, 'utf8')

  // src/routes/posts.tsx
  const isOrpc = config.api === 'orpc'
  const postsRoute = isOrpc
    ? `import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { orpc } from '@repo/api'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export const Route = createFileRoute('/posts')({
  component: PostsPage,
})

function PostsPage() {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')

  const { data: posts = [], isLoading } = useQuery(orpc.posts.list.queryOptions())

  const createMutation = useMutation(
    orpc.posts.create.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.posts.list.key() })
        setTitle('')
        setContent('')
      },
    }),
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    createMutation.mutate({ title, content: content || undefined })
  }

  return (
    <div className="max-w-4xl mx-auto py-12 px-6">
      <h2 className="text-2xl font-bold mb-6 text-white">Posts Management</h2>

      <form onSubmit={handleSubmit} className="mb-8 p-6 rounded-xl border border-neutral-800 bg-neutral-900/50 space-y-4">
        <h3 className="text-lg font-semibold text-emerald-400">Create New Post</h3>
        <div>
          <input
            type="text"
            placeholder="Post Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            required
          />
        </div>
        <div>
          <textarea
            placeholder="Post Content (optional)"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            rows={3}
          />
        </div>
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="px-5 py-2.5 rounded-lg bg-emerald-500 text-neutral-950 font-semibold hover:bg-emerald-400 transition disabled:opacity-50"
        >
          {createMutation.isPending ? 'Publishing...' : 'Publish Post'}
        </button>
      </form>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-neutral-300">All Posts</h3>
        {isLoading ? (
          <p className="text-neutral-500">Loading posts...</p>
        ) : posts.length === 0 ? (
          <p className="text-neutral-500">No posts found yet. Create the first one above!</p>
        ) : (
          posts.map((post: any) => (
            <div key={post.id} className="p-4 rounded-lg border border-neutral-800 bg-neutral-900/30">
              <h4 className="font-semibold text-white">{post.title}</h4>
              {post.content && <p className="text-sm text-neutral-400 mt-1">{post.content}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
`
    : `import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export const Route = createFileRoute('/posts')({
  component: PostsPage,
})

function PostsPage() {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ['posts'],
    queryFn: async () => {
      const res = await fetch('/api/posts')
      if (!res.ok) throw new Error('Failed to fetch posts')
      return res.json()
    },
  })

  const createMutation = useMutation({
    mutationFn: async (newPost: { title: string; content?: string }) => {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPost),
      })
      if (!res.ok) throw new Error('Failed to create post')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] })
      setTitle('')
      setContent('')
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    createMutation.mutate({ title, content: content || undefined })
  }

  return (
    <div className="max-w-4xl mx-auto py-12 px-6">
      <h2 className="text-2xl font-bold mb-6 text-white">Posts Management</h2>

      <form onSubmit={handleSubmit} className="mb-8 p-6 rounded-xl border border-neutral-800 bg-neutral-900/50 space-y-4">
        <h3 className="text-lg font-semibold text-emerald-400">Create New Post</h3>
        <div>
          <input
            type="text"
            placeholder="Post Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            required
          />
        </div>
        <div>
          <textarea
            placeholder="Post Content (optional)"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            rows={3}
          />
        </div>
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="px-5 py-2.5 rounded-lg bg-emerald-500 text-neutral-950 font-semibold hover:bg-emerald-400 transition disabled:opacity-50"
        >
          {createMutation.isPending ? 'Publishing...' : 'Publish Post'}
        </button>
      </form>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-neutral-300">All Posts</h3>
        {isLoading ? (
          <p className="text-neutral-500">Loading posts...</p>
        ) : posts.length === 0 ? (
          <p className="text-neutral-500">No posts found yet. Create the first one above!</p>
        ) : (
          posts.map((post: any) => (
            <div key={post.id} className="p-4 rounded-lg border border-neutral-800 bg-neutral-900/30">
              <h4 className="font-semibold text-white">{post.title}</h4>
              {post.content && <p className="text-sm text-neutral-400 mt-1">{post.content}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
`
  await fs.writeFile(path.join(routesDir, 'posts.tsx'), postsRoute, 'utf8')

  // src/routeTree.gen.ts
  const routeTreeGen = `/* eslint-disable */
// @ts-nocheck
// noinspection JSUnusedGlobalSymbols

import { Route as rootRoute } from './routes/__root'
import { Route as IndexImport } from './routes/index'
import { Route as PostsImport } from './routes/posts'

const IndexRoute = IndexImport.update({
  id: '/',
  path: '/',
  getParentRoute: () => rootRoute,
} as any)

const PostsRoute = PostsImport.update({
  id: '/posts',
  path: '/posts',
  getParentRoute: () => rootRoute,
} as any)

declare module '@tanstack/react-router' {
  interface FileRoutesByPath {
    '/': {
      id: '/'
      path: '/'
      fullPath: '/'
      preLoaderRoute: typeof IndexImport
      parentRoute: typeof rootRoute
    }
    '/posts': {
      id: '/posts'
      path: '/posts'
      fullPath: '/posts'
      preLoaderRoute: typeof PostsImport
      parentRoute: typeof rootRoute
    }
  }
}

export const routeTree = rootRoute.addChildren([IndexRoute, PostsRoute])
`
  await fs.writeFile(
    path.join(srcDir, 'routeTree.gen.ts'),
    routeTreeGen,
    'utf8',
  )

  // src/main.tsx
  const mainTsx = `import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import './index.css'

const queryClient = new QueryClient()
const router = createRouter({
  routeTree,
  context: {
    queryClient,
  },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>,
)
`
  await fs.writeFile(path.join(srcDir, 'main.tsx'), mainTsx, 'utf8')
}
