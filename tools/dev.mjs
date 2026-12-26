// The whole site on this PC, with a database in memory that has the first apps in it. node tools/dev.mjs [port]
// The account santicrgt has the password "password-of-dev" here, and only here.
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
process.env.VI_LOCAL = '1'; process.env.SYNC_KEY ??= 'dev'; delete process.env.DATABASE_URL
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.zip': 'application/zip' }
export async function serve(port = 0) {
  const { handle } = await import('../lib/site.mjs'), { seed } = await import('./seed.mjs'), { local } = await import('../lib/files.mjs')
  await seed('password-of-dev')
  const head = Object.fromEntries(JSON.parse(readFileSync('vercel.json', 'utf8')).headers.at(-1).headers.map(h => [h.key, h.value]))
  const server = createServer(async (q, s) => {
    for (const [k, v] of Object.entries(head)) s.setHeader(k, v)
    const at = new URL(q.url, 'http://x')
    if (at.pathname === '/local-upload') { const b = []; for await (const c of q) b.push(c); return s.end(JSON.stringify({ url: local(at.searchParams.get('path'), new Uint8Array(Buffer.concat(b))) })) }
    let f = normalize('dist' + decodeURIComponent(at.pathname))
    if (!existsSync(f) || statSync(f).isDirectory()) f += '.html'
    if (!f.startsWith('dist' + sep) || !existsSync(f)) return handle(q, s)
    s.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); s.end(readFileSync(f))
  })
  await new Promise(r => server.listen(port, '127.0.0.1', r))
  return { server, at: `http://127.0.0.1:${server.address().port}` }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(Number(process.argv[2] ?? 4173))).at)
