import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const nextDevtools = {
  command: 'npx',
  args: ['-y', 'next-devtools-mcp@latest'],
}

export async function documentationServers(auth: string, zod = true) {
  const sources = JSON.parse(
    await readFile(path.resolve(__dirname, '../agent/sources.json'), 'utf8'),
  )
  const servers: Record<string, { url: string }> = {}
  if (zod) servers.zod_docs = { url: sources.build['Zod documentation MCP'] }
  if (auth === 'better-auth')
    servers.better_auth_docs = {
      url: sources['better-auth']['Documentation MCP'],
    }
  return servers
}

export const mcpFiles = {
  codex: '.codex/config.toml',
  claude: '.mcp.json',
  cursor: '.cursor/mcp.json',
} as const
export type Client = keyof typeof mcpFiles | 'other'
type Server = { url: string } | typeof nextDevtools
export type Servers = Record<string, Server>

export async function projectServers(
  auth: string,
  fullstack: boolean,
  zod = true,
) {
  const servers: Servers = await documentationServers(auth, zod)
  if (fullstack) servers.next_devtools = nextDevtools
  return servers
}

export async function writeProjectMcp(
  dir: string,
  client: Client,
  servers: Servers,
) {
  if (client === 'other' || !Object.keys(servers).length) return
  const entries = Object.entries(servers)
  let content: string
  if (client === 'codex') {
    content = entries
      .map(([id, server]) =>
        [
          `[mcp_servers.${id}]`,
          ...Object.entries(server).map(
            ([key, value]) => `${key} = ${JSON.stringify(value)}`,
          ),
        ].join('\n'),
      )
      .join('\n\n')
  } else {
    const mcpServers = Object.fromEntries(
      entries.map(([id, server]) => [
        id,
        client === 'claude' && 'url' in server
          ? { type: 'http', ...server }
          : server,
      ]),
    )
    content = JSON.stringify({ mcpServers }, null, 2)
  }
  const file = path.join(dir, mcpFiles[client])
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, content + '\n', { flag: 'wx' })
}
