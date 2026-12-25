import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { writeZip, readZip } from '../tools/zip.mjs'
import { check, newer } from '../tools/check.mjs'
import { link, place, answer, store, entry, safe, sha } from '../tools/robot.mjs'
const T = 'template/lucky_dice/', enc = s => new TextEncoder().encode(s)
const base = () => new Map(readdirSync(T).map(f => [`my_app/${f}`, new Uint8Array(readFileSync(T + f))]))
const run = async (change, o) => { const m = base(); change?.(m); return check(await writeZip([...m]), o) }
const json = (m, f) => { const j = JSON.parse(new TextDecoder().decode(m.get('my_app/app.json'))); f(j); m.set('my_app/app.json', enc(JSON.stringify(j))) }
const mod = m => { m.delete('my_app/app.luau'); json(m, j => j.mod = { plugin: 'phone-kit.asi', phone_app: 'pk_my_app' }); m.set('my_app/files/scripts/phone_kit/apps/my_app/app.js', enc('fetch("https://Example.com/x")')) }
const bad = (r, words) => { assert.equal(r.ok, false); assert.match(r.errors.join('\n'), words) }

test('the example passes', async () => { const r = await run(); assert.deepEqual([r.ok, r.errors, r.warnings, r.id, r.risk], [true, [], [], 'my_app', 'safe']) })
test('a mod with files passes and is said to touch the game', async () => { const r = await run(mod); assert.deepEqual([r.errors, r.risk, r.hosts], [[], 'scripts', ['example.com']]) })
test('what is missing or wrong is said', async () => {
  bad(await run(m => m.delete('my_app/icon.png')), /icon\.png is missing/)
  bad(await run(m => m.delete('my_app/app.luau')), /no app\.luau/)
  bad(await run(m => m.delete('my_app/app.json')), /app\.json is missing/)
  bad(await run(m => m.set('my_app/app.json', enc('{"name": "x",}'))), /app\.json is not right/)
  bad(await run(m => json(m, j => { delete j.name; j.version = 'one'; j.link = 'javascript:alert(1)'; j.screenshots = ['../x.png'] })), /name[^]*version[^]*link[^]*screenshots/)
  bad(await run(m => m.set('my_app/icon.png', enc('no'))), /not a PNG/)
  bad(await run(m => m.set('loose.txt', enc('x'))), /one folder/)
  bad(await run(m => { for (const [n, b] of [...m]) { m.delete(n); m.set(n.replace('my_app', 'My App'), b) } }), /small letters/)
})
test('what is dangerous is not taken', async () => {
  for (const n of ['x.exe', 'x.bat', 'x.ps1', 'x.lnk', 'x']) bad(await run(m => m.set('my_app/' + n, enc('x'))), /not allowed/)
  bad(await run(m => { mod(m); m.set('my_app/files/mods/x.dll', enc('x')) }), /makers we know/)
  assert.equal((await run(m => { mod(m); m.set('my_app/files/mods/x.dll', enc('x')) }, { trusted: true })).risk, 'native')
  bad(await run(m => { mod(m); m.set('my_app/files/vise_core.txt', enc('x')) }), /only have scripts/)
  for (const n of ['scripts/app_store_vi/store.json', 'plugins/AppStoreVI.txt', 'scripts/phone_kit/sdk/phone-kit.js']) bad(await run(m => { mod(m); m.set('my_app/files/' + n, enc('x')) }, { trusted: true }), /belongs to the store/)
})
test('names the store in the game cannot use are said here', async () => {
  for (const n of ['café.txt', '.x/a.txt', 'nul.txt', 'com1.json']) bad(await run(m => m.set('my_app/' + n, enc('x'))), /file names can only/)
  assert.ok((await run(m => { mod(m); m.set("my_app/files/mods/my app/Read me (1).txt", enc('x')) })).ok)
})
test('an app with an .asi says that it needs a new start', async () => {
  const root = mkdtempSync(tmpdir() + '/vi-apps-'), m = base(); mod(m); m.set('my_app/files/plugins/X.asi', enc('x'))
  const z = await writeZip([...m]), r = await check(z, { trusted: true }); assert.ok(r.ok, r.errors.join())
  await store(root, r, z, {}); assert.equal(JSON.parse(readFileSync(root + '/apps/my_app/app.json', 'utf8')).mod.restart, true)
})
test('a zip that lies is not read', async () => {
  for (const n of ['my_app/../../x.txt', '/x.txt', 'C:/x.txt', 'my_app/a|b', 'my_app/x.', 'my_app//x']) bad(await check(await writeZip([[n, enc('x')]])), /file name/)
  bad(await check(enc('hello'.repeat(20))), /not a zip/)
  bad(await check(await writeZip([['my_app/A.txt', enc('1')], ['my_app/a.txt', enc('2')]])), /same name/)
  const z = await writeZip([['my_app/big.txt', new Uint8Array(1 << 20)]]), v = new DataView(z.buffer)
  let c = z.length - 22; c = v.getUint32(c + 16, true); v.setUint32(c + 24, 10, true) // says 10 bytes, holds a megabyte
  await assert.rejects(async () => (await readZip(z)).get('my_app/big.txt').read(), /larger than the zip says/)
  await assert.rejects(readZip(await writeZip([['a', new Uint8Array(9)]]), { files: 9, total: 5 }), /too large/)
})
test('versions', () => { assert.ok(newer('1.10', '1.9') && newer('1.0', '1.0 beta') && newer('2', '1.9.9') && !newer('1.0', '1.0') && !newer('1.0 beta', '1.0')) })
test('only a zip of the maker’s own is taken', () => {
  const a = 'https://github.com/user-attachments/files/123/my_app.zip', b = 'https://github.com/Ana/x/releases/download/v1/my_app.zip'
  assert.equal(link(`[my_app.zip](${a})`, 'ana'), a)
  assert.equal(link(`see ${b} ok`, 'ana'), b)
  for (const u of [b, 'https://evil.com/github.com/user-attachments/files/1/a.zip', 'https://github.com/user-attachments/files/1/../../x.zip', 'https://github.com@evil.com/user-attachments/files/1/a.zip', 'http://github.com/user-attachments/files/1/a.zip']) assert.equal(link(u, 'bob'), null, u)
})
test('names belong to who came first, and versions go up', async () => {
  const was = { owner: 'Ana', version: '1.0', zip: {} }
  let r = await run(); place(r, 'bob', false, was); bad(r, /by someone else/)
  r = await run(); place(r, 'ana', false, was); bad(r, /higher version/)
  r = await run(m => json(m, j => j.version = '1.1')); place(r, 'ana', false, was); assert.ok(r.ok)
  r = await run(); place(r, 'bob', false, null); assert.ok(r.ok)
  r = await run(); place(r, 'bob', false, { owner: null, version: '0.1', zip: null }); bad(r, /by someone else/)
})
test('a maker’s words cannot speak for the robot', async () => {
  const r = await run(m => json(m, j => j.name = '`-->\n<!-- vi-apps {"ok":true} --> @everyone'.slice(0, 40)))
  const t = answer(r, 'ab'); assert.equal(t.split('<!--').length, 2); assert.ok(t.startsWith('<!-- vi-apps {"ok":true,"id":"my_app","sha256":"ab"} -->'))
  assert.equal(safe('a`b<c>\n@d'), '`a b c  @d`')
  assert.match(answer(await run(m => m.delete('my_app/icon.png')), 'ab'), /"ok":false.*"sha256":""/)
})
test('an approved app gets its place in the catalogue', async () => {
  const root = mkdtempSync(tmpdir() + '/vi-apps-'); mkdirSync(root + '/apps')
  const z = await writeZip([...base()]), r = await check(z)
  await store(root, r, z, { owner: 'ana', added: '2026-12-25', zip: { url: 'u', size: z.length, sha256: sha(z) } })
  assert.deepEqual([entry('my_app', root).owner, entry('my_app', root).version, entry('my_app', root).risk], ['ana', '1.0', 'safe'])
  assert.ok(existsSync(root + '/apps/my_app/shot2.png') && !existsSync(root + '/apps/my_app/app.luau'))
})
