#!/usr/bin/env node
import { preview, resume, verify } from './preview'
import { handleAddCommand } from './commands/add'
import { handleGenerateCommand } from './commands/generate'
import {
  intro,
  outro,
  text,
  select,
  multiselect,
  confirm,
  isCancel,
  cancel,
  spinner,
  note,
} from '@clack/prompts'
import { program } from 'commander'
import pc from 'picocolors'
import path from 'path'
import fs from 'fs-extra'
import { execSync } from 'child_process'
import { printBanner } from './utils/banner'
import {
  detectPackageManager,
  getInstallCommand,
  getRunCommand,
  type PackageManager,
} from './utils/pm'
import { initGit, setupHusky } from './utils/git'
import { getAddonOptions, getDefaultAddonIds } from './addons/index'
import {
  executeGenerator,
  type Architecture,
  type Frontend,
  type HttpAdapter,
  type Database,
  type Orm,
  type AuthProvider,
  type ApiDocs,
  type ApiType,
  type ValidationLibrary,
  type ProjectConfig,
} from './generator'

async function main() {
  const firstArg = process.argv[2]
  if (firstArg === 'preview') return preview(process.argv.slice(3))
  if (firstArg === 'resume') return resume(process.argv.slice(3))
  if (firstArg === 'verify') return verify(process.argv.slice(3))
  if (firstArg === 'add') {
    await handleAddCommand(process.argv[3])
    return
  }
  if (firstArg === 'g' || firstArg === 'generate') {
    await handleGenerateCommand(process.argv[3], process.argv[4])
    return
  }
  if (firstArg === 'new') {
    process.argv.splice(2, 1)
  }

  printBanner()

  program
    .name('better-nest')
    .description(
      'Better-Nest CLI (bn) - Scaffold and develop production-grade NestJS applications\n\n' +
        'Commands & Developer Workflows:\n' +
        '  bn [projectName]               Scaffold a new Better-Nest project (default)\n' +
        '  bn preview [projectName]        Build with a coding agent (v2 preview)\n' +
        '  bn resume <projectName>         Continue a saved preview handoff\n' +
        '  bn verify                       Verify a generated preview project\n' +
        '  bn new [projectName]           Scaffold a new Better-Nest project\n' +
        '  bn add <addon>                 Install & configure an addon (bullmq, cache, storage, docker, mcp, husky)\n' +
        '  bn g <resource|co|s|mo> <name> Generate enterprise schematics (resource, controller, service, module)',
    )
    .argument('[projectName]', 'Name of the project')
    .option('--arch <architecture>', 'Architecture type (standalone, monorepo)')
    .option(
      '--frontend <frontend>',
      'Frontend framework (next, tanstack-start, tanstack-router, none)',
    )
    .option(
      '--validation <library>',
      'Schema validation library (zod, class-validator)',
    )
    .option('--api <api>', 'API / Type-Safety transport (orpc, none)')
    .option('--http <httpAdapter>', 'HTTP platform adapter (fastify, express)')
    .option('--db <database>', 'Database (postgres, sqlite, mongodb, none)')
    .option('--orm <orm>', 'ORM (drizzle, mongoose, none)')
    .option('--auth <authProvider>', 'Authentication (better-auth, none)')
    .option('--docs <apiDocs>', 'API documentation (scalar, swagger, none)')
    .option('--pm <packageManager>', 'Package manager (bun, pnpm, npm)')
    .option(
      '-a, --addons <addons...>',
      'Addons to include (husky, docker, mcp)',
    )
    .option('--no-addons', 'Disable all addons')
    .option('--docker', 'Include Docker configuration')
    .option('--no-docker', 'Exclude Docker configuration')
    .option('--husky', 'Setup Husky pre-commit hooks')
    .option('--no-husky', 'Skip Husky setup')
    .option('--mcp', 'Setup AI Agent / MCP configuration')
    .option('--no-mcp', 'Skip MCP configuration')
    .option('--bullmq', 'Include BullMQ & Redis queue setup')
    .option('--no-bullmq', 'Skip BullMQ setup')
    .option('--cache', 'Include @nestjs/cache-manager setup')
    .option('--no-cache', 'Skip Cache Manager setup')
    .option('--storage', 'Include Cloud Storage (S3 / R2 / MinIO) setup')
    .option('--no-storage', 'Skip Cloud Storage setup')
    .option('--git', 'Initialize a git repository')
    .option('--no-git', 'Skip git repository initialization')
    .option('--install', 'Install dependencies')
    .option('--no-install', 'Skip dependency installation')
    .option('-y, --yes', 'Skip prompts and use defaults')
    .version('0.5.0')

  program.parse()

  const cliArgs = program.args
  const cliOpts = program.opts()
  const defaultPm = detectPackageManager()

  intro(pc.bgCyan(pc.black(' create-better-nest ')))

  // 1. Resolve Project Name / Directory
  let projectName = cliArgs[0]
  if (!projectName) {
    if (cliOpts.yes) {
      projectName = 'my-nest-app'
    } else {
      const response = await text({
        message: 'What is the name of your project?',
        placeholder: 'my-nest-app',
        defaultValue: 'my-nest-app',
        validate(value) {
          if (!value || value.trim().length === 0)
            return 'Project name is required'
          if (!/^[a-zA-Z0-9-_.]+$/.test(value))
            return 'Project name can only contain letters, numbers, hyphens, and underscores'
        },
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      projectName = response
    }
  }

  const targetDir = path.resolve(process.cwd(), projectName)

  if (await fs.pathExists(targetDir)) {
    const files = await fs.readdir(targetDir)
    if (files.length > 0) {
      cancel(`Directory "${projectName}" already exists and is not empty.`)
      process.exit(1)
    }
  }

  // 2. Resolve Architecture
  let arch: Architecture = cliOpts.arch as Architecture
  if (!arch || !['standalone', 'monorepo'].includes(arch)) {
    if (cliOpts.yes) {
      arch = 'standalone'
    } else {
      const response = await select({
        message: 'Select project architecture:',
        options: [
          {
            value: 'standalone',
            label: 'Standalone Backend API / Fullstack',
            hint: 'Single package NestJS application',
          },
          {
            value: 'monorepo',
            label: 'Turborepo Monorepo',
            hint: 'Multi-package workspace with apps/ and packages/',
          },
        ],
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      arch = response as Architecture
    }
  }

  // 3. Resolve Frontend
  let frontend: Frontend = cliOpts.frontend as Frontend
  const validFrontends =
    arch === 'monorepo'
      ? ['next', 'tanstack-start', 'tanstack-router', 'none']
      : ['none', 'tanstack-router']

  if (!frontend || !validFrontends.includes(frontend)) {
    if (cliOpts.yes) {
      frontend = arch === 'monorepo' ? 'next' : 'none'
    } else {
      const options =
        arch === 'monorepo'
          ? [
              {
                value: 'next',
                label: 'Next.js 16',
                hint: 'App Router + shadcn/ui + Tailwind v4',
              },
              {
                value: 'tanstack-start',
                label: 'TanStack Start',
                hint: 'Fullstack SSR React framework + TanStack Router',
              },
              {
                value: 'tanstack-router',
                label: 'TanStack Router (SPA)',
                hint: 'Pure client-side Vite + React 19 SPA with Tailwind v4',
              },
              { value: 'none', label: 'None', hint: 'Pure backend monorepo' },
            ]
          : [
              { value: 'none', label: 'None', hint: 'API only' },
              {
                value: 'tanstack-router',
                label: 'TanStack Router',
                hint: 'Client SPA with Vite + React + shadcn/ui',
              },
            ]

      const response = await select({
        message: 'Select frontend framework:',
        options,
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      frontend = response as Frontend
    }
  }

  // 4. Resolve Schema Validation Library
  let validation: ValidationLibrary = cliOpts.validation as ValidationLibrary
  if (!validation || !['zod', 'class-validator'].includes(validation)) {
    if (cliOpts.yes) {
      validation = 'zod'
    } else {
      const response = await select({
        message: 'Select schema validation library:',
        options: [
          {
            value: 'zod',
            label: 'Zod (Standard Schema v1)',
            hint: 'Recommended - End-to-end type sharing with frontend & oRPC',
          },
          {
            value: 'class-validator',
            label: 'class-validator',
            hint: 'Traditional NestJS class-transformer decorators',
          },
        ],
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      validation = response as ValidationLibrary
    }
  }

  // Check compatibility
  if (cliOpts.api === 'orpc' && validation === 'class-validator') {
    cancel(
      'Invalid combination: oRPC requires Standard Schema (Zod) and cannot be used with class-validator.',
    )
    process.exit(1)
  }

  // 5. Resolve API / Type-Safety Transport Layer
  let api: ApiType = cliOpts.api as ApiType
  if (arch === 'monorepo') {
    if (validation === 'class-validator') {
      api = 'none'
    } else if (!api || !['orpc', 'none'].includes(api)) {
      if (cliOpts.yes) {
        api = 'orpc'
      } else {
        const response = await select({
          message: 'Select API / End-to-End Type Safety:',
          options: [
            {
              value: 'orpc',
              label: 'oRPC (v2 Beta)',
              hint: 'Contract-first type-safe RPC + OpenAPI + TanStack Query',
            },
            {
              value: 'none',
              label: 'None (Standard REST)',
              hint: 'Remove @repo/api, use scalable feature architecture in frontend',
            },
          ],
        })
        if (isCancel(response)) {
          cancel('Operation cancelled.')
          process.exit(0)
        }
        api = response as ApiType
      }
    }
  } else {
    api = 'none'
  }

  // 6. Resolve HTTP Platform Adapter
  let http: HttpAdapter = cliOpts.http as HttpAdapter
  if (!http || !['fastify', 'express'].includes(http)) {
    if (cliOpts.yes) {
      http = 'fastify'
    } else {
      const response = await select({
        message: 'Select HTTP platform adapter:',
        options: [
          {
            value: 'fastify',
            label: 'Fastify',
            hint: 'Recommended - ultra-high throughput',
          },
          {
            value: 'express',
            label: 'Express',
            hint: 'Standard NestJS compatibility',
          },
        ],
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      http = response as HttpAdapter
    }
  }

  // 7. Resolve Database & ORM
  let db: Database = cliOpts.db as Database
  if (!db || !['postgres', 'sqlite', 'mongodb', 'none'].includes(db)) {
    if (cliOpts.yes) {
      db = 'postgres'
    } else {
      const response = await select({
        message: 'Select Database:',
        options: [
          {
            value: 'postgres',
            label: 'PostgreSQL',
            hint: 'Recommended with Drizzle ORM',
          },
          {
            value: 'sqlite',
            label: 'SQLite',
            hint: 'Local file-based, zero configuration',
          },
          {
            value: 'mongodb',
            label: 'MongoDB',
            hint: 'Document database with Mongoose (@nestjs/mongoose)',
          },
          { value: 'none', label: 'None', hint: 'Stateless / In-memory store' },
        ],
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      db = response as Database
    }
  }

  const orm: Orm =
    db === 'mongodb' ? 'mongoose' : db === 'none' ? 'none' : 'drizzle'

  // 8. Resolve Authentication
  let auth: AuthProvider = cliOpts.auth as AuthProvider
  if (!auth || !['better-auth', 'none'].includes(auth)) {
    if (cliOpts.yes) {
      auth = 'better-auth'
    } else {
      const response = await select({
        message: 'Select Authentication:',
        options: [
          {
            value: 'better-auth',
            label: 'Better Auth',
            hint: 'Comprehensive TypeScript auth library',
          },
          { value: 'none', label: 'None', hint: 'Skip authentication setup' },
        ],
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      auth = response as AuthProvider
    }
  }

  // 9. Resolve API Documentation
  let docs: ApiDocs = cliOpts.docs as ApiDocs
  if (!docs || !['scalar', 'swagger', 'none'].includes(docs)) {
    if (cliOpts.yes) {
      docs = 'scalar'
    } else {
      const response = await select({
        message: 'Select API Documentation:',
        options: [
          {
            value: 'scalar',
            label: 'Scalar',
            hint: 'Recommended - Modern interactive client',
          },
          {
            value: 'swagger',
            label: 'Swagger UI',
            hint: 'Classic Swagger interactive UI',
          },
          { value: 'none', label: 'None', hint: 'Skip API documentation' },
        ],
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      docs = response as ApiDocs
    }
  }

  // 10. Resolve Package Manager
  let pm: PackageManager = cliOpts.pm as PackageManager
  if (!pm || !['bun', 'pnpm', 'npm'].includes(pm)) {
    if (cliOpts.yes) {
      pm = defaultPm
    } else {
      const response = await select({
        message: 'Select package manager:',
        options: [
          {
            value: 'bun',
            label: 'Bun',
            hint: defaultPm === 'bun' ? 'detected' : undefined,
          },
          {
            value: 'pnpm',
            label: 'pnpm',
            hint: defaultPm === 'pnpm' ? 'detected' : undefined,
          },
          {
            value: 'npm',
            label: 'npm',
            hint: defaultPm === 'npm' ? 'detected' : undefined,
          },
        ],
        initialValue: defaultPm,
      })
      if (isCancel(response)) {
        cancel('Operation cancelled.')
        process.exit(0)
      }
      pm = response as PackageManager
    }
  }

  // 11. Resolve Git
  let shouldGit: boolean = cliOpts.git !== undefined ? cliOpts.git : true
  if (cliOpts.git === undefined && !cliOpts.yes) {
    const response = await confirm({
      message: 'Initialize a Git repository?',
      initialValue: true,
    })
    if (isCancel(response)) {
      cancel('Operation cancelled.')
      process.exit(0)
    }
    shouldGit = response
  }

  // 12. Resolve Addons
  const hasSpecificAddonFlag =
    cliOpts.docker !== undefined ||
    cliOpts.husky !== undefined ||
    cliOpts.mcp !== undefined ||
    cliOpts.bullmq !== undefined ||
    cliOpts.cache !== undefined ||
    cliOpts.storage !== undefined ||
    cliOpts.addons !== undefined

  let selectedAddons: string[] = []
  if (cliOpts.addons === false) {
    selectedAddons = []
  } else if (Array.isArray(cliOpts.addons)) {
    selectedAddons = cliOpts.addons
  } else if (cliOpts.yes || hasSpecificAddonFlag) {
    selectedAddons = getDefaultAddonIds()
  } else {
    const initialAddons = getDefaultAddonIds().filter((id: string) => {
      if (id === 'husky' && !shouldGit) return false
      return true
    })

    const response = await multiselect({
      message: 'Select addons to include:',
      options: getAddonOptions().filter((opt: { value: string }) => {
        if (opt.value === 'husky' && !shouldGit) return false
        return true
      }),
      initialValues: initialAddons,
      required: false,
    })

    if (isCancel(response)) {
      cancel('Operation cancelled.')
      process.exit(0)
    }
    selectedAddons = response as string[]
  }

  // Flag overrides
  if (cliOpts.docker === false)
    selectedAddons = selectedAddons.filter((a) => a !== 'docker')
  if (cliOpts.docker === true && !selectedAddons.includes('docker'))
    selectedAddons.push('docker')
  if (cliOpts.husky === false || !shouldGit)
    selectedAddons = selectedAddons.filter((a) => a !== 'husky')
  if (cliOpts.husky === true && shouldGit && !selectedAddons.includes('husky'))
    selectedAddons.push('husky')
  if (cliOpts.mcp === false)
    selectedAddons = selectedAddons.filter((a) => a !== 'mcp')
  if (cliOpts.mcp === true && !selectedAddons.includes('mcp'))
    selectedAddons.push('mcp')
  if (cliOpts.bullmq === false)
    selectedAddons = selectedAddons.filter((a) => a !== 'bullmq')
  if (cliOpts.bullmq === true && !selectedAddons.includes('bullmq'))
    selectedAddons.push('bullmq')
  if (cliOpts.cache === false)
    selectedAddons = selectedAddons.filter((a) => a !== 'cache')
  if (cliOpts.cache === true && !selectedAddons.includes('cache'))
    selectedAddons.push('cache')
  if (cliOpts.storage === false)
    selectedAddons = selectedAddons.filter((a) => a !== 'storage')
  if (cliOpts.storage === true && !selectedAddons.includes('storage'))
    selectedAddons.push('storage')

  // 13. Resolve Install
  let shouldInstall: boolean =
    cliOpts.install !== undefined ? cliOpts.install : true
  if (cliOpts.install === undefined && !cliOpts.yes) {
    const response = await confirm({
      message: `Install dependencies with ${pm}?`,
      initialValue: true,
    })
    if (isCancel(response)) {
      cancel('Operation cancelled.')
      process.exit(0)
    }
    shouldInstall = response
  }

  // Project configuration object
  const projectConfig: ProjectConfig = {
    projectName,
    targetDir,
    pm,
    arch,
    frontend,
    validation,
    api,
    http,
    db,
    orm,
    auth,
    docs,
    git: shouldGit,
    addons: selectedAddons,
  }

  // Scaffolding execution
  const s = spinner()
  s.start(
    pc.cyan(
      `Scaffolding ${arch} project with custom stack into ./${projectName}...`,
    ),
  )

  try {
    // Execute Recipe Generator
    await executeGenerator(projectConfig)

    // Initialize Git
    if (shouldGit) {
      s.message('Initializing Git repository...')
      initGit(targetDir)
    }

    // Install dependencies
    if (shouldInstall) {
      s.message(`Installing dependencies with ${pm}...`)
      const installCmd = getInstallCommand(pm)
      execSync(installCmd, { cwd: targetDir, stdio: 'pipe' })

      // Setup Husky hooks if selected
      if (selectedAddons.includes('husky') && shouldGit) {
        s.message('Setting up Husky Git hooks...')
        setupHusky(targetDir, pm)
      }
    }

    s.stop(
      pc.green(
        `Project ${projectName} scaffolded successfully with ${arch} architecture!`,
      ),
    )

    // Final instructions
    const runDevCmd = getRunCommand(pm, 'dev')
    const cdCmd = `cd ${projectName}`

    note(
      `${pc.bold('Next steps:')}\n` +
        `  ${pc.cyan(cdCmd)}\n` +
        (!shouldInstall ? `  ${pc.cyan(getInstallCommand(pm))}\n` : '') +
        `  ${pc.cyan(runDevCmd)}\n\n` +
        `${pc.dim('Happy building with Better-Nest! 🚀')}`,
      'Success',
    )

    outro(pc.magenta('Crafted for peak NestJS developer velocity.'))
  } catch (error) {
    s.stop(pc.red('Scaffolding failed.'))
    console.error(error)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

export { handleAddCommand } from './commands/add'
export { handleGenerateCommand, generateResource } from './commands/generate'
export * from './project'
export * from './utils/naming'
