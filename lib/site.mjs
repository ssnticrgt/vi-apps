// Everything on the site that is not a file: pages, the catalogue, pictures, and what people do.
// Pages everyone sees are the same for everyone, so Vercel keeps them and the database sleeps; app.js adds who you are.
import { timingSafeEqual, randomBytes } from 'node:crypto'
import { open, allow } from './db.mjs'
import * as auth from './auth.mjs'
import * as apps from './apps.mjs'
import * as image from './image.mjs'
import * as files from './files.mjs'
import * as view from './views.mjs'
import * as game from './game.mjs'
import * as store from './release.mjs'
import * as github from './github.mjs'
import { active, players } from './active.mjs'
import * as news from './news.mjs'
import * as push from './push.mjs'
import * as leonida from './leonida.mjs'
import * as dlink from './dlink.mjs'
import { FACES, face } from './faces.mjs'
import { PLACES, place, split } from './links.mjs'
import { goodRepo } from '../tools/wrap.mjs'
const LOCAL = !process.env.VERCEL
class No extends Error { constructor(text, code = 400) { super(text); this.code = code } }
const no = (text, code) => { throw new No(text, code) }
const word = (v, n = 200) => typeof v === 'string' ? v.trim().slice(0, n) : ''
const num = v => /^\d{1,9}$/.test(String(v)) ? Number(v) : no('That is not right.')

export async function purge(...tags) {
  if (LOCAL) return
  try { await (await import('@vercel/functions')).dangerouslyDeleteByTag(tags) } catch (e) { console.error('purge', e.message) }
}
const cookies = q => Object.fromEntries(String(q.headers.cookie ?? '').split(/; */).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)] }))
const setCookies = (t, days = 60) => { const s = `; Path=/; Max-Age=${t ? days * 86400 : 0}; SameSite=Lax${LOCAL ? '' : '; Secure'}`; return [`vi_s=${t ?? ''}; HttpOnly${s}`, `vi_in=${t ? 1 : ''}${s}`] }
const ip = q => auth.sha('ip ' + (process.env.SYNC_KEY ?? '') + (LOCAL ? '' : q.headers['x-real-ip'] ?? '')).slice(0, 24)
async function body(q, most) {
  const parts = []; let n = 0
  for await (const c of q) { n += c.length; if (n > most) no('That is too large.', 413); parts.push(c) }
  return Buffer.concat(parts)
}
const slow = async (key, most, minutes, text = 'That was a lot at once. Try again later.') => await allow(key, most, minutes) || no(text, 429)
const app = async id => await apps.one(word(id, 40)) ?? no('That app is not there.', 404)
const mine = async (u, id) => { const a = await app(id); return apps.may(u, a) ? a : no('That app is not yours.', 403) }
const right = async (u, pass) => { if (u.pass === '!') no('Set a password first.', 403); await slow(`pass ${u.id}`, 10, 15); if (!await auth.same(String(pass ?? '').slice(0, 300), u.pass)) no('That is not your password.', 403) }
const good = (pass, name) => { const p = typeof pass === 'string' ? pass : '', b = auth.badPass(p, name); return b ? no(b) : p }
// an app or a version came in: who runs the site hears of it
const came = async (u, r, but) => {
  const a = await apps.one(r.id)
  await Promise.all([purge('queue'), push.tellBosses({ title: a?.status === 'draft' ? 'New app to review' : 'New version to review', body: `${a?.name ?? r.id} ${r.app.version}, by ${u.shown}${r.natives.length ? '. It has programs or .dll or .asi files' : ''}`, to: '/dashboard/review' }, but)])
}
const repo = async (u, f) => { const c = github.read(f) ?? no('That repository cannot be used.'); if (!await github.proven(u.id, c.repo)) no(`Your code is not in ${c.repo}. Add ${github.FILE} first.`); return c }
const boss = u => u.admin || no('Only for who runs the site.', 403)

