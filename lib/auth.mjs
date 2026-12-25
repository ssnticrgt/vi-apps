// Accounts: a name and a password, nothing else. A recovery code, shown once, stands in for an email address.
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { open } from './db.mjs'
const COST = { N: 1 << 15, r: 8, p: 1, maxmem: 64 << 20 }
const derive = (s, salt) => new Promise((ok, no) => scrypt(s.normalize('NFKC'), salt, 32, COST, (e, k) => e ? no(e) : ok(k)))
export const sha = s => createHash('sha256').update(s).digest('hex')
export async function hash(s) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(s, salt)).toString('hex')}` }
export async function same(s, kept) {
  const [salt, key] = (kept?.includes(':') ? kept : `${'0'.repeat(32)}:${'0'.repeat(64)}`).split(':') // as long for a name that is not there
  return timingSafeEqual(await derive(s, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex'))
}
export function code() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return [...randomBytes(20)].map((b, i) => (i && i % 5 === 0 ? '-' : '') + a[b % a.length]).join('') }
export const plain = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '')
const TAKEN = /^(admin|administrator|mod|moderator|support|staff|official|system|root|vi_?apps|app_?store(_?vi)?|rockstar(_?games)?|take_?two|apple|github|vercel|deleted|unofficial|vc_?network|valenza(_?dev)?|revolut|null|undefined)$/
export function badName(n) {
  if (!/^[a-z0-9_]{3,20}$/i.test(n)) return 'A name has 3 to 20 letters, digits or _.'
  if (TAKEN.test(n.toLowerCase())) return 'That name is not available.'
}
export function badPass(p, name = '') {
  if (p.length < 8) return 'The password needs at least 8 characters.'
  if (p.length > 200) return 'The password is too long.'
  if (p.toLowerCase() === name.toLowerCase() || /^(.)\1+$/.test(p) || /^(12345678\d*|password\d*|qwertyui.*|contrase.*)$/i.test(p)) return 'That password is too easy to guess.'
}
export async function create(name, pass, more = {}) {
  const c = code(), d = await open()
  const [u] = await d.q('insert into users (name, shown, pass, recovery, admin, trusted) values ($1, $2, $3, $4, $5, $6) on conflict (name) do nothing returning *', [name.toLowerCase(), name, pass === null ? '!' : await hash(pass), await hash(plain(c)), !!more.admin, !!more.trusted])
  return u ? { user: u, code: c } : null
}
export async function login(user) {
  const t = randomBytes(32).toString('base64url')
  await (await open()).q("insert into sessions (token, user_id, expires) values ($1, $2, now() + interval '60 days')", [sha(t), user.id])
  return t
}
export async function who(token) {
  if (!token || token.length > 100) return null
  const [u] = await (await open()).q('select u.* from sessions s join users u on u.id = s.user_id where s.token = $1 and s.expires > now() and not u.banned', [sha(token)])
  return u ?? null
}
