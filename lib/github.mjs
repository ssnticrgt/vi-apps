// Apps whose maker keeps them on GitHub: whose the repository is, and its new releases, which wait in Review like any other version.
// The browser and the robot (tools/publish.mjs) ask GitHub what releases there are; here only their files are fetched, always from github.com.
import { createHmac } from 'node:crypto'
import { open } from './db.mjs'
import * as apps from './apps.mjs'
import * as files from './files.mjs'
import * as image from './image.mjs'
import { newer } from '../tools/check.mjs'
import { writeZip } from '../tools/zip.mjs'
import { goodRepo, versionOf, newest, unpack, roots, same, gather, packed, wrap, plain } from '../tools/wrap.mjs'
export const FILE = 'vi-apps.txt'
const base = (k, v) => process.env.VI_LOCAL && process.env[k] || v
const word = (v, n) => typeof v === 'string' ? v.slice(0, n) : ''
// An account's own code. It may be read by anybody: in somebody else's repository it does nothing for them.
export const code = user => 'vi-apps-' + createHmac('sha256', process.env.SYNC_KEY ?? '').update(`repository of ${user}`).digest('hex').slice(0, 24)
// Is the code in it, on its main branch? Only there: other branches and commits can be anybody's who made a pull request or a fork.
export async function proven(user, repo) {
  if (!goodRepo(repo)) return false
  const has = async (url, headers) => { try { const r = await fetch(url, { headers: { 'user-agent': 'vi-apps', ...headers }, signal: AbortSignal.timeout(8000) }); if (!r.ok) return false; let t = ''; for await (const c of r.body) { t += Buffer.from(c).toString(); if (t.length > 5000) return false } return t.split(/\s+/).includes(code(user)) } catch { return false } }
  // the first one is kept for five minutes by GitHub, the second one can be asked less often
  return await has(`${base('GITHUB_RAW', 'https://raw.githubusercontent.com')}/${repo}/HEAD/${FILE}`) || has(`${base('GITHUB_API', 'https://api.github.com')}/repos/${repo}/contents/${FILE}`, { accept: 'application/vnd.github.raw+json' })
}
// Where a release's file is, or null.
export const file = (repo, tag, name) => goodRepo(repo) && word(tag, 201).length && tag.length <= 200 && typeof name === 'string' && /^[^/\\\u0000-\u001f]{1,200}\.(zip|luau|asi)$/i.test(name)
  ? `${base('GITHUB_WEB', 'https://github.com')}/${repo}/releases/download/${tag.split('/').map(encodeURIComponent).join('/')}/${encodeURIComponent(name)}` : null
