// The site on this PC, with the same addresses and headers as Vercel. node tools/dev.mjs [port]
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, normalize, sep } from 'node:path'
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.zip': 'application/zip' }
const head = Object.fromEntries(JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers.map(h => [h.key, h.value]))
const port = Number(process.argv[2] ?? 4173)
createServer((q, s) => {
  let f = normalize('dist' + decodeURIComponent(new URL(q.url, 'http://x').pathname)), code = 200
  if (f.endsWith(sep)) f += 'index.html'
  if (!existsSync(f) || statSync(f).isDirectory()) f += '.html'
  if (!f.startsWith('dist' + sep) || !existsSync(f)) [f, code] = ['dist/404.html', 404]
  s.writeHead(code, { ...head, 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); s.end(readFileSync(f))
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`))
