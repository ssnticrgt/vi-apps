// App Store VI itself: its versions are kept like an app's, under a name no app can have, and it is never in the list of apps.
import { createHash } from 'node:crypto'
import { open } from './db.mjs'
import * as files from './files.mjs'
import { newer } from '../tools/check.mjs'
import { checkStore, ID } from '../tools/storezip.mjs'
import { tidy, versions } from './apps.mjs'
export { ID }
export const latest = async () => (await versions(ID)).reduce((a, v) => !a || newer(v.version, a.version) ? v : a, null)
// What the store in the game reads: it gets a newer one by itself.
export async function offer() { const v = await latest(); return v && { version: v.version, notes: v.notes, url: v.url, size: v.size, sha256: v.sha256 } }
export async function release(f, key) {
  const no = e => ({ ok: false, errors: [e] })
  if (!files.waiting(f.url)) return no('The upload is not there. Try again.')
  let b; try { b = await files.get(f.url, 60 << 20) } catch (e) { await files.gone(f.url); return no(`The zip could not be read: ${e.message}.`) }
  const r = await checkStore(b, key), all = await versions(ID, true)
  if (r.ok) for (const v of all) {
    if (v.status === 'approved') { r.errors.push(`Version ${v.version} is on its way already.`); break }
    if (v.status === 'live' && !newer(r.version, v.version)) { r.errors.push(`Version ${v.version} is out already. This one has to be higher.`); break }
  }
  if (r.errors.length) { await files.gone(f.url); return { ok: false, errors: r.errors } }
  await (await open()).many([
    ["insert into apps (id, status, name, subtitle, developer, category, description, icon) values ($1, 'hidden', 'App Store VI', 'The store itself', 'santicrgt', 'Utilities', '', 'img/logo.png') on conflict do nothing", [ID]],
    ["delete from versions where app = $1 and version = $2 and status <> 'live'", [ID, r.version]],
    ["insert into versions (app, version, notes, status, url, size, sha256, risk, found) values ($1, $2, $3, 'approved', $4, $5, $6, 'native', $7)", [ID, r.version, tidy(f.notes, 800), f.url, b.length, createHash('sha256').update(b).digest('hex'), JSON.stringify({ count: r.count })]]])
  return { ok: true, version: r.version }
}
// Nobody gets it any more. Whoever has it keeps it until there is a higher one.
export async function stop(id) {
  const [v] = await (await open()).q("update versions set status = 'rejected', reason = 'Stopped' where id = $1 and app = $2 and status in ('live', 'approved') returning url", [id, ID])
  if (v) await files.gone(v.url)
  return !!v
}
