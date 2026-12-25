// Once: the apps that came with App Store VI 0.2.0, in the new format. node tools/pack-first.mjs "<App Store VI>/release"
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs'
import { writeZip } from './zip.mjs'
import { check } from './check.mjs'
import { sha, store } from './robot.mjs'
const R = process.argv[2], S = 'scripts/app_store_vi/'
const walk = d => readdirSync(d).flatMap(n => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? walk(p) : [p] })
const under = (from, to, skip = /\.ttf$|\.new$/) => (statSync(`${R}/${from}`).isDirectory() ? walk(`${R}/${from}`) : [`${R}/${from}`]).filter(f => !skip.test(f)).map(f => [to + f.slice(R.length + 1 + from.length), readFileSync(f)])
const app = id => JSON.parse(readFileSync(`${R}/${S}apps/${id}/app.json`, 'utf8'))
function card(id, at, change) {
  const { size_mb, part_of, ...j } = app(id); if (!j.age) delete j.age; if (!j.whats_new) delete j.whats_new
  change?.(j)
  return [[at + 'app.json', new TextEncoder().encode(JSON.stringify(j, null, 2))], ...['icon.png', ...(j.screenshots ?? [])].map(p => [at + p, readFileSync(`${R}/${S}apps/${id}/${p}`)])]
}
const APPS = {
  apple_music_vi: () => [...card('apple_music_vi', ''), ...under('plugins/AppleMusicVI.asi', 'files/plugins/AppleMusicVI.asi'), ...under('plugins/AppleMusicVI', 'files/plugins/AppleMusicVI'),
    ...under('plugins/scripts/spotify_phone', 'files/plugins/scripts/spotify_phone'), ...under('scripts/apple_music_vi', 'files/scripts/apple_music_vi'), ...under('scripts/apple_music_vi_shortcut.luau', 'files/scripts/apple_music_vi_shortcut.luau'), ...under('licenses/AppleMusicVI', 'licenses')],
  revolut: () => [...card('revolut', ''), ...under(S + 'packages/revolut', 'files/scripts')],
  tocai: () => [...card('tocai', '', j => { j.description = j.description.replace('Before the first time, close', 'Before the first time, close') }), ...under(S + 'packages/tocai', 'files/scripts'), ...under('mods/tocai', 'files/mods/tocai'), ...under('licenses/Tocai', 'licenses')],
  vc_network: () => [...card('vc_network', ''), ...under(S + 'packages/vc_network/VODKA', 'files'), ...under('mods/catalog', 'files/mods/catalog'), ...under('mods/pandamart.ini', 'files/mods/pandamart.ini'), ...under('licenses/VC Network', 'licenses'),
    ...readdirSync(`${R}/${S}apps`).filter(id => app(id).part_of === 'vc_network').flatMap(id => card(id, `apps/${id}/`))],
}
mkdirSync('packages', { recursive: true })
for (const [id, make] of Object.entries(APPS)) {
  const files = make().map(([n, b]) => [`${id}/${n}`, new Uint8Array(b)])
  for (const [n, b] of files) if (/Users[\\/]+(MSI|santt)|@gmail/.test(Buffer.from(b).toString('latin1'))) throw new Error('a personal path in ' + n)
  const z = await writeZip(files), r = await check(z, { trusted: true })
  console.log(id, r.app?.version, r.risk, r.files.length, 'files', r.parts.length, 'inside', (z.length / 1048576).toFixed(1), 'MB', r.errors, r.warnings)
  if (!r.ok) process.exit(1)
  const name = `${id}-${r.app.version.replace(/ /g, '-')}.zip`
  writeFileSync(`packages/${name}`, z)
  await store('.', r, z, { owner: null, added: '2026-12-25', included: '0.2.0', zip: null, package: { name, size: z.length, sha256: sha(z) } })
}
