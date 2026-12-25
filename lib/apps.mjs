// Apps, their versions, stars and comments.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { open } from './db.mjs'
import { check, newer, MOST } from '../tools/check.mjs'
import { readZip } from '../tools/zip.mjs'
import * as image from './image.mjs'
import * as files from './files.mjs'
import { face } from './faces.mjs'
export const KINDS = ['Business', 'Casino', 'Finance', 'Games', 'Lifestyle', 'Music', 'News', 'Photo', 'Shopping', 'Simulation', 'Social', 'Travel', 'Utilities', 'Weather']
export const REPO = 'ssnticrgt/vi-apps'
export const most = u => u.trusted ? 300 << 20 : MOST
const COUNTS = `(select coalesce(sum(downloads), 0)::int from versions v where v.app = a.id) as downloads, (select round(avg(n), 1)::float from stars s where s.app = a.id) as rating,
  (select count(*)::int from stars s where s.app = a.id) as ratings, (select count(*)::int from comments c where c.app = a.id) as comments, u.shown as owner_shown, u.name as owner_name`
const FROM = `from apps a left join users u on u.id = a.owner`
export async function all() { return (await open()).q(`select a.*, ${COUNTS}, (select row_to_json(v) from (select version, url, size, sha256, risk, notes from versions where app = a.id and version = a.version and status = 'live') v) as live ${FROM} where a.status = 'live' order by a.created desc, a.name`) }
export async function one(id) { return (await (await open()).q(`select a.*, ${COUNTS} ${FROM} where a.id = $1`, [id]))[0] ?? null }
export async function of(user) { return (await open()).q(`select a.*, ${COUNTS} ${FROM} where a.owner = $1 order by a.name`, [user]) }
export async function versions(id, every = false) { return (await open()).q(`select * from versions where app = $1 ${every ? '' : "and status = 'live'"} order by id desc`, [id]) }
export async function comments(id) { return (await open()).q(`select c.id, c.parent, c.body, c.version, c.created, u.shown, u.name, u.avatar, (u.id = a.owner) is true as maker, s.n as stars from comments c join users u on u.id = c.user_id join apps a on a.id = c.app
  left join stars s on s.app = c.app and s.user_id = c.user_id where c.app = $1 order by c.id desc limit 300`, [id]) }
// Downloads on each of the last `long` days, of these apps together. since: the first day that was counted.
export async function daily(ids, long = 30) {
  const l = ids.length ? await (await open()).q("select app, to_char(day, 'YYYY-MM-DD') as day, n from days where app = any($1::text[]) order by day", [ids]) : [], days = []
  const at = new Map(l.map(r => [r.app + r.day, r.n])), last = {}
  for (let i = long; i >= 0; i--) {
    const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); let n = 0
    for (const id of ids) {
      last[id] ??= l.filter(r => r.app === id && r.day < day).at(-1)?.n
      const now = at.get(id + day); if (now === undefined) continue
      if (last[id] !== undefined) n += Math.max(0, now - last[id])
      last[id] = now
    }
    days.push({ day, n })
  }
  return { days: days.slice(1), since: l[0]?.day ?? null }
}
// What was said about a maker's apps, the newest first.
export async function said(user, most = 50, app = null) { return (await open()).q(`select c.id, c.app, c.parent, c.body, c.version, c.created, u.shown, u.name, u.avatar, s.n as stars, a.name as app_name, a.icon, exists (select 1 from comments r where r.parent = c.id and r.user_id = a.owner) as answered
  from comments c join apps a on a.id = c.app join users u on u.id = c.user_id left join stars s on s.app = c.app and s.user_id = c.user_id where ($3::text is null and a.owner = $1 or a.id = $3) and c.user_id is distinct from $1 order by c.id desc limit $2`, [user, most, app]) }
export const may = (user, app) => !!user && !!app && (user.admin || (app.owner !== null && app.owner === user.id))

