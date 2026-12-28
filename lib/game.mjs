// The store in the game. It has a key of its own making (32 bytes, kept on that PC, here only scrambled) and shows a short
// code to connect: typed on /link by somebody, then said yes to in the game. So a code seen in a video is of no use alone.
import { randomInt, randomBytes } from 'node:crypto'
import { open, allow } from './db.mjs'
import * as auth from './auth.mjs'
import * as apps from './apps.mjs'
import { check } from '../tools/check.mjs'
import { face } from './faces.mjs'
import * as files from './files.mjs'
export const TEST = 4 << 20, REVIEW = 100 << 20, AT = '/api/box/'
const SIGNS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const box = kept => auth.sha('box ' + kept).slice(0, 40)
export const plain = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20)
const shown = c => c.slice(0, 4) + '-' + c.slice(4)
export async function phone(q) {
  const t = String(q.headers.authorization ?? '').match(/^Bearer ([0-9a-f]{64})$/)?.[1]
  if (!t) return null
  const token = auth.sha(t), [p] = await (await open()).q('select p.*, u.name, u.shown, u.avatar, u.banned, u.admin, u.trusted from phones p left join users u on u.id = p.user_id where p.token = $1', [token])
  return p?.banned ? { token, user_id: null, banned: true } : p ?? { token, user_id: null, fresh: true }
}
// A new code for this phone, for ten minutes. The database sees to it that no two are the same.
export async function code(p) {
  const d = await open()
  for (let i = 0; i < 5; i++) {
    const c = Array.from({ length: 8 }, () => SIGNS[randomInt(SIGNS.length)]).join('')
    const r = await d.q(`insert into phones (token, code, until) values ($1, $2, now() + interval '10 minutes') on conflict (token) do update set code = excluded.code, until = excluded.until, web = null, want_user = null, want_name = null, yes = false returning code`, [p.token, c]).catch(e => { if (/unique|duplicate/i.test(e.message)) return []; throw e })
    if (r.length) return shown(c)
  }
  throw new Error('no code')
}
// Somebody typed a code on the site. u: who is signed in there. Gives { error }, { ask: 'name' } or { key }.
export async function typed(c, name, u) {
  const d = await open(), [p] = await d.q('select p.*, x.shown, x.admin, x.banned from phones p left join users x on x.id = p.user_id where p.code = $1 and p.until > now()', [plain(c)])
  if (!p || p.banned) return { error: 'That code is not right, or it is older than ten minutes. Ask for a new one in the game.' }
  if (p.web) return { error: 'That code has been used. Ask for a new one in the game.' }
  let user = null, want = null
  if (p.user_id) {
    if (u?.id === p.user_id) return { error: 'This game is connected to your account already.' }
    if (u) return { error: `That game belongs to ${p.shown}. Sign out there or here first.` }
    if (p.admin) return { error: 'This account only opens with its password.' }
  } else if (u) user = u.id
  else {
    if (!name) return { ask: 'name' }
    const bad = auth.badName(name)
    if (bad) return { error: bad, ask: 'name' }
    if ((await d.q('select 1 from users where name = $1', [name.toLowerCase()])).length) return { error: 'That name is taken.', ask: 'name' }
    want = name
  }
  const key = randomBytes(24).toString('base64url')
  const r = await d.q('update phones set web = $2, want_user = $3, want_name = $4, yes = false where token = $1 and web is null returning token', [p.token, auth.sha(key), user, want])
  return r.length ? { key } : { error: 'That code has been used. Ask for a new one in the game.' }
}
// What the game shows while it waits.
export async function state(p) {
  const me = { name: p.name ?? null, shown: p.shown ?? null, trusted: !!p.trusted, face: p.name ? face(p.avatar, p.name) : null, box: box(p.token) }
  if (!p.web || p.yes || !(new Date(p.until) > new Date())) return me
  if (p.user_id) return { ...me, wait: p.shown, how: 'browser' }
  if (p.want_name) return { ...me, wait: p.want_name, how: 'new' }
  const [u] = await (await open()).q('select shown from users where id = $1', [p.want_user])
  return u ? { ...me, wait: u.shown, how: 'connect' } : me
}
export async function answer(p, ok, seen) {
  const d = await open(), s = await state(p)
  if (!s.wait || s.wait !== seen) return { error: 'It is not waiting any more. Ask for a new code.' }
  if (!ok) { await d.q('update phones set code = null, web = null, want_user = null, want_name = null where token = $1', [p.token]); return { ok: true } }
  let id = p.user_id ?? p.want_user, fresh = false
  if (!id) { const r = await auth.create(p.want_name, null); if (!r) return { error: 'That name was taken just now. Choose another on the site.' }; id = r.user.id; fresh = true }
  await d.q('update phones set user_id = $2, yes = true, fresh = $3, code = null, since = now() where token = $1', [p.token, id, fresh])
  return { ok: true }
}
// The browser asks whether the game said yes.
export async function said(key) {
  const d = await open(), [p] = await d.q('select p.*, u.name from phones p left join users u on u.id = p.user_id where p.web = $1', [auth.sha(String(key ?? ''))])
  if (!p) return { error: 'The game said no, or it took too long.' }
  if (!p.yes) return new Date(p.until) > new Date() ? { wait: true } : { error: 'That took too long. Ask for a new code in the game.' }
  // once
  const r = await d.q('update phones set web = null, yes = false, fresh = false where token = $1 and web = $2 returning token', [p.token, p.web])
  if (!r.length) return { error: 'Try again.' }
  let recovery = null
  if (p.fresh) { recovery = auth.code(); await d.q('update users set recovery = $2 where id = $1', [p.user_id, await auth.hash(auth.plain(recovery))]) }
  return { user: { id: p.user_id, name: p.name }, recovery }
}
export const phones = u => open().then(d => d.q('select id, since, last from phones where user_id = $1 order by since', [u.id]))
// ---- an app sent from the site to its maker's own phone
// from: where the zip waits, when it is one to look at before it is approved. A large one is not copied: `data` says where it is.
// from: where the zip is kept. own: its maker sent it, so nobody has looked at it
export async function test(u, bytes, from, own) {
  const r = await check(bytes, from && !own ? { trusted: true } : { trusted: u.trusted, test: true })
  if (!r.ok) return r
  const d = await open(), was = await apps.one(r.id)
  if (was && !apps.may(u, was)) return { ...r, ok: false, errors: [`There is already an app named ${r.id}, by someone else. Give your folder another name.`] }
  await d.many([['delete from tests where user_id = $1 and (app = $2 or id not in (select id from tests where user_id = $1 order by id desc limit 4))', [u.id, r.id]],
    ["insert into tests (user_id, app, name, version, risk, size, sha256, data) values ($1, $2, $3, $4, $5, $6, $7, decode($8, 'hex'))", [u.id, r.id, apps.tidy(r.app.name, 40), r.app.version, r.risk, bytes.length, auth.sha(bytes), Buffer.from(from && bytes.length > TEST ? from : bytes).toString('hex')]]])
  return r
}
export const tests = id => open().then(d => d.q('select id, app, name, version, risk, size, sha256, status, why, created, data is not null as again from tests where user_id = $1 order by id desc', [id]))
// The same zip once more. It gets a new number: the game takes what it has not seen.
export const again = (u, id) => open().then(d => d.q("with was as (delete from tests where id = $1 and user_id = $2 and data is not null returning *) insert into tests (user_id, app, name, version, risk, size, sha256, data) select user_id, app, name, version, risk, size, sha256, data from was returning id", [id, u.id]))
export async function zip(p, id) { const [t] = await (await open()).q("select encode(data, 'base64') as b from tests where id = $1 and user_id = $2 and data is not null", [id, p.user_id]); if (!t) return null; const b = Buffer.from(t.b, 'base64'); if (b.subarray(0, 2).toString() === 'PK') return b; const at = b.toString(); return files.waiting(at) ? at : null }
export const took = (p, id, status, why) => open().then(d => d.q("update tests set status = $3, why = $4 where id = $1 and user_id = $2", [id, p.user_id, status, why]))
export const boxes = id => open().then(d => d.q('select token from phones where user_id = $1', [id])).then(l => l.map(p => 'box-' + box(p.token)))
export async function waiting(b) { // how far the box is: the newest test not taken yet. By the box's name, which only that game knows
  const [r] = await (await open()).q("select coalesce(max(t.id), 0)::int as n from phones p join tests t on t.user_id = p.user_id and t.status = 'sent' where p.box = $1", [b])
  return r?.n ?? 0
}
export const seen = p => open().then(d => d.q("update phones set last = now(), box = $2 where token = $1 and (box is null or last is null or last < now() - interval '1 hour')", [p.token, box(p.token)]))
export async function sweep() { await (await open()).many([["update tests set data = null, status = case when status = 'sent' then 'old' else status end where data is not null and created < now() - interval '2 days'"], ["delete from tests where created < now() - interval '14 days'"], ["delete from phones where user_id is null and until < now() - interval '1 day'"]]) }
export { allow }
