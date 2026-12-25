// Where a zip waits until it is approved: Vercel Blob on the site, memory on a PC. After that it is in a GitHub release.
import { randomBytes } from 'node:crypto'
const memory = new Map(), blob = () => process.env.BLOB_READ_WRITE_TOKEN && !process.env.VI_LOCAL
// only in this site's own store: whoever has another could change a zip after it was looked at
export const store = () => String(process.env.BLOB_READ_WRITE_TOKEN).split('_')[3]?.toLowerCase() ?? ''
export const ours = (u, id = store()) => /^[a-z0-9]+$/.test(id) && u.startsWith(`https://${id}.public.blob.vercel-storage.com/waiting/`) && /\/waiting\/[\w-]+\.zip$/.test(u)
export const waiting = u => typeof u === 'string' && (blob() ? ours(u) : u.startsWith('local:') && memory.has(u))
export async function ticket(most) {
  const path = `waiting/${randomBytes(18).toString('base64url')}.zip`
  if (!blob()) return { path, put: '/local-upload?path=' + path }
  const { generateClientTokenFromReadWriteToken } = await import('@vercel/blob/client')
  return { path, token: await generateClientTokenFromReadWriteToken({ token: process.env.BLOB_READ_WRITE_TOKEN, pathname: path, maximumSizeInBytes: most, allowedContentTypes: ['application/zip'], addRandomSuffix: false, allowOverwrite: false, validUntil: Date.now() + 30 * 60000 }) }
}
export const local = (path, b) => { if (blob()) throw new Error('not here'); memory.set('local:' + path, b); return 'local:' + path }
export async function get(url, most) {
  if (memory.has(url)) return memory.get(url)
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`the upload cannot be read (${r.status})`)
  const parts = []; let n = 0
  for await (const c of r.body) { n += c.length; if (n > most) throw new Error('the zip is too large'); parts.push(c) }
  return new Uint8Array(Buffer.concat(parts))
}
export async function gone(url) {
  if (!waiting(url)) return
  if (!blob()) return void memory.delete(url)
  const { del } = await import('@vercel/blob')
  await del(url).catch(() => {})
}
export async function old() { // uploads nobody sent, after a day
  if (!blob()) return []
  const { list } = await import('@vercel/blob')
  return (await list({ prefix: 'waiting/', limit: 200 })).blobs.filter(b => Date.now() - new Date(b.uploadedAt) > 864e5).map(b => b.url)
}
