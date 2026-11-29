import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const nextDevtools = {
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

/** Called inside a new scaffold, before it is handed to an agent. */
export async function writeProjectMcp(
  dir: string,
  auth: string,
  zod = true,
  fullstack = false,
) {
  const servers = await documentationServers(auth, zod)
  if (!Object.keys(servers).length) return
  const claude = Object.fromEntries(
    Object.entries(servers).map(([id, server]) => [
      id,
      { type: 'http', ...server },
    ]),
  )
  const local = fullstack ? { next_devtools: nextDevtools } : {}
  let toml = Object.entries(servers)
    .map(
      ([id, { url }]) => `[mcp_servers.${id}]\nurl = ${JSON.stringify(url)}\n`,
    )
    .join('\n')
  if (fullstack)
    toml +=
      '\n[mcp_servers.next_devtools]\ncommand = "npx"\nargs = ' +
      JSON.stringify(nextDevtools.args) +
      '\n'
  await mkdir(path.join(dir, '.codex'), { recursive: true })
  await mkdir(path.join(dir, '.cursor'), { recursive: true })
  for (const [file, content] of [
    ['.codex/config.toml', toml],
    [
      '.mcp.json',
      JSON.stringify({ mcpServers: { ...claude, ...local } }, null, 2) + '\n',
    ],
    [
      '.cursor/mcp.json',
      JSON.stringify({ mcpServers: { ...servers, ...local } }, null, 2) + '\n',
    ],
  ])
    await writeFile(path.join(dir, file), content, { flag: 'wx' })
}
