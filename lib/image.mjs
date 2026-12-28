// Pictures are PNG, in the sizes the phone needs. The browser makes them so; here it is only looked at.
import { createHash } from 'node:crypto'
import { open } from './db.mjs'
// A screenshot is upright, or wide as the game is: then its name ends in w, so whoever shows it knows before it is there.
export const SIZES = { icon: [256, 256], shot: [384, 768], wide: [768, 432], cover: [880, 496] }
export const is = (b, ...kinds) => { const s = b && size(b); return !!s && kinds.some(k => SIZES[k][0] === s[0] && SIZES[k][1] === s[1]) }
export const MOST = 2500 << 10
export function size(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  return b.length > 45 && v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && v.getUint32(12) === 0x49484452 ? [v.getUint32(16), v.getUint32(20)] : null
}
// All of a PNG and nothing after it.
export function whole(b) {
  if (!size(b)) return false
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let at = 8
  while (at + 12 <= b.length) { const n = v.getUint32(at), end = v.getUint32(at + 4) === 0x49454e44; at += 12 + n; if (end) return at === b.length }
  return false
}
export const named = b => createHash('sha256').update(b).digest('hex').slice(0, 40) + (is(b, 'wide') ? 'w' : '')
export const goodName = n => typeof n === 'string' && /^apps\/i\/[0-9a-f]{40}w?\.png$/.test(n)
export async function keep(b, user = null) {
  const name = named(b)
  await (await open()).q("insert into images (name, data, by_user) values ($1, decode($2, 'hex'), $3) on conflict (name) do nothing", [name, Buffer.from(b).toString('hex'), user])
  return `apps/i/${name}.png`
}
export async function read(name) {
  const [r] = await (await open()).q("select encode(data, 'base64') as b from images where name = $1", [name])
  return r ? Buffer.from(r.b, 'base64') : null
}
// Pictures no app shows any more, a day after they came.
export async function sweep() {
  await (await open()).q(`delete from images i where created < now() - interval '1 day' and not exists (select 1 from apps a where position(i.name in a.icon || a.cover || a.shots::text || a.parts::text) > 0)
    and not exists (select 1 from versions v where v.status in ('pending', 'approved') and position(i.name in v.found::text) > 0)
    and not exists (select 1 from news n where position(i.name in n.cover || n.shots::text) > 0)`)
}
