// How many games open the store, by version. Redis keeps a HyperLogLog for each hour: it can say how many different
// ones there were (within 1%), and neither an address nor its hash can be got back out of it.
// From 1.2 on the store also says, once a day, which apps of the site are on that PC: one HyperLogLog for each app and day.
const at = () => ({ url: process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL, key: process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN })
export const counting = () => !!(at().url && at().key)
export async function redis(commands) {
  const { url, key } = at(), r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify(commands), signal: AbortSignal.timeout(4000) })
  if (!r.ok) throw new Error(`redis: ${r.status}`)
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result })
}
const hour = (t = Date.now()) => Math.floor(t / 36e5), name = (h, v) => `on:${h}:${v}`
// "AppStoreVI/1.0.0" is version 1.0, as the site names it
export const version = agent => { const m = /^AppStoreVI\/(\d{1,3}\.\d{1,3})(?:\.(\d{1,3}))?$/.exec(agent ?? ''); return m && (m[2] && m[2] !== '0' ? `${m[1]}.${m[2]}` : m[1]) }
const today = (t = Date.now()) => Math.floor(t / 864e5), used = (d, id) => `app:${d}:${id}`
export const LONG = 30
// more.apps: the ones on that PC, "a,b"; more.again: this game was counted this hour already
export async function saw(agent, ip, more = {}) {
  const v = version(agent); if (!v || !ip || !counting()) return false
  const ids = [...new Set((more.apps ?? '').slice(0, 2500).split(','))].filter(i => /^[a-z0-9_]{2,40}$/.test(i)).slice(0, 60)
  if (more.again && !ids.length) return false
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`on ${process.env.SYNC_KEY} ${ip}`)), k = name(hour(), v), who = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), keys = ids.map(i => used(today(), i))
  const r = (await redis([...(more.again ? [] : [['PFADD', k, who], ['EXPIRE', k, 9 * 86400]]), ...keys.map(k => ['PFADD', k, who])])).slice(more.again ? 0 : 2)
  // the free Redis counts every command: only one that changed needs its end set
  const fresh = keys.filter((_, i) => r[i] === 1); if (fresh.length) await redis(fresh.map(k => ['EXPIRE', k, (LONG + 2) * 86400]))
  return true
}
// Players who had this app on the days that were: { today, yesterday, week, month, days: [{ day, n }] }. null: nothing counts yet.
export async function players(id) {
  if (!counting()) return null
  const d = today(), last = n => ['PFCOUNT', ...Array.from({ length: n }, (_, i) => used(d - i, id))], days = Array.from({ length: LONG }, (_, i) => d - LONG + 1 + i)
  const [week, month, ...n] = await redis([last(7), last(LONG), ...days.map(x => ['PFCOUNT', used(x, id)])])
  return { today: n.at(-1), yesterday: n.at(-2), week, month, days: days.map((x, i) => ({ day: new Date(x * 864e5).toISOString().slice(0, 10), n: n[i] })) }
}
const DAY = 24, WEEK = 7 * DAY
// all: { now, day, week } of every version together, each game once; by: the same for each of `versions`; days: the last 7. null: nothing counts yet.
export async function active(versions) {
  if (!counting() || !versions.length) return null
  const h = hour(), keys = (vs, long, end = h) => vs.flatMap(v => Array.from({ length: long }, (_, i) => name(end - i, v))), of = vs => [2, DAY, WEEK].map(n => ['PFCOUNT', ...keys(vs, n)])
  const r = await redis([...of(versions), ...versions.flatMap(v => of([v])), ...Array.from({ length: 7 }, (_, i) => ['PFCOUNT', ...keys(versions, DAY, h - (6 - i) * DAY)])])
  const three = i => ({ now: r[i], day: r[i + 1], week: r[i + 2] })
  return { all: three(0), by: versions.map((v, i) => ({ version: v, ...three(3 + i * 3) })), days: r.slice(-7) }
}