const mark = (tag, a) => `${word(tag, 200)}#${Number(a?.id) || 0}`
// What came from a browser or the robot, as it is kept.
export function read(f) {
  const s = f?.setup ?? {}, from = (Array.isArray(s.from) ? s.from : []).slice(0, 12).filter(r => typeof r?.at === 'string' && ['', 'plugins', 'scripts'].includes(r.loose)).map(r => ({ at: r.at.slice(0, 200), loose: r.loose }))
  if (!goodRepo(f?.repo) || !Number.isSafeInteger(f.id) || f.id < 1 || !word(f.asset, 200) || !word(f.tag, 200)) return null
  if (!s.packed && (!from.length || !/^[\w .()+-]{1,60}\.asi$/i.test(s.plugin) || !/^[\w.-]{1,60}$/.test(s.phone_app))) return null
  return { repo: f.repo, asset: f.asset, tag: mark(f.tag, { id: f.file }), from: { repo: f.repo, tag: f.tag }, setup: { id: f.id, ...(s.packed ? { packed: true } : { from, plugin: s.plugin, phone_app: s.phone_app }) } }
}
export async function connect(app, c) {
  await (await open()).q('insert into repos (app, repo, asset, setup, tag) values ($1, $2, $3, $4, $5) on conflict (app) do update set repo = excluded.repo, asset = excluded.asset, setup = excluded.setup, tag = excluded.tag, note = $6, checked = now()', [app, c.repo, c.asset, JSON.stringify(c.setup), c.tag, ''])
}
export const of = async app => (await (await open()).q('select * from repos where app = $1', [app]))[0] ?? null
export const drop = async app => { await (await open()).q('delete from repos where app = $1', [app]) }
// The ones to look at. Not those of whoever is shut out, nor what was taken off the store.
const LIVE = "from repos r join apps a on a.id = r.app join users u on u.id = a.owner where a.status <> 'hidden' and not u.banned"
export const all = async () => (await open()).q(`select r.app, r.repo, (r.setup->>'id')::float8 as id ${LIVE} order by r.app`)
// The releases of an app's repository as they are now, the newest first: { id, name, list: [{ tag, body, assets: [{ id, name, size }] }] } or { gone }.
// What there is to tell its maker is kept in `note`. Gives back { user, app, r } when a version came in.
export async function visit(app, now, again = false) {
  const d = await open(), [x] = await d.q(`select r.*, a.name, a.icon, a.owner ${LIVE} and r.app = $1`, [app]); if (!x) return null
  const say = async (note, tag = x.tag, repo = x.repo) => { await d.q('update repos set note = $2, tag = $3, repo = $4, checked = now() where app = $1', [app, note.slice(0, 600), tag, repo]); return null }
  if (now.gone) return say('The repository cannot be seen any more. Is it private now, or deleted?')
  if (now.id !== x.setup.id) return say('There is another repository by that name now. Nothing is taken from it. If it is yours, connect it again.')
  const repo = goodRepo(now.name) ? now.name : x.repo // it can have a new name
  const rel = newest((Array.isArray(now.list) ? now.list : []).filter(r => typeof r?.tag === 'string' && Array.isArray(r.assets)).map(r => ({ ...r, assets: r.assets.filter(a => typeof a?.name === 'string') })), x.asset)
  if (!rel) return say(`None of its last releases has a file named ${x.asset}. Did you name it differently? Then connect it again.`, x.tag, repo)
  const tag = mark(rel.tag, rel.asset); if (tag === x.tag && !again) return say(x.note, tag, repo)
  const done = note => say(note, tag, repo), later = note => say(note, x.tag, repo)
  const v = versionOf(rel.tag, rel.asset.name), l = await apps.versions(app, true), live = l.find(v => v.status === 'live'), waits = l.find(v => ['pending', 'approved'].includes(v.status))
  if (!v && !x.setup.packed) return done(`Release ${rel.tag} has no version in its name. Name it like v1.2.`)
  if (v && live && !newer(v, live.version)) return done(v === live.version ? '' : `Release ${rel.tag} is not newer than version ${live.version}, which is in the store.`)
  if (waits?.version === v && (tag === x.tag || waits.status === 'approved' || !waits.found.from)) return done('')
  if (waits && (waits.status === 'approved' || !waits.found.from)) return later(`Release ${rel.tag} comes in when version ${waits.version} has been looked at.`)
  const [user] = await d.q('select * from users where id = $1', [x.owner])
  if (!await proven(user.id, repo)) return later(`${FILE} with your code is not in the repository, so release ${rel.tag} was not taken.`)
  let url
  try {
    const most = apps.most(user); if (rel.asset.size > most) return done(`${rel.asset.name} is larger than ${most >> 20} MB.`)
    let b = await files.get(file(repo, rel.tag, rel.asset.name), most)
    const z = await unpack(rel.asset.name, b)
    if (x.setup.packed) { if (packed(z) !== app) return done(`${rel.asset.name} does not have the folder ${app} with its app.json.`) }
    else {
      const from = same(roots([...z.keys()]), x.setup.from); if (!from) return done(`The folders in ${rel.asset.name} are not where they were. Connect it again to choose them.`)
      const g = gather(z, from), kit = /^(vise-luau|phone-kit)\.asi$/i.test(x.setup.plugin)
      if (!kit && !g.own.has('plugins/' + x.setup.plugin)) return done(`${x.setup.plugin} is not in ${rel.asset.name}. Connect it again if it has another name now.`)
      const icon = await image.read(x.icon.slice(7, -4)); if (!icon) return later('Its icon is not there. Save its store page again.')
      b = await writeZip(wrap(g, { id: app, name: x.name, version: v, plugin: x.setup.plugin, phone_app: x.setup.phone_app }, new Uint8Array(icon)))
    }
    url = await files.put(b)
  } catch (e) { console.error('release', app, e.message); return later(`${rel.asset.name} of ${rel.tag} could not be read: ${e.message}. It is tried again later.`) }
  const r = await apps.submit(user, { url, notes: plain(word(rel.body, 5000)), over: waits?.id, keep: waits?.found.page, from: { repo, tag: rel.tag, auto: true } })
  await (r.ok ? done('') : done(`Release ${rel.tag}: ${r.errors.join(' ')}`))
  if (r.ok && waits) await files.gone(waits.url)
  return r.ok ? { user, app, r } : null
}