// A zip that was uploaded. Everything about it is looked at again here; nothing in it is run.
export async function submit(user, url, notes) {
  const say = errors => ({ ok: false, errors, warnings: [] })
  if (!files.waiting(url)) return say(['The upload is not there. Try again.'])
  let bytes
  try { bytes = await files.get(url, most(user)) } catch (e) { await files.gone(url); return say([`The zip could not be read: ${e.message}.`]) }
  const r = await check(bytes, { trusted: user.trusted }), d = await open()
  const was = r.id ? await one(r.id) : null
  if (r.app && was) {
    if (!may(user, was)) r.errors.push(`There is already an app named ${r.id}, by someone else. Give your folder another name.`)
    for (const v of await versions(r.id, true)) {
      if (['pending', 'approved'].includes(v.status)) { r.errors.push(`Version ${v.version} is still waiting to be looked at. Take it back first if you want to send another.`); break }
      if (v.status === 'live' && r.app.version && !newer(r.app.version, v.version)) { r.errors.push(`Version ${v.version} is in the store already. Give this one a higher version.`); break }
    }
  }
  if (!r.errors.length && !was && !user.admin && (await d.q("select count(*)::int as n from apps where owner = $1 and status = 'draft'", [user.id]))[0].n >= 5) r.errors.push('Five of your new apps are still waiting. Let those be looked at first.')
  r.ok = !r.errors.length
  if (!r.ok) { await files.gone(url); return r }
  const zip = await readZip(bytes), pic = async p => image.keep(await zip.get(`${r.id}/${p}`).read(), user.id)
  const mod = r.app.mod ?? null
  if (mod && r.files.some(f => /^files\/plugins\/.+\.asi$/i.test(f.name))) mod.restart = true
  const parts = []
  for (const { id, screenshots, ...p } of r.parts) parts.push({ id, ...p, icon: await pic(`apps/${id}/icon.png`), screenshots: await Promise.all((screenshots ?? []).map(s => pic(`apps/${id}/${s}`))) })
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  notes = tidy(notes, 800) || r.app.whats_new || ''
  const steps = []
  if (!was) {
    const icon = await pic('icon.png'), shots = await Promise.all((r.app.screenshots ?? []).map(pic))
    steps.push(['insert into apps (id, owner, name, subtitle, developer, category, kind, description, link, icon, shots, mod, parts) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
      [r.id, user.id, r.app.name, r.app.subtitle, user.shown, KINDS.includes(r.app.category) ? r.app.category : 'Utilities', r.app.kind ?? 'app', r.app.description, r.app.link ?? '', icon, JSON.stringify(shots), mod && JSON.stringify(mod), JSON.stringify(parts)]])
  }
  steps.push(["delete from versions where app = $1 and version = $2 and status <> 'live'", [r.id, r.app.version]])
  steps.push(['insert into versions (app, version, notes, status, url, size, sha256, risk, found) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [r.id, r.app.version, notes, user.admin ? 'approved' : 'pending', url, bytes.length, sha256, r.risk, JSON.stringify({ mod, parts, hosts: r.hosts, files: r.files.sort((a, b) => b.size - a.size).slice(0, 60), count: r.files.length, warnings: r.warnings })]])
  await d.many(steps)
  return r
}
export const tidy = (s, most) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, most)
export const youtube = s => String(s).trim().match(/^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&#/].*)?$/)?.[1] ?? null
// What a maker writes on the page of an app. Gives what is wrong with it.
export async function edit(app, f) {
  const e = [], line = (k, n) => { const v = tidy(f[k], n + 1).replace(/\n/g, ' '); if (!v) e.push(`${k[0].toUpperCase() + k.slice(1)} is empty.`); else if (v.length > n) e.push(`${k[0].toUpperCase() + k.slice(1)} is longer than ${n} letters.`); return v }
  const name = line('name', 40), subtitle = line('subtitle', 60), description = tidy(f.description, 1500), link = String(f.link ?? '').trim()
  if (description.length < 20) e.push('The description is too short.')
  if (link && !/^https:\/\/[a-z0-9.-]+(\/[\w\-.~/?#=&%+]*)?$/i.test(link)) e.push('The link must be a plain https:// address.')
  const typed = String(f.videos ?? '').split(/\s+/).filter(Boolean), videos = typed.map(youtube)
  if (videos.includes(null) || videos.length > 4) e.push('Videos: up to 4 YouTube links, one on each line.')
  if (!KINDS.includes(f.category) && f.category !== app.category) e.push('Choose a kind from the list.')
  const list = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : [] } catch { return [] } }
  const shots = list(f.shots), icon = f.icon || app.icon, cover = f.cover ?? app.cover
  if (shots.length > 8 || !shots.every(image.goodName) || !image.goodName(icon) || (cover && !image.goodName(cover))) e.push('One of the pictures is not right. Add it again.')
  else {
    const had = { icon: [app.icon], cover: [app.cover], shot: app.shots }, of = [[icon, 'icon'], ...(cover ? [[cover, 'cover']] : []), ...shots.map(s => [s, 'shot'])].filter(([n, k]) => !had[k].includes(n))
    for (const [n, k] of of) { const b = await image.read(n.slice(7, -4)), s = b && image.size(b); if (!s || s[0] !== image.SIZES[k][0] || s[1] !== image.SIZES[k][1]) { e.push('One of the pictures is not there any more. Add it again.'); break } }
  }
  if (e.length) return e
  await (await open()).q('update apps set name = $2, subtitle = $3, description = $4, link = $5, videos = $6, category = $7, kind = $8, icon = $9, cover = $10, shots = $11, updated = now() where id = $1',
    [app.id, name, subtitle, description, link, JSON.stringify([...new Set(videos)]), f.category, f.kind === 'game' ? 'game' : 'app', icon, cover || '', JSON.stringify(shots)])
  return []
}
// What the store in the game shows on an app's page: it is the same for everyone.
export async function page(id) {
  const a = await one(id)
  if (a?.status !== 'live') return null
  const [v, c, by] = await Promise.all([versions(id), comments(id), stars(id)]), day = d => new Date(d).toISOString().slice(0, 10)
  return { id, stars: a.rating, votes: a.ratings, downloads: a.downloads, total: a.comments, by: [1, 2, 3, 4, 5].map(n => by[n] ?? 0), versions: v.slice(0, 20).map(v => ({ version: v.version, notes: v.notes, date: day(v.created), downloads: v.downloads })),
    comments: c.slice(0, 120).map(c => ({ id: c.id, parent: c.parent ?? undefined, by: c.shown, name: c.name, face: face(c.avatar, c.name), maker: c.maker || undefined, stars: c.stars ?? undefined, body: c.body, date: day(c.created), version: c.version })) }
}
export const stars = id => open().then(d => d.q('select n, count(*)::int as k from stars where app = $1 group by n', [id])).then(l => Object.fromEntries(l.map(r => [r.n, r.k])))
// ---- the robot on GitHub, which keeps the approved zips: tools/publish.mjs
export async function toKeep() { return (await open()).q("select v.id, v.app, v.version, v.notes, v.url, v.size, v.sha256, a.name from versions v join apps a on a.id = v.app where v.status = 'approved' order by v.id") }
export async function kept(id, url) {
  if (!new RegExp(`^https://github\\.com/${REPO}/releases/download/[\\w.-]+/[\\w.-]+\\.zip$`).test(url)) return false
  const d = await open(), [v] = await d.q("select * from versions where id = $1 and status = 'approved'", [id])
  if (!v) return false
  await d.many([["update versions set status = 'live', url = $2 where id = $1", [id, url]],
    ["update apps set status = case when status = 'hidden' then 'hidden' else 'live' end, version = $2, mod = $3, parts = $4, updated = now() where id = $1", [v.app, v.version, v.found.mod ? JSON.stringify(v.found.mod) : null, JSON.stringify(v.found.parts ?? [])]]])
  await d.q("insert into days (app, day, n) select $1, current_date - 1, 0 where not exists (select 1 from days where app = $1) and (select count(*) from versions where app = $1 and status = 'live') = 1", [v.app])
  await files.gone(v.url)
  return true
}
export async function counts(by) { // name of a release's zip: how often it was downloaded
  const l = Object.entries(by).filter(([, c]) => Number.isInteger(c) && c >= 0)
  const r = await (await open()).q("update versions v set downloads = x.n from unnest($1::text[], $2::int[]) as x(name, n) where v.status = 'live' and right(v.url, length(x.name) + 1) = '/' || x.name and v.downloads <> x.n returning v.id", [l.map(x => x[0]), l.map(x => x[1])])
  // how many it had by the end of each day, for the maker's chart
  await (await open()).q(`insert into days (app, day, n) select a.id, current_date, (select coalesce(sum(downloads), 0)::int from versions v where v.app = a.id) from apps a where a.status <> 'draft'
    on conflict (app, day) do update set n = excluded.n where days.n <> excluded.n`)
  return r.length
}
// ---- what the App Store in the game reads
let front
export function frontPage(dir = 'front') {
  if (front) return front
  const pictures = new Map()
  const json = JSON.parse(readFileSync(`${dir}/front.json`, 'utf8'), (k, v) => {
    if (k !== 'image') return v
    const b = readFileSync(`${dir}/${v}`), to = `front/${v.slice(0, -4)}-${createHash('sha256').update(b).digest('hex').slice(0, 10)}.png`
    pictures.set(to, b)
    return to
  })
  return front = { json, pictures }
}
export async function catalog() {
  const apps = (await all()).filter(a => a.live).map(a => ({ id: a.id, name: a.name, subtitle: a.subtitle, developer: a.developer, category: a.category, kind: a.kind, version: a.version, description: a.description,
    whats_new: a.live.notes, ...(a.link && { link: a.link }), ...(a.mod && { mod: a.mod }), added: new Date(a.updated).toISOString().slice(0, 10), risk: a.live.risk, zip: { url: a.live.url, size: a.live.size, sha256: a.live.sha256 },
    icon: a.icon, screenshots: a.shots, cover: a.cover, videos: a.videos, downloads: a.downloads, stars: a.rating, votes: a.ratings, comments: a.comments, ...(a.parts.length && { apps: a.parts }) }))
  return { format: 1, front: frontPage().json, apps }
}
