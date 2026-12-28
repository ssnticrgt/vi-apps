// What whoever runs the site has to tell everyone: App Store VI shows it as a notification of the game's phone, in a place
// of its own on its first page, and on a page with pictures and links. It travels with the catalogue, so games ask for
// nothing more. Read from version 1.2 of the store on.
import { open } from './db.mjs'
import { tidy } from './apps.mjs'
import * as image from './image.mjs'
import { typed } from './links.mjs'
export const DAYS = [1, 3, 7, 14], SINCE = '1.2', LINKS = 4
const MOST = { title: 60, body: 200 }, BYTES = 255, INFO = 3000, SHOTS = 8 // the game takes no more in a notification
export const now = async () => (await open()).q(`select n.*, a.id as app from news n left join apps a on a.id = n.app and a.status = 'live' where n.until > now() order by n.id desc limit 5`)
export const all = async () => (await open()).q('select n.*, n.until > now() as on, a.name as app_name from news n left join apps a on a.id = n.app order by n.id desc limit 30')
export const one = async id => (await (await open()).q('select n.*, n.until > now() as on from news n where id = $1', [id]))[0]
// As the store reads it. until: seconds since 1970, as what Vercel kept may be older than that.
export async function forGame() {
  try {
    return (await now()).map(n => ({ id: n.id, title: n.title, body: n.body, ...(n.app && { app: n.app }), ...(n.info && { info: n.info }), ...(n.cover && { cover: n.cover }), ...(n.shots.length && { shots: n.shots }), ...(n.links.length && { links: n.links }),
      date: new Date(n.created).toISOString().slice(0, 10), until: Math.floor(new Date(n.until) / 1000) }))
  } catch (e) { console.error('news', e.message); return [] } // the catalogue goes out without them
}
// What was written, looked at: { error } or { v }. was: the one it changes.
async function read(f, was = { cover: '', shots: [] }) {
  const v = {}, bad = error => ({ error })
  for (const [k, n] of Object.entries(MOST)) {
    v[k] = tidy(f[k], n + 1).replace(/\s*\n\s*/g, ' '); const name = k === 'title' ? 'The title' : 'The short text'
    if (!v[k]) return bad(`${name} is empty.`)
    if (v[k].length > n) return bad(`${name} is longer than ${n} letters.`)
    const odd = v[k].match(/[^\x20-\x7e\u00a1-\u017f\u2010-\u2026\u20ac]/u); if (odd) return bad(`The game cannot write “${odd[0]}”. Take it out.`)
    if (Buffer.byteLength(v[k]) > BYTES) return bad(`${name} is too long for the game. Make it a little shorter.`)
  }
  v.info = tidy(f.info, INFO + 1); if (v.info.length > INFO) return bad(`The page is longer than ${INFO} letters.`)
  v.links = []
  for (let i = 0; i < LINKS; i++) {
    let url = String(f['url' + i] ?? '').trim(), label = tidy(f['label' + i], 301).replace(/\n/g, ' ')
    if (typed(label) && !typed(url)) [url, label] = [label, url] // in the wrong box
    if (!url && !label) continue
    if (!url) return bad(`Link ${i + 1} has a name but no address.`)
    const u = typed(url); if (!u) return bad(`Link ${i + 1}: “${url.slice(0, 60)}” is not an address. It looks like https://discord.gg/abc`)
    if (label.length > 40) return bad(`Link ${i + 1}: its name is longer than 40 letters.`)
    v.links.push({ label: label || u.host.replace(/^www\./, ''), url: u.href })
  }
  try { v.shots = JSON.parse(f.shots || '[]') } catch { v.shots = null }
  v.cover = String(f.cover ?? '')
  if (!Array.isArray(v.shots) || v.shots.length > SHOTS || !v.shots.every(image.goodName) || (v.cover && !image.goodName(v.cover))) return bad('One of the pictures is not right. Add it again.')
  for (const [n, ...kinds] of [...(v.cover && v.cover !== was.cover ? [[v.cover, 'cover']] : []), ...v.shots.filter(s => !was.shots.includes(s)).map(s => [s, 'shot', 'wide'])]) if (!image.is(await image.read(n.slice(7, -4)), ...kinds)) return bad('One of the pictures is not there any more. Add it again.')
  v.app = String(f.app ?? '') || null; if (v.app && !(await (await open()).q("select id from apps where id = $1 and status = 'live'", [v.app])).length) return bad('That app is not in the store.')
  return { v }
}
const row = v => [v.title, v.body, v.app, v.info, v.cover, JSON.stringify(v.shots), JSON.stringify(v.links)]
// What is wrong with it, or nothing once it is sent.
export async function send(f) {
  const { error, v } = await read(f), days = Number(f.days)
  if (error) return error
  if (!DAYS.includes(days)) return 'Choose for how long.'
  if ((await now()).length >= 5) return 'Five are out already. Stop one first.'
  await (await open()).q('insert into news (title, body, app, info, cover, shots, links, until) values ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(days => $8))', [...row(v), days])
}
// Its page is another at once. Whoever had the notification gets no second one.
export async function change(id, f) {
  const was = await one(id); if (!was?.on) return 'It is over already.'
  const { error, v } = await read(f, was); if (error) return error
  await (await open()).q('update news set title = $1, body = $2, app = $3, info = $4, cover = $5, shots = $6, links = $7 where id = $8', [...row(v), id])
}
export const stop = async id => (await (await open()).q('update news set until = now() where id = $1 and until > now() returning id', [id])).length > 0
