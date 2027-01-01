// Apps, their versions, stars and comments.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { open } from './db.mjs'
import { check, newer, MOST, KINDS } from '../tools/check.mjs'
import { readZip } from '../tools/zip.mjs'
import * as image from './image.mjs'
import * as files from './files.mjs'
import * as dlink from './dlink.mjs'
import { face } from './faces.mjs'
import { typed, PLACES } from './links.mjs'
export { KINDS, MOST }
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
// f.from: { repo, tag, auto }, the release on GitHub it came in; auto: nobody sent it. f.over: the waiting version it takes the place of, f.keep: the page that waited with it.
// f.page: the page as its maker left it on the site before sending; without it, what the zip says. f.base: what the zip said itself.
export async function submit(user, f) {
  const url = f.url
  const say = errors => ({ ok: false, errors, warnings: [] })
  if (!files.waiting(url)) return say(['The upload is not there. Try again.'])
  let bytes
  try { bytes = await files.get(url, most(user)) } catch (e) { await files.gone(url); return say([`The zip could not be read: ${e.message}.`]) }
  const r = await check(bytes, { trusted: user.trusted }), d = await open()
  if (r.id === 'app_store_vi') r.errors.push('That name is the store’s own. Give your folder another name.')
  const was = r.id ? await one(r.id) : null
  if (r.app && was) {
    if (!may(user, was)) r.errors.push(`There is already an app named ${r.id}, by someone else. Give your folder another name.`)
    const all = await versions(r.id, true)
    for (const v of all) {
      if (v.id === f.over && v.status === 'pending') continue
      if (['pending', 'approved'].includes(v.status)) { r.errors.push(`Version ${v.version} is still waiting to be looked at. Take it back first if you want to send another.`); break }
      if (v.status === 'live' && r.app.version && !newer(r.app.version, v.version)) { r.errors.push(`Version ${v.version} is in the store already. Give this one a higher version.`); break }
    }
  }
  if (!r.errors.length && !was && !user.admin && (await d.q("select count(*)::int as n from apps where owner = $1 and status = 'draft'", [user.id]))[0].n >= 5) r.errors.push('Five of your new apps are still waiting. Let those be looked at first.')
  if (r.app) { // two apps that bring the same file: whoever looks at it should know
    const mine = r.files.map(x => x.name).filter(n => n.startsWith('files/')), l = await d.q("select a.id, a.name, v.found from apps a join versions v on v.app = a.id and v.version = a.version and v.status = 'live' where a.id <> $1", [r.id])
    for (const o of l) { const has = new Set((o.found.paths ?? (o.found.files ?? []).map(x => x.name)).map(n => n.toLowerCase())), both = mine.filter(n => has.has(n.toLowerCase())); if (both.length) r.warnings.push(`${o.name} has ${both.length === 1 ? 'this file' : `${both.length} of these files`} too: ${both.slice(0, 5).map(n => n.slice(6)).join(', ')}.`) }
  }
  if (r.natives.length > 200) r.warnings.push(`It has ${r.natives.length} programs and files like them; only the first 200 are listed. Look inside the zip.`)
  let sent = null, zip
  if (!r.errors.length && (f.page || !was)) {
    // the pictures the page uses that are in the zip
    zip = await readZip(bytes); const own = []
    for (const p of ['icon.png', ...(r.app.screenshots ?? [])]) own.push([p, await zip.get(`${r.id}/${p}`).read()])
    const j = r.app, said = f.page && typeof f.page === 'object' ? f.page : { ...j, icon: `apps/i/${image.named(own[0][1])}.png`, cover: '', videos: '', shots: JSON.stringify(own.slice(1).map(x => `apps/i/${image.named(x[1])}.png`)) }
    const text = JSON.stringify(said)
    for (const [, b] of own) if (text.includes(image.named(b))) await image.keep(b, user.id)
    const p = await readPage(said, was ?? { owner: user.id, owner_shown: user.shown }); r.errors.push(...p.errors); sent = p.page
  }
  r.ok = !r.errors.length
  if (!r.ok) { await files.gone(url); return r }
  zip ??= await readZip(bytes)
  const pic = async p => image.keep(await zip.get(`${r.id}/${p}`).read(), user.id)
  const mod = r.app.mod ?? null
  if (mod && r.files.some(f => /^files\/plugins\/.+\.asi$/i.test(f.name))) mod.restart = true
  const parts = []
  for (const { id, screenshots, ...p } of r.parts) parts.push({ id, ...p, icon: await pic(`apps/${id}/icon.png`), screenshots: await Promise.all((screenshots ?? []).map(s => pic(`apps/${id}/${s}`))) })
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const notes = tidy(f.notes, 800) || tidy(r.app.whats_new, 800), steps = []
  if (!was) steps.push(['insert into apps (id, owner, name, subtitle, developer, category, kind, description, link, videos, icon, cover, shots, mod, parts) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)',
    [r.id, user.id, sent.name, sent.subtitle, sent.developer, sent.category, sent.kind, sent.description, sent.link, JSON.stringify(sent.videos), sent.icon, sent.cover, JSON.stringify(sent.shots), mod && JSON.stringify(mod), JSON.stringify(parts)]])
  steps.push(["delete from versions where app = $1 and (version = $2 and status <> 'live' or id = $3 and status = 'pending')", [r.id, r.app.version, f.over ?? null]])
  // the page of an update waits with it, and is the app's when the update is in the store
  steps.push(['insert into versions (app, version, notes, status, url, size, sha256, risk, found) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [r.id, r.app.version, notes, user.admin && !f.from?.auto ? 'approved' : 'pending', url, bytes.length, sha256, r.risk, JSON.stringify({ mod, parts, restart: r.app.restart === true, page: was && (sent ?? f.keep ?? null), base: base(f.base), hosts: r.hosts, natives: await Promise.all(r.natives.slice(0, 200).map(async n => ({ name: n, sha256: createHash('sha256').update(await zip.get(`${r.id}/${n}`).read()).digest('hex') }))), files: r.files.sort((a, b) => b.size - a.size).slice(0, 60), count: r.files.length, paths: r.files.map(x => x.name).filter(n => n.startsWith('files/')).slice(0, 1500), ...(f.from && { from: f.from }), warnings: r.warnings })]])
  await d.many(steps)
  return r
}
const BASE = { name: 40, subtitle: 60, developer: 60, category: 30, kind: 4, description: 1500, link: 300, icon: 60, shots: 600 }
const base = b => b && typeof b === 'object' ? Object.fromEntries(Object.entries(BASE).filter(([k]) => typeof b[k] === 'string').map(([k, n]) => [k, b[k].slice(0, n)])) : null
// What the site has of an app its maker is about to send again.
export async function known(user, id) {
  const a = await one(id)
  if (!a) return { app: null }
  if (!may(user, a)) return { taken: true }
  const v = await versions(id, true), waits = v.find(v => ['pending', 'approved'].includes(v.status)), last = v.find(v => v.status !== 'rejected')
  const { name, subtitle, developer, category, kind, description, link, videos, icon, cover, shots } = a
  return { app: { name, subtitle, developer: credit(a), category, kind, description, link, videos: videos.map(v => `https://youtu.be/${v}`).join('\n'), icon, cover, shots: JSON.stringify(shots) }, base: last?.found.base ?? null, live: v.find(v => v.status === 'live')?.version ?? null, waits: waits?.version ?? null }
}
export const tidy = (s, most) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, most)
export const youtube = s => String(s).trim().match(/^(?:https?:\/\/)?(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/].*)?$/)?.[1] ?? null
// Who an app says it is by, when that is not simply its account.
export const credit = a => a.developer === a.owner_shown ? '' : a.developer
// What a maker writes on the page of an app, looked at: { errors, page }.
export async function readPage(f, app = {}) {
  const e = [], line = (k, n) => { const v = tidy(f[k], n + 1).replace(/\n/g, ' '); if (!v) e.push(`${k[0].toUpperCase() + k.slice(1)} is empty.`); else if (v.length > n) e.push(`${k[0].toUpperCase() + k.slice(1)} is longer than ${n} letters.`); return v }
  const name = line('name', 40), subtitle = line('subtitle', 60), description = tidy(f.description, 1500), said = String(f.link ?? '').trim(), to = said && typed(said), link = to ? to.href : ''
  if (description.length < 20) e.push('The description is too short: 20 letters or more.')
  if (said && !to) e.push(`Its page elsewhere: “${said.slice(0, 60)}” is not an address. It looks like https://discord.gg/abc`)
  let developer = tidy(f.developer, 60).replace(/\n/g, ' ') || app.owner_shown || app.developer
  if (developer !== app.owner_shown && (await (await open()).q('select 1 from users where name = $1 and id is distinct from $2', [developer.toLowerCase(), app.owner ?? null])).length) e.push(`“${developer}” is somebody else’s account here. Leave the maker empty to use yours.`)
  const lines = String(f.videos ?? '').split(/\s+/).filter(Boolean), videos = lines.map(youtube)
  if (videos.includes(null) || videos.length > 4) e.push('Videos: up to 4 YouTube links, one on each line.')
  if (!KINDS.includes(f.category) && (!f.category || f.category !== app.category)) e.push('Choose a kind from the list.')
  const list = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : [] } catch { return [] } }
  const shots = list(f.shots), icon = f.icon || app.icon, cover = f.cover ?? app.cover ?? ''
  if (shots.length > 8 || !shots.every(image.goodName) || !image.goodName(icon) || (cover && !image.goodName(cover))) e.push('One of the pictures is not right. Add it again.')
  else {
    const had = { icon: [app.icon], cover: [app.cover], shot: app.shots ?? [] }, of = [[icon, 'icon'], ...(cover ? [[cover, 'cover']] : []), ...shots.map(s => [s, 'shot'])].filter(([n, k]) => !had[k].includes(n))
    for (const [n, k] of of) { if (!image.is(await image.read(n.slice(7, -4)), k, ...(k === 'shot' ? ['wide'] : []))) { e.push('One of the pictures is not there any more. Add it again.'); break } }
  }
  return { errors: e, page: { name, subtitle, developer, category: f.category, kind: f.kind === 'game' ? 'game' : 'app', description, link, videos: [...new Set(videos)], icon, cover, shots } }
}
const turn = (id, p) => ['update apps set name = $2, subtitle = $3, description = $4, link = $5, videos = $6, category = $7, kind = $8, icon = $9, cover = $10, shots = $11, developer = $12, updated = now() where id = $1',
  [id, p.name, p.subtitle, p.description, p.link, JSON.stringify(p.videos), p.category, p.kind, p.icon, p.cover, JSON.stringify(p.shots), p.developer]]
