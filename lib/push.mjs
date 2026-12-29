// Notifications for who runs the site, when somebody sends an app: Web Push (RFC 8291, 8292), to the browsers they turned it on in.
// The browsers are kept in the same Redis as the counts; on a PC, in memory.
import { createCipheriv, createECDH, createHash, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto'
import { counting, redis } from './active.mjs'
import { open } from './db.mjs'
const b64 = b => Buffer.from(b).toString('base64url'), un = s => Buffer.from(String(s), 'base64url')
const curve = d => { const c = createECDH('prime256v1'); d ? c.setPrivateKey(d) : c.generateKeys(); return c }
// The site's own pair for this, made from its secret: nothing more to keep. A browser only takes messages signed with it.
const own = () => curve(createHash('sha256').update('push ' + process.env.SYNC_KEY).digest())
export const publicKey = () => process.env.SYNC_KEY ? b64(own().getPublicKey()) : ''
// Only the browsers' own services: this is an address the site sends to.
const SERVICE = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//
export const good = f => typeof f?.endpoint === 'string' && f.endpoint.length < 1000 && (SERVICE.test(f.endpoint) || (!!process.env.VI_LOCAL && f.endpoint.startsWith('http://127.0.0.1:'))) && un(f.keys?.p256dh).length === 65 && un(f.keys?.p256dh)[0] === 4 && un(f.keys?.auth).length === 16

const hmac = (k, ...b) => createHmac('sha256', k).update(Buffer.concat(b.map(x => Buffer.from(x)))).digest(), one = Buffer.from([1])
export function seal(text, keys, salt = randomBytes(16), mine = curve()) {
  const theirs = un(keys.p256dh), pub = mine.getPublicKey()
  const ikm = hmac(hmac(un(keys.auth), mine.computeSecret(theirs)), 'WebPush: info\0', theirs, pub, one), prk = hmac(salt, ikm)
  const c = createCipheriv('aes-128-gcm', hmac(prk, 'Content-Encoding: aes128gcm\0', one).subarray(0, 16), hmac(prk, 'Content-Encoding: nonce\0', one).subarray(0, 12))
  const head = Buffer.alloc(5); head.writeUInt32BE(4096); head[4] = pub.length
  return Buffer.concat([salt, head, pub, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()])
}
export function pass(endpoint, now = Date.now()) {
  const c = own(), p = c.getPublicKey(), key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: b64(c.getPrivateKey()), x: b64(p.subarray(1, 33)), y: b64(p.subarray(33)) } })
  const t = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'https://vi-apps.vercel.app' }))
  return `vapid t=${t}.${b64(sign('sha256', Buffer.from(t), { key, dsaEncoding: 'ieee-p1363' }))}, k=${b64(p)}`
}

const memory = new Map(), MOST = 10
const name = id => `push:${id}`, short = endpoint => createHash('sha256').update(endpoint).digest('hex').slice(0, 32)
async function all(id) {
  if (!counting()) return [...memory.get(id) ?? []].map(([k, v]) => ({ k, ...JSON.parse(v) }))
  const [l] = await redis([['HGETALL', name(id)]]), out = []
  for (let i = 0; i < l.length; i += 2) out.push({ k: l[i], ...JSON.parse(l[i + 1]) })
  return out
}
export async function off(id, k) { if (counting()) await redis([['HDEL', name(id), k]]); else memory.get(id)?.delete(k) }
export const forget = (id, endpoint) => off(id, short(String(endpoint)))
export async function add(id, f) {
  const k = short(f.endpoint), v = JSON.stringify({ endpoint: f.endpoint, keys: { p256dh: f.keys.p256dh, auth: f.keys.auth } }), l = await all(id)
  if (l.length >= MOST && !l.some(x => x.k === k)) return false
  if (counting()) await redis([['HSET', name(id), k, v]]); else memory.set(id, (memory.get(id) ?? new Map()).set(k, v))
  return true
}
// Safari from iOS 18.4 on shows this form by itself (Declarative Web Push). The others hand it to sw.js.
// The tag is never the same twice: a second one with it would take the place of the first without a sound.
const words = ({ title, body, to }) => ({ web_push: 8030, notification: { title, body, navigate: 'https://vi-apps.vercel.app' + to, tag: b64(randomBytes(9)), silent: false } })
// What happened: 'sent', 'gone' (that browser does not want them any more) or 'failed'.
async function to(id, s, message, more = 1) {
  try {
    const r = await fetch(s.endpoint, { method: 'POST', redirect: 'error', headers: { authorization: pass(s.endpoint), ttl: '86400', urgency: 'high', 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' }, body: seal(JSON.stringify(words(message)), s.keys), signal: AbortSignal.timeout(5000) })
    if (r.status === 404 || r.status === 410) { console.log('push', new URL(s.endpoint).host, r.status); await off(id, s.k); return 'gone' }
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`)
    console.log('push', new URL(s.endpoint).host, r.status)
    return 'sent'
  } catch (e) { console.error('push', new URL(s.endpoint).host, e.message); return more ? to(id, s, message, more - 1) : 'failed' }
}
export async function test(id, endpoint) {
  const s = (await all(id)).find(x => x.k === short(String(endpoint)))
  return s ? to(id, s, { title: 'Notifications are on', body: 'You get one here when somebody sends an app.', to: '/dashboard/review' }) : 'gone'
}
// To every browser one person turned them on in. Never in the way of what somebody else was doing.
export async function tell(id, message) { try { await Promise.all((await all(id)).map(s => to(id, s, message))) } catch (e) { console.error('push', e.message) } }
// Never in the way of what the person was doing.
export async function tellBosses(message, but) {
  try {
    const l = await (await open()).q('select id from users where admin and not banned and id <> $1', [but])
    await Promise.all(l.map(async u => Promise.all((await all(u.id)).map(s => to(u.id, s, message)))))
  } catch (e) { console.error('push', e.message) }
}
