export function nestUrl(path: string) {
  return new URL(path, process.env.API_ORIGIN ?? 'http://localhost:3001')
}

export async function forward(request: Request, path: string) {
  const target = nestUrl(path)
  target.search = new URL(request.url).search
  const headers = new Headers()
  for (const key of ['content-type', 'cookie', 'origin']) {
    const value = request.headers.get(key)
    if (value) headers.set(key, value)
  }
  const res = await fetch(target, {
    method: request.method,
    headers,
    redirect: 'manual',
    body: request.method === 'POST' ? await request.arrayBuffer() : undefined,
  })
  const result = new Headers({ 'cache-control': 'private, no-store' })
  const type = res.headers.get('content-type')
  if (type) result.set('content-type', type)
  for (const cookie of res.headers.getSetCookie())
    result.append('set-cookie', cookie)
  return new Response(res.body, { status: res.status, headers: result })
}
