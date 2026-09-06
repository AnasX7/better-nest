import path from 'path'
import fs from 'fs-extra'
import type { ProjectConfig, Recipe } from '../types'

export const apiRecipe: Recipe = {
  id: 'api',
  name: 'API / Type-Safety Transport Layer',
  async apply(config: ProjectConfig) {
    if (config.arch !== 'monorepo') {
      return
    }

    const apiPkgDir = path.join(config.targetDir, 'packages/api')
    const webAppDir = path.join(config.targetDir, 'apps/web')
    const serverDir = path.join(config.targetDir, 'apps/server')
    const contractsDir = path.join(config.targetDir, 'packages/contracts')

    if (config.api === 'none') {
      // 1. Remove packages/api entirely
      if (await fs.pathExists(apiPkgDir)) {
        await fs.remove(apiPkgDir)
      }

      // 2. Remove @repo/api from apps/web/package.json
      const webPkgPath = path.join(webAppDir, 'package.json')
      if (await fs.pathExists(webPkgPath)) {
        const pkg = await fs.readJson(webPkgPath)
        if (pkg.dependencies) {
          delete pkg.dependencies['@repo/api']
        }
        await fs.writeJson(webPkgPath, pkg, { spaces: 2 })
      }

      // 3. Remove @repo/api from apps/web/next.config.ts
      const nextConfigPath = path.join(webAppDir, 'next.config.ts')
      if (await fs.pathExists(nextConfigPath)) {
        let content = await fs.readFile(nextConfigPath, 'utf8')
        content = content.replace(/'@repo\/api',\s*/, '')
        content = content.replace(/,\s*'@repo\/api'/, '')
        await fs.writeFile(nextConfigPath, content, 'utf8')
      }

      // 4. Scaffold scalable feature-based frontend architecture in apps/web
      if (await fs.pathExists(webAppDir)) {
        await scaffoldFeatureBasedFrontend(webAppDir)
      }
    } else if (config.api === 'orpc') {
      // 1. Add oRPC & OpenAPI to packages/contracts
      const contractsPkgPath = path.join(contractsDir, 'package.json')
      if (await fs.pathExists(contractsPkgPath)) {
        const pkg = await fs.readJson(contractsPkgPath)
        pkg.dependencies = pkg.dependencies || {}
        pkg.dependencies['@orpc/contract'] = '2.0.0-beta.33'
        pkg.dependencies['@orpc/openapi'] = '2.0.0-beta.33'
        await fs.writeJson(contractsPkgPath, pkg, { spaces: 2 })
      }

      // 2. Add domain postContract in packages/contracts/src/posts.ts
      const contractsPostsPath = path.join(contractsDir, 'src/posts.ts')
      if (await fs.pathExists(contractsPostsPath)) {
        let content = await fs.readFile(contractsPostsPath, 'utf8')
        if (!content.includes('postContract')) {
          content += `\nimport { oc } from '@orpc/contract'\nimport { openapi } from '@orpc/openapi'\n\nexport const postContract = oc.router({\n  list: oc\n    .meta(openapi({ method: 'GET', path: '/posts' }))\n    .input(\n      z\n        .object({\n          limit: z.number().default(20),\n          offset: z.number().default(0),\n        })\n        .optional(),\n    )\n    .output(z.array(postResponseSchema)),\n  create: oc\n    .meta(openapi({ method: 'POST', path: '/posts' }))\n    .input(createPostSchema)\n    .output(postResponseSchema),\n  getById: oc\n    .meta(openapi({ method: 'GET', path: '/posts/{id}' }))\n    .input(z.object({ id: z.string() }))\n    .output(postResponseSchema),\n})\n`
          await fs.writeFile(contractsPostsPath, content, 'utf8')
        }
      }

      // 3. Export unified routerContract in packages/contracts/src/index.ts with populateRouterContractOpenAPIPaths
      const contractsIndexPath = path.join(contractsDir, 'src/index.ts')
      if (await fs.pathExists(contractsIndexPath)) {
        let content = await fs.readFile(contractsIndexPath, 'utf8')
        if (!content.includes('routerContract')) {
          content = `import { oc } from '@orpc/contract'\nimport { populateRouterContractOpenAPIPaths } from '@orpc/openapi'\nimport { postContract } from './posts'\n\n${content}\n/**\n * Unified root oRPC contract router combining all domain contracts\n * populateRouterContractOpenAPIPaths automatically generates OpenAPI paths\n * based on procedure hierarchy (e.g. /posts/list, /posts/create, etc.)\n */\nexport const routerContract = populateRouterContractOpenAPIPaths(\n  oc.router({\n    posts: postContract,\n  }),\n)\n\nexport type RouterContract = typeof routerContract\n`
          await fs.writeFile(contractsIndexPath, content, 'utf8')
        }
      }

      // 4. Add oRPC dependencies to packages/api
      const apiPkgPath = path.join(apiPkgDir, 'package.json')
      if (await fs.pathExists(apiPkgPath)) {
        const pkg = await fs.readJson(apiPkgPath)
        pkg.dependencies = pkg.dependencies || {}
        pkg.dependencies['@orpc/client'] = '2.0.0-beta.33'
        pkg.dependencies['@orpc/contract'] = '2.0.0-beta.33'
        pkg.dependencies['@orpc/openapi'] = '2.0.0-beta.33'
        pkg.dependencies['@orpc/tanstack-query'] = '2.0.0-beta.33'
        await fs.writeJson(apiPkgPath, pkg, { spaces: 2 })
      }

      // 5. Update packages/api/src/index.ts with OpenAPILink using unified routerContract and TanStack Query utils
      const apiIndexPath = path.join(apiPkgDir, 'src/index.ts')
      if (await fs.pathExists(apiIndexPath)) {
        const orpcClientCode = `import { createORPCClient } from '@orpc/client'
import { OpenAPILink } from '@orpc/openapi/fetch'
import type { JsonifiedClient } from '@orpc/openapi'
import type { RouterContractClient } from '@orpc/contract'
import { createTanstackQueryUtils, type RouterUtils } from '@orpc/tanstack-query'
import { routerContract } from '@repo/contracts'
import { env } from '@repo/env/web'
import type {
  CreatePostDto,
  PostResponse,
  StandardResponse,
  UpdatePostDto,
} from '@repo/contracts'

/**
 * oRPC OpenAPI Link configured for the NestJS backend
 */
export const openApiLink = new OpenAPILink(routerContract, {
  origin: env.NEXT_PUBLIC_API_URL || 'http://localhost:3001',
  url: '/api',
  fetch: (input, init) =>
    globalThis.fetch(input, {
      ...init,
      credentials: 'include',
    }),
})

/**
 * Strongly typed oRPC client created from OpenAPI link and the unified routerContract
 * Scales across all domain routers (e.g. orpcClient.posts.*, orpcClient.users.*)
 */
export const orpcClient: JsonifiedClient<
  RouterContractClient<typeof routerContract>
> = createORPCClient(openApiLink)

/**
 * TanStack Query helpers for oRPC (provides .queryOptions, .mutationOptions, .key)
 * e.g. orpc.posts.list.queryOptions({ input: { limit: 10 } })
 */
export const orpc: RouterUtils<typeof orpcClient> = createTanstackQueryUtils(orpcClient)

/**
 * REST ApiClient for backward-compatibility
 */
export interface ApiClientOptions {
  baseUrl?: string
  fetchFn?: typeof fetch
}

export class ApiClient {
  private readonly baseUrl: string
  private readonly fetchFn: typeof fetch

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = options.baseUrl ?? \`\${env.NEXT_PUBLIC_API_URL}/api\`
    this.fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis)
  }

  private async request<T>(
    path: string,
    options?: RequestInit,
  ): Promise<StandardResponse<T>> {
    const url = \`\${this.baseUrl}\${path}\`
    const res = await this.fetchFn(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      credentials: 'include',
    })

    const body = await res.json()
    if (!res.ok) {
      throw new Error(body.message || \`Request failed with status \${res.status}\`)
    }

    return body as StandardResponse<T>
  }

  readonly posts = {
    list: (limit = 20, offset = 0) =>
      this.request<PostResponse[]>(
        \`/posts?limit=\${limit}&offset=\${offset}\`,
      ),

    getById: (id: string) => this.request<PostResponse>(\`/posts/\${id}\`),

    create: (dto: CreatePostDto) =>
      this.request<PostResponse>('/posts', {
        method: 'POST',
        body: JSON.stringify(dto),
      }),

    update: (id: string, dto: UpdatePostDto) =>
      this.request<PostResponse>(\`/posts/\${id}\`, {
        method: 'PATCH',
        body: JSON.stringify(dto),
      }),

    delete: (id: string) =>
      this.request<{ success: boolean }>(\`/posts/\${id}\`, {
        method: 'DELETE',
      }),
  }
}

export const api = new ApiClient()
`
        await fs.writeFile(apiIndexPath, orpcClientCode, 'utf8')
      }

      // 6. Add @orpc/nest, @orpc/server, and @orpc/openapi to apps/server/package.json
      const serverPkgPath = path.join(serverDir, 'package.json')
      if (await fs.pathExists(serverPkgPath)) {
        const pkg = await fs.readJson(serverPkgPath)
        pkg.dependencies = pkg.dependencies || {}
        pkg.dependencies['@orpc/nest'] = '2.0.0-beta.33'
        pkg.dependencies['@orpc/server'] = '2.0.0-beta.33'
        pkg.dependencies['@orpc/openapi'] = '2.0.0-beta.33'
        await fs.writeJson(serverPkgPath, pkg, { spaces: 2 })
      }

      // 7. Configure ORPCModule.forRoot with RethrowHandlerPlugin and error interceptor in apps/server/src/app.module.ts
      const appModulePath = path.join(serverDir, 'src/app.module.ts')
      if (await fs.pathExists(appModulePath)) {
        let content = await fs.readFile(appModulePath, 'utf8')
        if (!content.includes('ORPCModule')) {
          const importsAddition = `import { Logger, Module } from '@nestjs/common'\nimport { ORPCModule } from '@orpc/nest'\nimport { onError, ORPCError } from '@orpc/server'\nimport { RethrowHandlerPlugin } from '@orpc/server/plugins'\n\nconst orpcLogger = new Logger('oRPC')\n`
          content = content.replace(
            `import { Module } from '@nestjs/common'`,
            importsAddition,
          )

          const orpcConfig = `ORPCModule.forRoot({\n      plugins: [\n        new RethrowHandlerPlugin({\n          filter: (error) => !(error instanceof ORPCError),\n        }),\n      ],\n      interceptors: [\n        onError((error) => {\n          orpcLogger.error(\`[oRPC Error]: \${error.message}\`, error.stack)\n        }),\n      ],\n    }),`

          content = content.replace(
            /imports:\s*\[/,
            `imports: [\n    ${orpcConfig}`,
          )
          await fs.writeFile(appModulePath, content, 'utf8')
        }
      }

      // 8. Update apps/server/src/posts/posts.controller.ts to implement routerContract.posts
      const postsControllerPath = path.join(
        serverDir,
        'src/posts/posts.controller.ts',
      )
      if (await fs.pathExists(postsControllerPath)) {
        const orpcControllerContent = `import { Controller, Logger } from '@nestjs/common'
import { Implement } from '@orpc/nest'
import { implement } from '@orpc/server'
import { AllowAnonymous, Session, type UserSession } from '@thallesp/nestjs-better-auth'
import { routerContract } from '@repo/contracts'
import { ResponseMessage } from '@/common/decorators/response-message.decorator'
import { PostsService } from './posts.service'

@Controller()
export class PostsController {
  private readonly logger = new Logger(PostsController.name)

  constructor(private readonly postsService: PostsService) {}

  @Implement(routerContract.posts.create)
  @ResponseMessage('Post created successfully')
  create(@Session() session: UserSession) {
    return implement(routerContract.posts.create).handler(async ({ input }) => {
      this.logger.log(\`Creating post for user: \${session.user.id}\`)
      return this.postsService.create(session.user.id, input)
    })
  }

  @AllowAnonymous()
  @Implement(routerContract.posts.list)
  @ResponseMessage('Posts retrieved successfully')
  findAll() {
    return implement(routerContract.posts.list).handler(async ({ input }) => {
      const limit = input?.limit ?? 20
      const offset = input?.offset ?? 0
      const result = await this.postsService.findAll(limit, offset)
      return result.data
    })
  }

  @AllowAnonymous()
  @Implement(routerContract.posts.getById)
  findOne() {
    return implement(routerContract.posts.getById).handler(async ({ input }) => {
      return this.postsService.findById(input.id)
    })
  }
}
`
        await fs.writeFile(postsControllerPath, orpcControllerContent, 'utf8')
      }

      // 9. Update apps/web/src/app/page.tsx to demonstrate orpc.posts queryOptions and mutationOptions
      const webPagePath = path.join(webAppDir, 'src/app/page.tsx')
      if (await fs.pathExists(webPagePath)) {
        const orpcPageContent = `'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { orpc } from '@repo/api'
import { authClient } from '@/lib/auth-client'
import { Button } from '@repo/ui/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@repo/ui/components/ui/card'
import { Input } from '@repo/ui/components/ui/input'
import { Textarea } from '@repo/ui/components/ui/textarea'
import { Badge } from '@repo/ui/components/ui/badge'
import { Alert, AlertDescription } from '@repo/ui/components/ui/alert'
import { PlusCircleIcon, LogOutIcon, LogInIcon } from 'lucide-react'

export default function Home() {
  const queryClient = useQueryClient()

  // 1. Better Auth: Use authClient directly
  const { data: session, isPending: sessionLoading } = authClient.useSession()

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  // 2. TanStack Query with oRPC: Fully typed queryOptions inferred from routerContract
  const {
    data: posts,
    isLoading: postsLoading,
    error: postsError,
  } = useQuery(
    orpc.posts.list.queryOptions({
      input: { limit: 20, offset: 0 },
    }),
  )

  // 3. TanStack Query with oRPC: Fully typed mutationOptions with automatic cache invalidation
  const createPostMutation = useMutation(
    orpc.posts.create.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.posts.list.key() })
        setTitle('')
        setContent('')
        setFormError(null)
      },
      onError: (err: Error) => {
        setFormError(err.message)
      },
    }),
  )

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || title.trim().length < 3) {
      setFormError('Title must be at least 3 characters')
      return
    }

    createPostMutation.mutate({
      title,
      content: content || undefined,
    })
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Hero Card */}
      <Card className="bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-card border-border">
        <CardHeader>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="outline" className="border-indigo-500/30 text-indigo-400">
              ⚡ Next.js 16 + React 19 + NestJS v12 + oRPC v2
            </Badge>
          </div>
          <CardTitle className="text-2xl sm:text-3xl font-bold tracking-tight">
            End-to-End Type-Safe Fullstack Architecture
          </CardTitle>
          <CardDescription className="text-sm">
            Contracts defined once in <code className="text-indigo-300 font-mono text-xs">@repo/contracts</code>,
            implemented in NestJS with <code className="text-indigo-300 font-mono text-xs">@Implement</code>,
            and queried from React with <code className="text-indigo-300 font-mono text-xs">orpc.posts.list.queryOptions()</code>.
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Grid: Auth Status & Post Creator */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Auth Section */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Authentication</CardTitle>
              <Badge variant="secondary">Better Auth</Badge>
            </div>
            <CardDescription className="text-xs">
              Direct <code>authClient</code> instance
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sessionLoading ? (
              <p className="text-xs text-muted-foreground">Checking session...</p>
            ) : session?.user ? (
              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs flex flex-col gap-1">
                  <span className="font-semibold text-foreground">{session.user.name}</span>
                  <span className="text-muted-foreground truncate">{session.user.email}</span>
                  <div className="mt-1">
                    <Badge variant="outline" className="text-[10px]">
                      Role: {session.user.role ?? 'user'}
                    </Badge>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => authClient.signOut()}
                  className="w-full"
                >
                  <LogOutIcon className="size-3.5 mr-2" />
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 text-xs text-muted-foreground">
                <p>Sign in to test protected endpoints and session validation.</p>
                <Button
                  size="sm"
                  onClick={() =>
                    authClient.signIn.email({
                      email: 'admin@example.com',
                      password: 'password123',
                    })
                  }
                  className="w-full"
                >
                  <LogInIcon className="size-3.5 mr-2" />
                  Sign In as Admin Demo
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Create Post Form */}
        <Card className="md:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Create Post</CardTitle>
              <Badge variant="secondary">oRPC Mutation</Badge>
            </div>
            <CardDescription className="text-xs">
              Mutated via <code>orpc.posts.create.mutationOptions()</code>
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleCreatePost}>
            <CardContent className="flex flex-col gap-3">
              <Input
                placeholder="Post title (min 3 characters)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Textarea
                placeholder="Post content (optional)"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={2}
              />
              {formError && (
                <Alert variant="destructive" className="py-2">
                  <AlertDescription className="text-xs">{formError}</AlertDescription>
                </Alert>
              )}
            </CardContent>
            <CardFooter className="flex justify-end">
              <Button type="submit" size="sm" disabled={createPostMutation.isPending}>
                <PlusCircleIcon className="size-3.5 mr-2" />
                {createPostMutation.isPending ? 'Publishing...' : 'Publish Post'}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>

      {/* Posts Feed */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-foreground">Posts Feed</h2>
            <Badge variant="secondary">orpc.posts.list</Badge>
          </div>
          <span className="text-xs text-muted-foreground">
            Total: {posts?.length ?? 0}
          </span>
        </div>

        {postsLoading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Loading posts from NestJS backend via oRPC...
          </div>
        ) : postsError ? (
          <Alert variant="destructive">
            <AlertDescription className="text-xs">
              Could not fetch posts. Make sure backend is running on port 3001. ({postsError.message})
            </AlertDescription>
          </Alert>
        ) : posts?.length === 0 ? (
          <Card className="p-8 text-center text-xs text-muted-foreground border-dashed">
            No posts found. Create one above or seed the database.
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {posts?.map((post) => (
              <Card key={post.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base">{post.title}</CardTitle>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                      {new Date(post.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  {post.content && (
                    <CardDescription className="text-xs line-clamp-3">
                      {post.content}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardFooter className="pt-2 flex items-center justify-between text-[11px] text-muted-foreground border-t">
                  <span>Author: {post.author?.name ?? 'Anonymous'}</span>
                  <span className="font-mono text-[10px]">ID: {post.id.slice(0, 8)}...</span>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
`
        await fs.writeFile(webPagePath, orpcPageContent, 'utf8')
      }
    }
  },
}

/**
 * Scaffolds the scalable feature-based frontend architecture in apps/web
 */
async function scaffoldFeatureBasedFrontend(webAppDir: string) {
  // 1. Create lib/api-client.ts
  const libDir = path.join(webAppDir, 'src/lib')
  await fs.ensureDir(libDir)

  const apiClientContent = `export class ApiError extends Error {
  constructor(
    public status: number,
    public data: unknown,
  ) {
    super(
      (data as { message?: string })?.message ||
        \`Request failed with status \${status}\`,
    )
    this.name = 'ApiError'
  }
}

export async function apiClient<T>(
  endpoint: string,
  options?: RequestInit,
): Promise<T> {
  const baseUrl =
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'
  const url = endpoint.startsWith('http')
    ? endpoint
    : \`\${baseUrl}/api\${endpoint}\`

  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    credentials: 'include',
  })

  const data = await res.json().catch(() => null)

  if (!res.ok) {
    throw new ApiError(res.status, data)
  }

  return data as T
}
`
  await fs.writeFile(
    path.join(libDir, 'api-client.ts'),
    apiClientContent,
    'utf8',
  )

  // 2. Create features/posts directory structure
  const postsFeatureDir = path.join(webAppDir, 'src/features/posts')
  const postsApiDir = path.join(postsFeatureDir, 'api')
  const postsComponentsDir = path.join(postsFeatureDir, 'components')
  const postsTypesDir = path.join(postsFeatureDir, 'types')

  await fs.ensureDir(postsApiDir)
  await fs.ensureDir(postsComponentsDir)
  await fs.ensureDir(postsTypesDir)

  // src/features/posts/types/index.ts
  const typesContent = `import type {
  CreatePostDto,
  PostResponse,
  StandardResponse,
  UpdatePostDto,
} from '@repo/contracts'

export type { CreatePostDto, PostResponse, StandardResponse, UpdatePostDto }
`
  await fs.writeFile(path.join(postsTypesDir, 'index.ts'), typesContent, 'utf8')

  // src/features/posts/api/get-posts.ts
  const getPostsContent = `import { apiClient } from '@/lib/api-client'
import type { PostResponse, StandardResponse } from '../types'

export async function getPosts(limit = 20, offset = 0) {
  return apiClient<StandardResponse<PostResponse[]>>(
    \`/posts?limit=\${limit}&offset=\${offset}\`,
  )
}
`
  await fs.writeFile(
    path.join(postsApiDir, 'get-posts.ts'),
    getPostsContent,
    'utf8',
  )

  // src/features/posts/api/create-post.ts
  const createPostContent = `import { apiClient } from '@/lib/api-client'
import type { CreatePostDto, PostResponse, StandardResponse } from '../types'

export async function createPost(dto: CreatePostDto) {
  return apiClient<StandardResponse<PostResponse>>('/posts', {
    method: 'POST',
    body: JSON.stringify(dto),
  })
}
`
  await fs.writeFile(
    path.join(postsApiDir, 'create-post.ts'),
    createPostContent,
    'utf8',
  )

  // src/features/posts/components/post-card.tsx
  const postCardContent = `import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@repo/ui/components/ui/card'
import type { PostResponse } from '../types'

interface PostCardProps {
  post: PostResponse
}

export function PostCard({ post }: PostCardProps) {
  return (
    <Card className="flex flex-col justify-between">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base">{post.title}</CardTitle>
          <span className="text-[10px] text-muted-foreground whitespace-nowrap">
            {new Date(post.createdAt).toLocaleDateString()}
          </span>
        </div>
        {post.content && (
          <CardDescription className="text-xs line-clamp-3">
            {post.content}
          </CardDescription>
        )}
      </CardHeader>
      <CardFooter className="pt-2 flex items-center justify-between text-[11px] text-muted-foreground border-t">
        <span>Author: {post.author?.name ?? 'Anonymous'}</span>
        <span className="font-mono text-[10px]">ID: {post.id.slice(0, 8)}...</span>
      </CardFooter>
    </Card>
  )
}
`
  await fs.writeFile(
    path.join(postsComponentsDir, 'post-card.tsx'),
    postCardContent,
    'utf8',
  )

  // src/features/posts/components/create-post-form.tsx
  const createPostFormContent = `'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@repo/ui/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@repo/ui/components/ui/card'
import { Input } from '@repo/ui/components/ui/input'
import { Textarea } from '@repo/ui/components/ui/textarea'
import { Badge } from '@repo/ui/components/ui/badge'
import { Alert, AlertDescription } from '@repo/ui/components/ui/alert'
import { PlusCircleIcon } from 'lucide-react'
import { createPost } from '../api/create-post'

export function CreatePostForm() {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: createPost,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] })
      setTitle('')
      setContent('')
      setFormError(null)
    },
    onError: (err: Error) => {
      setFormError(err.message)
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || title.trim().length < 3) {
      setFormError('Title must be at least 3 characters')
      return
    }
    mutation.mutate({ title, content: content || undefined })
  }

  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Create Post</CardTitle>
          <Badge variant="secondary">Feature Architecture</Badge>
        </div>
        <CardDescription className="text-xs">
          Managed via <code>src/features/posts</code>
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="flex flex-col gap-3">
          <Input
            placeholder="Post title (min 3 characters)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            placeholder="Post content (optional)"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={2}
          />
          {formError && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">{formError}</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="flex justify-end">
          <Button type="submit" size="sm" disabled={mutation.isPending}>
            <PlusCircleIcon className="size-3.5 mr-2" />
            {mutation.isPending ? 'Publishing...' : 'Publish Post'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
`
  await fs.writeFile(
    path.join(postsComponentsDir, 'create-post-form.tsx'),
    createPostFormContent,
    'utf8',
  )

  // src/features/posts/components/posts-feed.tsx
  const postsFeedContent = `'use client'

import { useQuery } from '@tanstack/react-query'
import { Badge } from '@repo/ui/components/ui/badge'
import { Card } from '@repo/ui/components/ui/card'
import { Alert, AlertDescription } from '@repo/ui/components/ui/alert'
import { getPosts } from '../api/get-posts'
import { PostCard } from './post-card'

export function PostsFeed() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['posts'],
    queryFn: () => getPosts(),
  })

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold text-foreground">Posts Feed</h2>
          <Badge variant="secondary">Feature-Based API</Badge>
        </div>
        <span className="text-xs text-muted-foreground">
          Total: {data?.data?.length ?? 0}
        </span>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          Loading posts from NestJS backend...
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">
            Could not fetch posts. Make sure backend is running on port 3001. ({error.message})
          </AlertDescription>
        </Alert>
      ) : data?.data?.length === 0 ? (
        <Card className="p-8 text-center text-xs text-muted-foreground border-dashed">
          No posts found. Create one above or seed the database.
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {data?.data?.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </section>
  )
}
`
  await fs.writeFile(
    path.join(postsComponentsDir, 'posts-feed.tsx'),
    postsFeedContent,
    'utf8',
  )

  // src/features/posts/index.ts
  const indexContent = `export * from './api/get-posts'
export * from './api/create-post'
export * from './components/post-card'
export * from './components/create-post-form'
export * from './components/posts-feed'
export * from './types'
`
  await fs.writeFile(
    path.join(postsFeatureDir, 'index.ts'),
    indexContent,
    'utf8',
  )

  // 3. Update apps/web/src/app/page.tsx
  const pageTsxPath = path.join(webAppDir, 'src/app/page.tsx')
  if (await fs.pathExists(pageTsxPath)) {
    const featurePageContent = `'use client'

import { authClient } from '@/lib/auth-client'
import { Button } from '@repo/ui/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@repo/ui/components/ui/card'
import { Badge } from '@repo/ui/components/ui/badge'
import { LogOutIcon, LogInIcon } from 'lucide-react'
import { CreatePostForm, PostsFeed } from '@/features/posts'

export default function Home() {
  const { data: session, isPending: sessionLoading } = authClient.useSession()

  return (
    <div className="flex flex-col gap-8">
      {/* Hero Card */}
      <Card className="bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-card border-border">
        <CardHeader>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="outline" className="border-indigo-500/30 text-indigo-400">
              ⚡ Next.js 16 + React 19 + NestJS v12
            </Badge>
          </div>
          <CardTitle className="text-2xl sm:text-3xl font-bold tracking-tight">
            Feature-Driven Fullstack Architecture
          </CardTitle>
          <CardDescription className="text-sm">
            Scalable domain features located in{' '}
            <code className="text-indigo-300 font-mono text-xs">src/features/</code> with direct,
            modular REST communication to NestJS.
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Grid: Auth Status & Post Creator */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Auth Section */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Authentication</CardTitle>
              <Badge variant="secondary">Better Auth</Badge>
            </div>
            <CardDescription className="text-xs">
              Direct <code>authClient</code> instance
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sessionLoading ? (
              <p className="text-xs text-muted-foreground">Checking session...</p>
            ) : session?.user ? (
              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-lg bg-muted/50 border border-border text-xs flex flex-col gap-1">
                  <span className="font-semibold text-foreground">{session.user.name}</span>
                  <span className="text-muted-foreground truncate">{session.user.email}</span>
                  <div className="mt-1">
                    <Badge variant="outline" className="text-[10px]">
                      Role: {session.user.role ?? 'user'}
                    </Badge>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => authClient.signOut()}
                  className="w-full"
                >
                  <LogOutIcon className="size-3.5 mr-2" />
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 text-xs text-muted-foreground">
                <p>Sign in to test protected endpoints and session validation.</p>
                <Button
                  size="sm"
                  onClick={() =>
                    authClient.signIn.email({
                      email: 'admin@example.com',
                      password: 'password123',
                    })
                  }
                  className="w-full"
                >
                  <LogInIcon className="size-3.5 mr-2" />
                  Sign In as Admin Demo
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Create Post Form from Feature */}
        <CreatePostForm />
      </div>

      {/* Posts Feed from Feature */}
      <PostsFeed />
    </div>
  )
}
`
    await fs.writeFile(pageTsxPath, featurePageContent, 'utf8')
  }
}