export async function edit(app, f) {
  const { errors, page } = await readPage(f, app)
  if (errors.length) return errors
  const steps = [turn(app.id, page)]
  // an update that waits has a page of its own: what is changed now is newer, the rest of that page stays
  for (const v of await versions(app.id, true)) if (['pending', 'approved'].includes(v.status) && v.found.page) {
    const p = { ...v.found.page }; for (const k in page) if (JSON.stringify(page[k]) !== JSON.stringify(app[k])) p[k] = page[k]
    steps.push(["update versions set found = jsonb_set(found, '{page}', $2::jsonb) where id = $1", [v.id, JSON.stringify(p)]])
  }
  await (await open()).many(steps)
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
// A maker, for the store in the game.
export async function maker(name) {
  const [u] = await (await open()).q('select * from users where name = $1 and not banned', [name])
  return u ? { name: u.name, shown: u.shown, face: face(u.avatar, u.name), about: u.about, links: Object.keys(PLACES).filter(k => u.links[k]).map(k => ({ label: PLACES[k].label, url: u.links[k] })), apps: (await of(u.id)).filter(a => a.status === 'live').map(a => a.id) } : null
}
export const stars = id => open().then(d => d.q('select n, count(*)::int as k from stars where app = $1 group by n', [id])).then(l => Object.fromEntries(l.map(r => [r.n, r.k])))
// ---- the robot on GitHub, which keeps the approved zips: tools/publish.mjs
export async function toKeep() { return (await open()).q("select v.id, v.app, v.version, v.notes, v.url, v.size, v.sha256, a.name from versions v join apps a on a.id = v.app where v.status = 'approved' order by v.id") }
export async function kept(id, url) {
  if (!new RegExp(`^https://github\\.com/${REPO}/releases/download/[\\w.-]+/[\\w.-]+\\.zip$`).test(url)) return false
  const d = await open(), [v] = await d.q("select * from versions where id = $1 and status = 'approved'", [id])
  if (!v) return false
  await d.many([["update versions set status = 'live', url = $2 where id = $1", [id, url]],
    ["update apps set status = case when status = 'hidden' then 'hidden' else 'live' end, version = $2, mod = $3, parts = $4, restart = $5, updated = now() where id = $1", [v.app, v.version, v.found.mod ? JSON.stringify(v.found.mod) : null, JSON.stringify(v.found.parts ?? []), v.found.restart === true]], ...(v.found.page ? [turn(v.app, v.found.page)] : [])])
  await d.q("insert into days (app, day, n) select $1, current_date - 1, 0 where not exists (select 1 from days where app = $1) and (select count(*) from versions where app = $1 and status = 'live') = 1", [v.app])
  await files.gone(v.url)
  await dlink.onLive(v.app, v.version).catch(e => console.error('modder announce', e.message)) // if the owner is a verified modder, tell their Discord channel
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
// The robot's visits can be hours apart, so whoever opens their numbers gets them from GitHub at that moment.
let asked = 0
export async function recount() {
  const api = process.env.GITHUB_API ?? (process.env.VERCEL && 'https://api.github.com')
  if (!api || Date.now() - asked < 3e5) return 0
  asked = Date.now()
  try {
    const r = await fetch(`${api}/repos/${REPO}/releases?per_page=100`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'vi-apps' }, signal: AbortSignal.timeout(2500) })
    if (!r.ok) throw new Error(r.status)
    return await counts(Object.fromEntries((await r.json()).flatMap(r => r.assets.map(a => [a.name, a.download_count]))))
  } catch (e) { console.error('recount', e.message); return 0 }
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
// What goes first, on the site and in the game: Apple Music VI, then the newest. apps: newest first, as all() gives them.
const FIRST = 'apple_music_vi'
export const newest = (apps, n) => apps.filter(a => a.id !== FIRST).slice(0, n)
export function putForward(apps) {
  const f = frontPage().json, here = new Set(apps.flatMap(a => [a.id, ...a.parts.map(p => p.id)])), fresh = newest(apps, 6), ids = l => l.map(a => a.id), first = apps.filter(a => a.id === FIRST)
  const words = apps.flatMap(a => [a, ...a.parts]).map(a => `${a.name} ${a.subtitle} ${a.category} ${a.description}`.toLowerCase()).join('\n')
  // App Store VI 1.0 needs a picture for each of these: one without a banner of its own is only in the lists there. Newer ones fill them in from `new`
  const card = (l, a, words) => { const own = l.find(t => t.app === a.id); return own ? [own] : a.cover ? [{ app: a.id, ...words }] : [] }
  const shelf = (kind, old) => {
    const l = apps.filter(a => a.kind === kind), up = [...l.filter(a => a.id === FIRST), ...newest(l, 6)], word = kind === 'game' ? 'Games' : 'Apps'
    const lists = [{ title: `New ${word}`, apps: ids(newest(l, 6)) }, { title: `Top Free ${word}`, ranked: true, apps: ids([...l].sort((a, b) => b.downloads - a.downloads).slice(0, 12)) }, ...old.sections.filter(s => !s.ranked).map(s => ({ ...s, apps: s.apps.filter(i => here.has(i)) }))]
    return { featured: [...up.flatMap(a => card(old.featured, a, { kicker: a.id === FIRST ? a.category : 'New', line: a.subtitle })), ...old.featured.filter(t => here.has(t.app) && !l.some(a => a.id === t.app))], sections: lists.filter(s => s.apps.length) }
  }
  return {
    today: [...first.flatMap(a => card(f.today, a, { kicker: 'NOW ON YOUR PHONE', title: a.name })), ...(fresh.length ? [{ kicker: 'JUST ADDED', title: 'New on the App Store', apps: ids(fresh) }] : []),
      ...fresh.flatMap(a => card(f.today, a, { kicker: a.kind === 'game' ? 'NEW GAME' : 'NEW APP', title: a.name })).slice(0, 3)],
    new: ids(fresh), games: shelf('game', f.games), apps: shelf('app', f.apps),
    discover: f.discover.filter(w => words.includes(w)), suggested: ids([...fresh, ...first, ...apps.filter(a => !fresh.includes(a) && a.id !== FIRST)]).slice(0, 7),
  }
}
export async function catalog() {
  const list = (await all()).filter(a => a.live)
  const apps = list.map(a => ({ id: a.id, name: a.name, subtitle: a.subtitle, developer: a.developer, category: a.category, kind: a.kind, version: a.version, description: a.description,
    whats_new: a.live.notes, ...(a.link && { link: a.link }), ...(a.mod && { mod: a.mod }), ...(a.restart && { restart: true }), ...(a.owner_name && { maker: a.owner_name }), added: new Date(a.updated).toISOString().slice(0, 10), risk: a.live.risk, zip: { url: a.live.url, size: a.live.size, sha256: a.live.sha256 },
    icon: a.icon, screenshots: a.shots, cover: a.cover, videos: a.videos, downloads: a.downloads, stars: a.rating, votes: a.ratings, comments: a.comments, ...(a.parts.length && { apps: a.parts }) }))
  return { format: 1, front: putForward(list), apps }
}