// ---- what people do: POST /api/<name>. `u` is who does it.
const anyone = {
  async join(f, u, q) {
    const name = word(f.name, 40), bad = auth.badName(name)
    if (bad) no(bad)
    const pass = good(f.pass, name)
    await slow(`join ${ip(q)}`, 6, 1440, 'Too many new accounts from here today.')
    const r = await auth.create(name, pass) ?? no('That name is taken.')
    return { cookie: await auth.login(r.user), code: r.code, to: '/account' }
  },
  async login(f, u, q) {
    const name = word(f.name, 40).toLowerCase()
    await slow(`in ${ip(q)}`, 30, 15); await slow(`in ${name.slice(0, 20)} ${ip(q)}`, 8, 15); await slow(`in ${name.slice(0, 20)}`, 100, 60)
    const [x] = await (await open()).q('select * from users where name = $1', [name])
    if (!await auth.same(String(f.pass ?? '').slice(0, 300), x?.pass) || !x) no('The name or the password is not right.', 403)
    if (x.banned) no('This account is shut.', 403)
    return { cookie: await auth.login(x), to: /^\/(?![/\\])[\w/?=&#-]*$/.test(f.next ?? '') ? f.next || '/' : '/' }
  },
  async recover(f, u, q) {
    const name = word(f.name, 40).toLowerCase(), d = await open()
    await slow(`code ${ip(q)}`, 10, 60); await slow(`code ${name.slice(0, 20)}`, 30, 60)
    const [x] = await d.q('select * from users where name = $1', [name])
    if (!await auth.same(auth.plain(word(f.code, 60)), x?.recovery) || !x) no('The name or the code is not right.', 403)
    if (x.banned) no('This account is shut.', 403)
    const pass = await auth.hash(good(f.pass, name)), code = auth.code(), kept = await auth.hash(auth.plain(code))
    await d.many([['update users set pass = $2, recovery = $3 where id = $1', [x.id, pass, kept]], ['delete from sessions where user_id = $1', [x.id]], ['delete from phones where user_id = $1', [x.id]]])
    return { cookie: await auth.login(x), code, to: '/account' }
  },
  // the code the game shows
  async link(f, u, q) {
    await slow(`link ${ip(q)}`, 20, 60); await slow('link all', 3000, 60)
    const name = word(f.name, 40); if (name && !u) await slow(`named ${ip(q)}`, 12, 1440, 'Too many new accounts from here today.')
    const r = await game.typed(f.code, name, u)
    return r.error && !r.ask ? no(r.error) : r.error ? { ask: r.ask, wrong: r.error } : r
  },
  async linked(f, u, q) {
    await slow(`linked ${ip(q)}`, 1500, 60)
    const r = await game.said(f.key)
    if (r.error) no(r.error)
    if (r.wait) return r
    return { cookie: await auth.login(r.user), to: '/account', ...(r.recovery && { code: r.recovery }) }
  },
  async logout(f, u, q) { const t = cookies(q).vi_s; if (t) await (await open()).q('delete from sessions where token = $1', [auth.sha(t)]); return { cookie: null, to: '/' } },
}
const member = {
  async password(f, u) {
    if (u.pass !== '!') await right(u, f.old)
    const p = await auth.hash(good(f.pass, u.name))
    await (await open()).many([['update users set pass = $2 where id = $1', [u.id, p]], ['delete from sessions where user_id = $1', [u.id]]])
    return { cookie: await auth.login(u), said: 'Changed. Everywhere else you are signed out.' }
  },
  async newcode(f, u) { await right(u, f.pass); const code = auth.code(); await (await open()).q('update users set recovery = $2 where id = $1', [u.id, await auth.hash(auth.plain(code))]); return { code, to: '/account' } },
  async leave(f, u) { await right(u, f.pass); if (u.admin) no('Whoever runs the site cannot leave it.'); 
    const d = await open(), l = await d.q("select v.url from versions v join apps a on a.id = v.app where a.owner = $1 and v.status = 'pending'", [u.id])
    await d.many([["delete from versions v using apps a where a.id = v.app and a.owner = $1 and v.status = 'pending'", [u.id]], ["delete from apps a where owner = $1 and status = 'draft' and not exists (select 1 from versions where app = a.id and status = 'approved')", [u.id]], ['delete from users where id = $1', [u.id]]])
    for (const v of l) await files.gone(v.url)
    await purge('site'); return { cookie: null, to: '/' }
   },
  async about(f, u) { 
    if (f.avatar && !FACES.includes(f.avatar)) no('Choose one of the pictures.')
    const links = {}
    for (const [k, p] of Object.entries(PLACES)) { const l = place(k, f['link_' + k]); if (l === null) no(`${p.label}: that is not ${p.hosts ? `an address of ${p.hosts[0]}` : 'an address, such as https://example.com'}.`); if (l) links[k] = l }
    await (await open()).q("update users set about = $2, avatar = coalesce(nullif($3, ''), avatar), links = $4 where id = $1", [u.id, apps.tidy(f.about, 200), f.avatar || '', JSON.stringify(links)]); await purge('site'); return f.avatar && f.avatar !== face(u.avatar, u.name) ? { again: true } : { said: 'Saved.' }
   },
  async star(f, u) {
    const a = await app(f.app), n = num(f.n), d = await open()
    if (a.status !== 'live') no('That app is not in the store.')
    if (a.owner === u.id) no('You cannot rate your own app.')
    if (n > 5) no('One to five.')
    await slow(`star ${u.id}`, 60, 60)
    if (n) await d.q('insert into stars (app, user_id, n) values ($1, $2, $3) on conflict (app, user_id) do update set n = excluded.n', [a.id, u.id, n])
    else await d.q('delete from stars where app = $1 and user_id = $2', [a.id, u.id])
    await purge('site'); return { again: true }
  },
  async comment(f, u) {
    const a = await app(f.app), text = apps.tidy(f.body, 1001), d = await open()
    if (a.status !== 'live') no('That app is not in the store.')
    if (text.length < 2) no('Write something first.')
    if (text.length > 1000) no('Up to 1000 letters.')
    if (split(text).filter(x => x[1]).length > 3) no('Up to 3 links in a comment.')
    let parent = null
    if (f.parent) { const [p] = await d.q('select id, parent from comments where id = $1 and app = $2', [num(f.parent), a.id]); if (!p) no('That comment is gone.'); parent = p.parent ?? p.id }
    await slow(`say ${u.id}`, 6, 5, 'Slow down a little.'); await slow(`say day ${u.id}`, 50, 1440)
    const [c] = await d.q('insert into comments (app, user_id, parent, body, version) values ($1, $2, $3, $4, $5) returning id', [a.id, u.id, parent, text, a.version])
    await purge('site'); return { again: true, at: `c${c.id}` }
  },
  async uncomment(f, u) { const r = await (await open()).q('delete from comments where id = $1 and (user_id = $2 or $3) returning id', [num(f.id), u.id, u.admin]); if (!r.length) no('That comment is not yours.', 403); await purge('site'); return { again: true } },
  async report(f, u) { await slow(`report ${u.id}`, 20, 1440); await (await open()).q('insert into reports (comment, user_id) select id, $2 from comments where id = $1 on conflict do nothing', [num(f.id), u.id]); return { said: 'Thank you. Someone will look at it.' } },
  async unlink(f, u) { await (await open()).q('delete from phones where id = $1 and user_id = $2', [num(f.id), u.id]); return { again: true } },
  async undiscord(f, u) { await dlink.disconnect(u.id); return { again: true } },
  async tests(f, u) { return { tests: await game.tests(u.id), phones: (await game.phones(u)).length } },
  async retest(f, u) { await slow(`test ${u.id}`, 60, 60); if (!(await game.again(u, num(f.id))).length) no('That zip is not kept any more. Drop it again.'); await purge(...await game.boxes(u.id)); return {} },
  async ticket(f, u) {
    await slow(`send ${u.id}`, u.trusted ? 40 : 20, 1440, 'That is enough for today. Try again tomorrow.')
    if (!u.trusted) await slow('send all', 150, 1440, 'Too many apps came in today. Try again tomorrow.')
    return files.ticket(apps.most(u))
  },
  async known(f, u) { return apps.known(u, word(f.id, 40)) },
  async submit(f, u) { await slow(`submit ${u.id}`, 40, 1440); const c = f.github ? await repo(u, f.github) : null, r = await apps.submit(u, { url: f.url, notes: f.notes, page: f.page, base: f.base, from: c?.from })
    if (r.ok) { if (c) await github.connect(r.id, c); await came(u, r, u.id) }
    return { ok: r.ok, result: { errors: r.errors, warnings: r.warnings }, ...(r.ok && { to: `/dashboard/app/${r.id}/versions` }) } },
  // ---- an app on GitHub
  async github(f, u) { await slow(`repo ${u.id}`, 60, 60); if (!goodRepo(f.repo)) no('That is not a repository.'); return { code: github.code(u.id), file: github.FILE, proven: await github.proven(u.id, f.repo) } },
  async connect(f, u) { const a = await mine(u, f.app); await slow(`repo ${u.id}`, 60, 60); await github.connect(a.id, await repo(u, f.github)); return { to: `/dashboard/app/${a.id}/versions` } },
  async disconnect(f, u) { await github.drop((await mine(u, f.app)).id); return { again: true } },
  async recheck(f, u) { // the browser has asked GitHub what there is
    const a = await mine(u, f.app); await slow(`recheck ${u.id}`, 20, 60)
    const v = await github.visit(a.id, f.now && typeof f.now === 'object' ? f.now : {}, true); if (v) await came(v.user, v.r)
    return { again: true }
  },
  async withdraw(f, u) {
    const d = await open(), [v] = await d.q('select * from versions where id = $1', [num(f.id)])
    if (!v) no('That version is gone.', 404)
    await mine(u, v.app)
    if (!(await d.q("delete from versions where id = $1 and status = 'pending' returning id", [v.id])).length) no('It has been looked at already.')
    await d.q("delete from apps a where id = $1 and status = 'draft' and not exists (select 1 from versions where app = a.id)", [v.app])
    await files.gone(v.url); return { again: true }
  },
  async edit(f, u) { const a = await mine(u, f.app), errors = await apps.edit(a, f); if (errors.length) no(errors.join(' ')); await purge('site'); return { said: 'Saved.' } },
  async notes(f, u) { const d = await open(), [v] = await d.q('select * from versions where id = $1', [num(f.id)]); if (!v) no('That version is gone.', 404); await mine(u, v.app); await d.q('update versions set notes = $2 where id = $1', [v.id, apps.tidy(f.notes, 800)]); await purge('site'); return { said: 'Saved.' } },
  async hide(f, u) {
    const a = await mine(u, f.app)
    if (a.status === 'draft') no('It is not in the store yet.')
    await (await open()).q('update apps set status = $2, hidden_by_admin = $3 where id = $1', [a.id, f.hide ? 'hidden' : a.hidden_by_admin && !u.admin ? no('Whoever runs the site took it off. Ask on Discord.', 403) : 'live', !!f.hide && ((u.admin && a.owner !== u.id) || a.hidden_by_admin)])
    await purge('site'); return { again: true }
  },
  // ---- who runs the site
  async approve(f, u) { boss(u); const r = await (await open()).q("update versions set status = 'approved' where id = $1 and status = 'pending' returning id", [num(f.id)]); if (!r.length) no('It is not waiting any more.'); await purge('queue'); return { again: true } },
  async reject(f, u) { boss(u); const [v] = await (await open()).q("update versions set status = 'rejected', reason = $2 where id = $1 and status = 'pending' returning url", [num(f.id), apps.tidy(f.reason, 300) || 'No reason was given.']); if (!v) no('It is not waiting any more.'); await files.gone(v.url); return { again: true } },
  async trial(f, u) { // a test that is too large to come in one piece: it was uploaded like one for the store
    await slow(`test ${u.id}`, 60, 60)
    if (!files.waiting(f.url)) no('The upload is not there. Try again.')
    let r; try { if (!(await game.phones(u)).length) no('Connect your game first.'); r = await game.test(u, await files.get(f.url, apps.MOST), f.url, true) } finally { if (!r?.ok) await files.gone(f.url) }
    if (r.ok) await purge(...await game.boxes(u.id))
    return { ok: r.ok, result: { errors: r.errors, warnings: r.warnings } }
  },
  async tryit(f, u) { // a version that waits, on the phone of who looks at it
    boss(u); const [v] = await (await open()).q("select url, sha256 from versions where id = $1 and status = 'pending'", [num(f.id)])
    if (!v) no('It is not waiting any more.')
    if (!(await game.phones(u)).length) no('Connect your game first.')
    const b = await files.get(v.url, game.REVIEW); if (auth.sha(b) !== v.sha256) no('The zip is not the one that was sent. Do not take it.')
    const r = await game.test(u, b, v.url); if (!r.ok) no(r.errors[0])
    await purge(...await game.boxes(u.id)); return { said: 'On its way to your phone.' }
  },
  async release(f, u) { boss(u); const r = await store.release(f); if (!r.ok) no(r.errors.join(' ')); await purge('queue'); return { version: r.version } },
  async unrelease(f, u) { boss(u); if (!await store.stop(num(f.id))) no('It is not out.'); await purge('site', 'queue'); return { again: true } },
  async announce(f, u) { boss(u); await slow('announce', 20, 1440); const e = await news.send(f); if (e) no(e); await purge('site'); return { again: true } },
  async reannounce(f, u) { boss(u); await slow('reannounce', 100, 1440); const e = await news.change(num(f.id), f); if (e) no(e); await purge('site'); return { said: 'Saved. Games have it in 20 minutes or less.' } },
  async unannounce(f, u) { boss(u); if (!await news.stop(num(f.id))) no('It is over already.'); await purge('site'); return { again: true } },
  async push(f, u) { // this browser wants to know when an app comes in
    boss(u); if (!push.good(f)) no('This browser’s notifications are not known here. Try Chrome, Edge, Firefox or Safari.')
    if (!await push.add(u.id, f)) no('They are on in ten browsers already. Turn one off first.')
    if (f.later) await new Promise(r => setTimeout(r, 5000)) // time to lock the phone
    return { how: f.quiet ? 'on' : await push.test(u.id, f.endpoint) }
  },
  async unpush(f, u) { boss(u); await push.forget(u.id, f.endpoint); return {} },
  async leonida(f, u) { boss(u); await purge(...await leonida.settle(f)); return { again: true } },
  async fine(f, u) { boss(u); await (await open()).q('delete from reports where comment = $1', [num(f.id)]); return { again: true } },
  async give(f, u) {
    boss(u); const a = await app(f.app), d = await open(), to = word(f.to, 20).toLowerCase()
    const [x] = to ? await d.q('select * from users where name = $1', [to]) : [null]
    if (to && !x) no('There is no such account.')
    await d.many([['update apps set owner = $2 where id = $1', [a.id, x?.id ?? null]], ...(x ? [['delete from stars where app = $1 and user_id = $2', [a.id, x.id]]] : [])])
    await purge('site'); return { said: x ? `It is ${x.shown}’s now.` : 'It is nobody’s now.' }
  },
  async person(f, u) {
    boss(u); const d = await open(), [x] = await d.q('select * from users where name = $1', [word(f.name, 20).toLowerCase()])
    if (!x) no('There is no such account.')
    if (x.admin) no('Not that one.')
    if (f.what === 'ban') await d.many([['update users set banned = true where id = $1', [x.id]], ['delete from sessions where user_id = $1', [x.id]], ['delete from comments where user_id = $1', [x.id]], ['delete from stars where user_id = $1', [x.id]]])
    else if (f.what === 'unban') await d.q('update users set banned = false where id = $1', [x.id])
    else if (['trust', 'untrust'].includes(f.what)) await d.q('update users set trusted = $2 where id = $1', [x.id, f.what === 'trust'])
    else if (f.what === 'code') { const code = auth.code(); await d.q('update users set recovery = $2 where id = $1', [x.id, await auth.hash(auth.plain(code))]); return { code, to: '/dashboard/people' } }
    else no('Choose what to do.')
    await purge('site'); return { said: 'Done.' }
  },
}

// ---- the store in the game: POST /api/game/<name>, with its own key. `p` is that phone, `u` whose it is.
const play = {
  async code(f, u, q, p) { await slow(`phone ${ip(q)}`, 30, 60); return { code: await game.code(p) } },
  async state(f, u, q, p) { if (u) await game.seen(p); return game.state(p) },
  async answer(f, u, q, p) { const r = await game.answer(p, f.yes === true, word(f.who, 40)); return r.error ? no(r.error) : r },
  async leave(f, u, q, p) { await (await open()).q('delete from phones where token = $1', [p.token]); return {} },
  async me(f, u) { const [s] = await (await open()).q('select n from stars where app = $1 and user_id = $2', [word(f.app, 40), u.id]), a = await apps.one(word(f.app, 40)); return { star: s?.n ?? 0, own: !!a && a.owner === u.id } },
  star: member.star, uncomment: member.uncomment, report: member.report,
  async comment() { no('Comments are written on the website now.', 403) },
  async tests(f, u) { return { tests: (await game.tests(u.id)).filter(t => t.status === 'sent') } },
  async took(f, u, q, p) { await game.took(p, num(f.id), ['here', 'no', 'failed', 'gone'].includes(f.status) ? f.status : no('That is not right.'), apps.tidy(f.why, 400)); await purge('box-' + game.box(p.token)); return {} },
}
const send = (s, code, type, b, more = {}) => { s.writeHead(code, { 'content-type': type, 'cache-control': 'private, no-store', ...more }); s.end(b) }
const kept = (tag, seconds) => ({ 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': `max-age=${seconds}, stale-while-revalidate=604800`, 'vercel-cache-tag': tag })
const html = (s, b, code = 200, more) => send(s, code, 'text/html; charset=utf-8', b, more)
const json = (s, b, code = 200, more) => send(s, code, 'application/json', JSON.stringify(b), more)
const robot = q => { const a = Buffer.from(String(q.headers.authorization ?? '')), b = Buffer.from(`Bearer ${process.env.SYNC_KEY}`); return !!process.env.SYNC_KEY && a.length === b.length && timingSafeEqual(a, b) }

// ---- Leonida Link: the same for the page and for the game, which can do a little more
async function link(s, of, act, f, u) {
  if (!Object.hasOwn(of, act)) no('There is no such thing.', 404)
  await slow(`ll all ${u.id}`, 400, 5, 'Slow down a little.')
  const { rings = [], ...r } = await of[act](f, u)
  if (rings.length) await purge(...rings)
  json(s, { ok: true, ...r })
}
const JPEG = { 'cache-control': 'private, max-age=604800, immutable', 'x-content-type-options': 'nosniff' }
async function picture(s, u, name) { const b = u && await leonida.photo(u, name); b ? send(s, 200, 'image/jpeg', b, JPEG) : json(s, { error: 'It is not there any more.' }, 404) }

async function catalog() { const [c, v, n] = await Promise.all([apps.catalog(), store.offer(), news.forGame()]); return { ...c, ...(v && { store: v }), ...(n.length && { news: n }) } }
async function get(q, s, path, search) {
  let m
  if (path === '/') return html(s, view.home(await apps.all()), 200, kept('site', 3600))
  if (path === '/download') return html(s, view.download(await store.latest()), 200, kept('site', 3600))
  if (path === '/catalog.json') return json(s, await catalog(), 200, { ...kept('site', 3600), 'access-control-allow-origin': '*' })
  if ((m = path.match(/^\/apps\/i\/([0-9a-f]{40}w?)\.png$/))) { const b = await image.read(m[1]); return b ? send(s, 200, 'image/png', b, { 'cache-control': 'public, max-age=31536000, immutable' }) : html(s, view.missing(), 404) }
  if ((m = path.match(/^\/app\/([a-z0-9_]{2,40})$/))) {
    const a = await apps.one(m[1])
    if (a?.status !== 'live') return html(s, view.missing(), 404)
    const [v, c, o, by] = await Promise.all([apps.versions(a.id), apps.comments(a.id), apps.all(), apps.stars(a.id)])
    return html(s, view.app(a, v, c, o, by), 200, kept('site', 3600))
  }
  if ((m = path.match(/^\/u\/([a-z0-9_]{3,20})$/))) {
    const [u] = await (await open()).q('select * from users where name = $1 and not banned', [m[1]])
    return u ? html(s, view.profile(u, (await apps.of(u.id)).filter(a => a.status === 'live')), 200, kept('site', 3600)) : html(s, view.missing(), 404)
  }
  if ((m = path.match(/^\/api\/app\/([a-z0-9_]{2,40})\.json$/))) { const a = await apps.page(m[1]); return a ? json(s, a, 200, kept('site', 3600)) : json(s, { error: 'It is not in the store.' }, 404) }
  if ((m = path.match(/^\/api\/maker\/([a-z0-9_]{3,20})\.json$/))) { const a = await apps.maker(m[1]); return a ? json(s, a, 200, kept('site', 3600)) : json(s, { error: 'There is no such account.' }, 404) }
  if (path === '/leonida' || path === '/leonida.webmanifest') {
    const c = new URL(q.url, 'http://x').searchParams.get('code') ?? '', code = /^[A-Z0-9]{8}$/.test(c) ? c : ''
    return path === '/leonida' ? html(s, view.leonida(code), 200, kept('site', 3600)) : send(s, 200, 'application/manifest+json', JSON.stringify(view.leonidaApp(code)), kept('site', 3600))
  }
  // asked every few seconds by a game whose maker is testing: Vercel answers from what it kept
  if ((m = path.match(/^\/api\/box\/([0-9a-f]{40})$/))) return json(s, { n: await game.waiting(m[1]) }, 200, kept('box-' + m[1], 86400))
  if ((m = path.match(/^\/api\/game\/zip\/(\d{1,9})$/))) { const p = await game.phone(q), b = p?.user_id && await game.zip(p, Number(m[1])); if (typeof b === 'string' && await files.pipe(b, s)) return; return b && typeof b !== 'string' ? send(s, 200, 'application/zip', b) : json(s, { error: 'It is not there any more.' }, 404) }
  // the bell of a player: asked every few seconds, answered by Vercel until it rings
  if ((m = path.match(/^\/api\/leonida\/bell\/([0-9a-f]{40})$/))) return json(s, { n: await leonida.bell(m[1]) }, 200, kept('bell-' + m[1], 86400))
  if ((m = path.match(/^\/api\/leonida\/here\/([0-9a-f]{40})$/))) { await leonida.playing(m[1]).catch(e => console.error('here', e.message)); return json(s, { ok: true }) }
  if ((m = path.match(/^\/api\/game\/leonida\/photo\/([0-9a-f]{32})$/))) { const p = await game.phone(q); return picture(s, p?.user_id && { id: p.user_id }, m[1]) }
  if (path === '/api/queue') { const [r] = await (await open()).q("select count(*)::int as n from versions where status = 'approved'"); return json(s, r, 200, kept('queue', 86400)) }
  if (path === '/api/sync') return robot(q) ? json(s, await (search.has('repos') ? github.all() : apps.toKeep())) : json(s, { error: 'no' }, 403)
  const u = await auth.who(cookies(q).vi_s)
  if (path === '/discord/start') {
    if (!u) { s.writeHead(303, { location: '/login?next=/account', 'cache-control': 'no-store' }); return s.end() }
    if (!dlink.ready()) { s.writeHead(303, { location: '/account?discord=off', 'cache-control': 'no-store' }); return s.end() }
    const st = randomBytes(16).toString('hex')
    s.writeHead(302, { location: dlink.authUrl(st), 'cache-control': 'no-store', 'set-cookie': `vi_dc=${st}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${LOCAL ? '' : '; Secure'}` })
    return s.end()
  }
  if (path === '/discord/callback') {
    const clear = `vi_dc=; Path=/; Max-Age=0; SameSite=Lax${LOCAL ? '' : '; Secure'}`
    const back = to => { s.writeHead(303, { location: to, 'cache-control': 'no-store', 'set-cookie': clear }); s.end() }
    if (!u) return back('/login?next=/account')
    const st = cookies(q).vi_dc ?? '', code = search.get('code') ?? ''
    if (!st || search.get('state') !== st || !/^[\w-]{1,40}$/.test(code)) return back('/account?discord=err')
    const acc = await dlink.exchange(code)
    if (!acc) return back('/account?discord=err')
    const r = await dlink.connect(u.id, acc.id, acc.name)
    return back('/account?discord=' + (r === 'taken' ? 'taken' : 'ok'))
  }
  if (path === '/api/repo-file') { // a release's file, for a browser that makes a package of it: GitHub lets no other site read it. Whose it is matters when it is sent to the store
    const [r, t, n] = ['repo', 'tag', 'name'].map(k => search.get(k) ?? ''), from = github.file(r, t, n)
    if (!u || !from) return json(s, { error: 'no' }, 403)
    await slow(`file ${u.id}`, 100, 1440)
    return await files.pipe(from, s) || json(s, { error: 'GitHub does not give that file.' }, 404)
  }
  if ((m = path.match(/^\/api\/leonida\/photo\/([0-9a-f]{32})$/))) return picture(s, u, m[1])
  if (path === '/api/me') {
    if (!u) return json(s, { name: null }, 200, { 'set-cookie': setCookies(null) })
    const d = await open(), a = search.get('app') ? await apps.one(search.get('app').slice(0, 40)) : null
    const [star] = a ? await d.q('select n from stars where app = $1 and user_id = $2', [a.id, u.id]) : []
    const [w] = u.admin ? await d.q("select count(*)::int as n from versions where status = 'pending'") : []
    return json(s, { name: u.name, shown: u.shown, face: face(u.avatar, u.name), admin: u.admin, trusted: u.trusted, waiting: w?.n ?? 0, star: star?.n ?? 0, may: apps.may(u, a), own: !!a && a.owner === u.id })
  }
  const MOVED = { '/dashboard': '/dashboard/apps', '/submit': '/dashboard/new', '/test': '/dashboard/test', '/review': '/dashboard/review' }, to = MOVED[path] ?? ((m = path.match(/^\/edit\/([a-z0-9_]{2,40})$/)) && `/dashboard/app/${m[1]}/page`)
  if (to) { s.writeHead(308, { location: to }); return s.end() }
  const own = path.match(/^\/dashboard\/app\/([a-z0-9_]{2,40})(?:\/(page|versions|comments|settings|new))?$/), one = path.match(/^\/dashboard\/(apps|comments|test|new|review|people|store|announce|leonida)$/) ?? path.match(/^\/dashboard\/(announce)\/(\d{1,9})$/)
  if (path !== '/account' && !own && !one) return html(s, view.missing(), 404)
  if (!u) { s.writeHead(303, { location: `/login?next=${path}`, 'cache-control': 'no-store', 'set-cookie': setCookies(null) }); return s.end() }
  if (path === '/account') return html(s, view.account(u, await game.phones(u)))
  const d = await open(), x = { u }, recount = async () => { if (await apps.recount()) await purge('site') }
  if (own) {
    if (!own[2]) await recount()
    x.app = await apps.one(own[1])
    if (!apps.may(u, x.app)) return html(s, view.missing(), 404)
    const id = x.app.id
    if (own[2] === 'new') return html(s, view.send(x))
    if (own[2] === 'page') return html(s, view.edit(x))
    if (own[2] === 'settings') return html(s, view.settings(x))
    if (own[2] === 'comments') return html(s, view.said(x, await apps.said(x.app.owner, 200, id)))
    const v = await apps.versions(id, true)
    if (own[2]) return html(s, view.list(x, v, await github.of(id)))
    const [n, on] = await Promise.all([apps.daily([id]), players(id).catch(e => { console.error('players', e.message); return false })])
    return html(s, view.own(x, v, n, on))
  }
  const page = one[1]
  if (u.admin) x.waiting = (await d.q("select ((select count(*) from versions where status = 'pending') + (select count(distinct comment) from reports))::int as n"))[0].n
  if (page === 'test') return html(s, view.test(x, (await game.phones(u)).length))
  if (page === 'new') return html(s, view.send(x))
  if (page === 'apps') {
    await recount()
    const [l, news, phones] = await Promise.all([apps.of(u.id),
      d.q("select v.app, v.version, v.status, v.reason, a.name, a.icon from versions v join apps a on a.id = v.app where a.owner = $1 and (v.status in ('pending', 'approved') or (v.status = 'rejected' and v.created > now() - interval '30 days' and not exists (select 1 from versions n where n.app = v.app and n.id > v.id))) order by v.id desc limit 10", [u.id]), game.phones(u)])
    return html(s, view.mine(x, l, news, phones.length))
  }
  if (page === 'comments') return html(s, view.said(x, await apps.said(u.id, 100)))
  if (page && !u.admin) return html(s, view.missing(), 404)
  if (page === 'store') {
    await recount()
    const v = await apps.versions(store.ID, true), [d, on] = await Promise.all([apps.daily([store.ID]), active(v.filter(v => v.status !== 'approved').slice(0, 8).map(v => v.version)).catch(e => { console.error('active', e.message); return false })])
    return html(s, view.release(x, v, d, on))
  }
  if (page === 'announce') {
    const n = one[2] && await news.one(Number(one[2]))
    if (one[2] && !n?.on) return html(s, view.missing(), 404)
    return html(s, n ? view.reannounce(x, n) : view.announce(x, await news.all()))
  }
  if (page === 'leonida') return html(s, view.reports(x, await leonida.reports()))
  if (page === 'people') return html(s, view.people(x, await d.q('select u.*, (select count(*)::int from apps where owner = u.id) as apps, (select count(*)::int from comments where user_id = u.id) as comments from users u order by u.id desc limit 200')))
  if (page === 'review') {
    const of = st => d.q(`select v.*, a.name, a.subtitle, a.description, a.developer, a.category, a.link, a.icon, a.shots, a.version as was, u.shown as owner_shown, u.name as owner_name from versions v join apps a on a.id = v.app left join users u on u.id = a.owner where v.status = $1 order by v.id`, [st])
    return html(s, view.review(x, (await of('pending')).map(v => ({ ...v, ...v.found.page })), await of('approved'), await d.q('select c.id, c.app, c.body, u.shown, count(*)::int as n from reports r join comments c on c.id = r.comment join users u on u.id = c.user_id group by c.id, c.app, c.body, u.shown order by n desc limit 50')))
  }
}
async function post(q, s, path) {
  const what = path.slice(5)
  if (what === 'sync') {
    if (!robot(q)) return json(s, { error: 'no' }, 403)
    const f = JSON.parse(await body(q, 1 << 20))
    if (f.id) { const ok = await apps.kept(num(f.id), word(f.url, 400)); await purge('site', 'queue'); return json(s, { ok }) }
    if (f.release) {
      const id = word(f.release.app, 40), was = await github.of(id), v = await github.visit(id, f.release); if (v) await came(v.user, v.r)
      // one that was not taken never gets to Review: who runs the site is told once why
      else { const x = await github.of(id); if (x?.note && x.note !== was?.note) await push.tellBosses({ title: 'An update from GitHub did not come in', body: `${id}: ${x.note.slice(0, 200)}`, to: `/dashboard/app/${id}/versions` }, 0) }
      return json(s, { ok: true, new: !!v })
    }
    if (f.counts && await apps.counts(f.counts)) await purge('site')
    if (await allow('sweep', 1, 1440)) {
      const used = new Set((await (await open()).q("select url from versions where status in ('pending', 'approved')")).map(v => v.url))
      for (const x of await files.old()) if (!used.has(x)) await files.gone(x)
      await image.sweep(); await game.sweep(); await leonida.sweep()
    }
    return json(s, { ok: true })
  }
  if (what.startsWith('game/')) {
    const act = what.slice(5), p = await game.phone(q)
    if (act.startsWith('leonida/')) {
      if (!p?.user_id) no('Sign in first.', 401)
      const u = { id: p.user_id, name: p.name, shown: p.shown, avatar: p.avatar, admin: p.admin }, at = act.slice(8)
      if (at === 'photo') { const { rings, ...r } = await leonida.keep(u, await body(q, leonida.PHOTO_MOST), Number(new URL(q.url, 'http://x').searchParams.get('car') ?? 0)); await purge(...rings); return json(s, { ok: true, ...r }) }
      let f; try { f = JSON.parse(await body(q, 20 << 10) || '{}') } catch (e) { if (e instanceof No) throw e; no('That is not right.') }
      return link(s, { ...leonida.acts, ...leonida.play }, at, f && typeof f === 'object' ? f : {}, u)
    }
    if (!Object.hasOwn(play, act)) no('There is no such thing.', 404)
    if (!p || p.banned) no('This game is shut out.', 403)
    let f; try { f = JSON.parse(await body(q, 20 << 10) || '{}') } catch (e) { if (e instanceof No) throw e; no('That is not right.') }
    const u = p.user_id ? { id: p.user_id, name: p.name, shown: p.shown, admin: p.admin, trusted: p.trusted } : null
    if (!u && !['code', 'state', 'answer', 'leave'].includes(act)) no('Sign in first.', 401)
    return json(s, { ok: true, ...await play[act](f ?? {}, u, q, p) })
  }
  if (what === 'bot') {
    if (!dlink.fromBot(q.headers['x-vi-key'])) no('no', 403)
    const f = JSON.parse(await body(q, 1 << 16) || '{}')
    return json(s, await dlink.bot(f))
  }
  // only from the site itself
  let from; try { from = new URL(q.headers.origin).host } catch {}
  if (!from || from !== (q.headers['x-forwarded-host'] ?? q.headers.host)) no('That did not come from this site.', 403)
  const u = await auth.who(cookies(q).vi_s)
  if (what === 'image') {
    if (!u) no('Sign in first.', 401)
    await slow(`image ${u.id}`, 200, 1440)
    const b = await body(q, image.MOST)
    if (!image.whole(b) || !image.is(b, ...Object.keys(image.SIZES))) no('That picture cannot be used.')
    return json(s, { ok: true, name: await image.keep(b, u.id) })
  }
  if (what === 'test') {
    if (!u) no('Sign in first.', 401)
    await slow(`test ${u.id}`, 60, 60)
    if (!(await game.phones(u)).length) no('Connect your game first.')
    const r = await game.test(u, new Uint8Array(await body(q, game.TEST)))
    if (r.ok) await purge(...await game.boxes(u.id))
    return json(s, { ok: r.ok, result: { errors: r.errors, warnings: r.warnings } })
  }
  if (!String(q.headers['content-type']).startsWith('application/json')) no('That is not right.', 415)
  let f; try { f = JSON.parse(await body(q, what === 'recheck' ? 400 << 10 : 100 << 10)) } catch (e) { if (e instanceof No) throw e; no('That is not right.') }
  if (!f || typeof f !== 'object') no('That is not right.')
  if (what.startsWith('leonida/')) return link(s, { ...leonida.acts, ...leonida.web }, what.slice(8), f, u ?? no('Sign in first.', 401))
  const act = Object.hasOwn(anyone, what) ? anyone[what] : Object.hasOwn(member, what) ? u ? member[what] : no('Sign in first.', 401) : no('There is no such thing.', 404)
  const { cookie, ...r } = await act(f, u, q)
  json(s, { ok: true, ...r }, 200, cookie !== undefined ? { 'set-cookie': setCookies(cookie) } : {})
}
export async function handle(q, s) {
  const at = new URL(q.url, 'http://x'), path = at.pathname.length > 1 ? at.pathname.replace(/\/$/, '') : '/'
  try {
    if (q.method === 'GET' || q.method === 'HEAD') await get(q, s, path, at.searchParams)
    else if (q.method === 'POST' && path.startsWith('/api/')) await post(q, s, path)
    else json(s, { error: 'no' }, 405)
  } catch (e) {
    if (e instanceof No || leonida.isNo(e)) return json(s, { error: e.message }, e.code)
    console.error(path, e)
    if (path.startsWith('/api/') || path === '/catalog.json') json(s, { error: 'Something went wrong. Try again in a minute.' }, 500)
    else html(s, view.broken(), 500)
  }
}
