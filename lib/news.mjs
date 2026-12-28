// What whoever runs the site has to tell everyone: App Store VI shows it as a notification of the game's phone and on
// its first page. It travels with the catalogue, so games ask for nothing more. Read from version 1.2 of the store on.
import { open } from './db.mjs'
import { tidy } from './apps.mjs'
export const DAYS = [1, 3, 7, 14], SINCE = '1.2'
const MOST = { title: 60, body: 200 }, BYTES = 255 // the game takes no more
export const now = async () => (await open()).q(`select n.id, n.title, n.body, a.id as app, n.created, n.until from news n left join apps a on a.id = n.app and a.status = 'live' where n.until > now() order by n.id desc limit 5`)
export const all = async () => (await open()).q('select n.*, n.until > now() as on, a.name as app_name from news n left join apps a on a.id = n.app order by n.id desc limit 30')
// As the store reads it. until: seconds since 1970, as what Vercel kept may be older than that.
export async function forGame() {
  try { return (await now()).map(n => ({ id: n.id, title: n.title, body: n.body, ...(n.app && { app: n.app }), date: new Date(n.created).toISOString().slice(0, 10), until: Math.floor(new Date(n.until) / 1000) })) } catch (e) { console.error('news', e.message); return [] } // the catalogue goes out without them
}
// What is wrong with it, or nothing once it is sent.
export async function send(f) {
  const d = await open(), v = {}, days = Number(f.days)
  for (const [k, n] of Object.entries(MOST)) {
    v[k] = tidy(f[k], n + 1).replace(/\s*\n\s*/g, ' '); const name = k === 'title' ? 'The title' : 'The text'
    if (!v[k]) return `${name} is empty.`
    if (v[k].length > n) return `${name} is longer than ${n} letters.`
    const odd = v[k].match(/[^\x20-\x7e\u00a1-\u017f\u2010-\u2026\u20ac]/u); if (odd) return `The game cannot write “${odd[0]}”. Take it out.`
    if (Buffer.byteLength(v[k]) > BYTES) return `${name} is too long for the game. Make it a little shorter.`
  }
  if (!DAYS.includes(days)) return 'Choose for how long.'
  const app = String(f.app ?? ''); if (app && !(await d.q("select id from apps where id = $1 and status = 'live'", [app])).length) return 'That app is not in the store.'
  if ((await now()).length >= 5) return 'Five are out already. Stop one first.'
  await d.q('insert into news (title, body, app, until) values ($1, $2, $3, now() + make_interval(days => $4))', [v.title, v.body, app || null, days])
}
export const stop = async id => (await (await open()).q('update news set until = now() where id = $1 and until > now() returning id', [id])).length > 0
