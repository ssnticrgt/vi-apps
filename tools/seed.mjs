// The first apps, from apps/, into an empty database, and the account that runs the site.
// node --env-file=.env.local tools/seed.mjs <file for the recovery code>   What is there already stays as it is.
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { open, migrate } from '../lib/db.mjs'
import { create } from '../lib/auth.mjs'
import { keep } from '../lib/image.mjs'
const read = f => JSON.parse(readFileSync(f, 'utf8'))
export async function seed(pass = null) {
  await migrate()
  const d = await open(), made = await create('santicrgt', pass, { admin: true, trusted: true })
  const [me] = await d.q("select id from users where name = 'santicrgt'"), done = []
  for (const id of readdirSync('apps')) {
    if ((await d.q('select 1 from apps where id = $1', [id])).length) continue
    const at = `apps/${id}/`, a = read(at + 'app.json'), x = read(at + 'entry.json'), pic = f => keep(readFileSync(f)), pics = (l, p) => Promise.all((l ?? []).map(s => pic(p + s)))
    const parts = []
    for (const p of existsSync(at + 'apps') ? readdirSync(at + 'apps').sort() : []) { const o = `${at}apps/${p}/`, j = read(o + 'app.json'); parts.push({ ...j, id: p, icon: await pic(o + 'icon.png'), screenshots: await pics(j.screenshots, o) }) }
    parts.sort((p, q) => p.name.localeCompare(q.name))
    const cover = existsSync(at + 'cover.png') ? await pic(at + 'cover.png') : '', mod = a.mod ? JSON.stringify(a.mod) : null, day = x.added + 'T12:00:00Z'
    await d.many([
      ["insert into apps (id, owner, status, name, subtitle, developer, category, kind, description, link, icon, cover, shots, mod, parts, version, created, updated) values ($1, $2, 'live', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $16)",
        [id, id === 'apple_music_vi' ? me.id : null, a.name, a.subtitle, a.developer, a.category, a.kind ?? 'app', a.description, a.link ?? '', await pic(at + 'icon.png'), cover, JSON.stringify(await pics(a.screenshots, at)), mod, JSON.stringify(parts), a.version, day]],
      ["insert into versions (app, version, notes, status, url, size, sha256, risk, found, created) values ($1, $2, $3, 'live', $4, $5, $6, $7, $8, $9)", [id, a.version, a.whats_new ?? '', x.zip.url, x.zip.size, x.zip.sha256, x.risk, JSON.stringify({ mod: a.mod ?? null, parts }), day]]])
    done.push(id)
  }
  return { code: made?.code, done }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_URL || !process.argv[2]) throw new Error('needs DATABASE_URL and a file')
  const r = await seed()
  if (r.code) writeFileSync(process.argv[2], r.code)
  console.log(r.done, r.code ? 'account made, its code is in the file' : 'the account was there')
}
