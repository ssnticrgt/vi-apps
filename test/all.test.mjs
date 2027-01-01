import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { writeZip, readZip } from '../tools/zip.mjs'
import { check, newer } from '../tools/check.mjs'
import { serve } from '../tools/dev.mjs'
import { youtube } from '../lib/apps.mjs'
import { place, address, split } from '../lib/links.mjs'
import { rich } from '../lib/page.mjs'
import { ours } from '../lib/files.mjs'
import { open } from '../lib/db.mjs'
import * as image from '../lib/image.mjs'
import { sha, create } from '../lib/auth.mjs'
import * as dlink from '../lib/dlink.mjs'
const T = 'template/my_app/', enc = s => new TextEncoder().encode(s)
const base = () => { const m = new Map(readdirSync(T).map(f => [`dice_app/${f}`, new Uint8Array(readFileSync(T + f))])); json(m, j => { j.id = 'dice_app'; j.name = 'Dice' }); return m }
const run = async (change, o) => { const m = base(); change?.(m); return check(await writeZip([...m]), o) }
const json = (m, f) => { const j = JSON.parse(new TextDecoder().decode(m.get('dice_app/app.json'))); f(j); m.set('dice_app/app.json', enc(JSON.stringify(j))) }
const mod = m => { m.delete('dice_app/app.luau'); json(m, j => j.mod = { plugin: 'phone-kit.asi', phone_app: 'pk_dice_app' }); m.set('dice_app/files/scripts/phone_kit/apps/dice_app/app.js', enc('fetch("https://Example.com/x")')) }
const bad = (r, words) => { assert.equal(r.ok, false); assert.match(r.errors.join('\n'), words) }

test('the template is not sent as it is', async () => { bad(await check(await writeZip(readdirSync(T).map(f => [`my_app/${f}`, new Uint8Array(readFileSync(T + f))]))), /still has the template[^]*still “My App”/) })
test('the template, renamed, passes', async () => { const r = await run(); assert.deepEqual([r.ok, r.errors, r.warnings, r.id, r.risk], [true, [], [], 'dice_app', 'safe']) })
test('a mod with files passes and is said to touch the game', async () => { const r = await run(mod); assert.deepEqual([r.errors, r.risk, r.hosts], [[], 'scripts', ['example.com']]) })
test('what is missing or wrong is said', async () => {
  bad(await run(m => m.delete('dice_app/icon.png')), /icon\.png is missing/)
  bad(await run(m => m.delete('dice_app/app.luau')), /no app\.luau/)
  bad(await run(m => m.delete('dice_app/app.json')), /app\.json is missing/)
  bad(await run(m => m.set('dice_app/app.json', enc('{"name": "x",}'))), /app\.json cannot be read/)
  bad(await run(m => json(m, j => { delete j.name; j.version = 'one'; j.link = 'javascript:alert(1)'; j.screenshots = ['../x.png'] })), /name[^]*version/)
  bad(await run(m => json(m, j => { j.restart = 'yes'; delete j.version })), /"restart" is true or false[^]*"version" is missing/)
  bad(await run(m => json(m, j => j.id = 'other_app')), /"id" is “other_app” and the folder is dice_app/)
  // the page is written on the site: what an older zip says of it is used where it can be, and never in the way
  const old = await run(m => { m.set('dice_app/shot1.png', new Uint8Array(readFileSync('template/shot1.png'))); json(m, j => { delete j.id; Object.assign(j, { subtitle: 'Two of them', category: 'Tools', link: 'javascript:alert(1)', description: 7, screenshots: ['shot1.png', '../x.png', 'none.png'] }) }) })
  assert.deepEqual([old.errors, old.app.subtitle, old.app.category, old.app.link, old.app.description, old.app.screenshots], [[], 'Two of them', undefined, undefined, undefined, ['shot1.png']])
  bad(await run(m => { mod(m); json(m, j => j.mod = { list: 'mods/x.txt' }); m.set('dice_app/apps/one/app.json', enc('{"name":"One","version":"1.0","category":"Tools"}')) }), /apps\/one\/app\.json: "category" is “Tools”/)
  assert.ok((await run(m => json(m, j => { delete j.developer; delete j._help; delete j.kind; j.restart = true }))).ok)
  bad(await run(m => m.set('dice_app/icon.png', enc('no'))), /not a PNG/)
  bad(await run(m => m.set('loose.txt', enc('x'))), /one folder/)
  bad(await run(m => { for (const [n, b] of [...m]) { m.delete(n); m.set(n.replace('dice_app', 'My App'), b) } }), /small letters/)
})
test('what is dangerous is not taken', async () => {
  for (const n of ['x.exe', 'x.bat', 'x.ps1', 'x.lnk', 'x']) bad(await run(m => m.set('dice_app/' + n, enc('x'))), /only be in files\//)
  const dll = m => { mod(m); m.set('dice_app/files/mods/x.dll', enc('x')); m.set('dice_app/files/plugins/y.asi', enc('x')) }, r = await run(dll)
  assert.deepEqual([r.ok, r.risk, r.natives], [true, 'native', ['files/mods/x.dll', 'files/plugins/y.asi']]); bad(await run(dll, { test: true }), /cannot be sent to a phone/); assert.ok((await run(dll, { test: true, trusted: true })).ok)
  bad(await run(m => { mod(m); m.set('dice_app/files/scripts/x.dll', enc('x')) }), /go in files\/mods/)
  // what comes inside a library (uBlock, CodeMirror) is no danger
  const lib = await run(m => { mod(m); for (const n of ['README', 'empty', 'codemirror.LICENSE', 'LICENSE-APACHE-2.0', 'LICENSE.MIT', 'noop.mp4', 'noop.xml']) m.set('dice_app/files/scripts/lib/' + n, enc('x')) }); assert.deepEqual([lib.errors, lib.risk], [[], 'native'])
  // programs wait for a person, who sees each by name; nobody sees a test first
  for (const n of ['LICENSE.exe', 'a.LICENSE.bat', 'README.cmd', 'x.exe', 'x.jar']) { const p = m => { mod(m); m.set('dice_app/files/scripts/' + n, enc('x')) }, r = await run(p); assert.deepEqual([r.errors, r.risk, r.natives], [[], 'native', ['files/scripts/' + n]]); bad(await run(p, { test: true }), /cannot be sent to a phone/) }
  assert.equal((await run(m => { mod(m); m.set('dice_app/files/mods/x.dll', enc('x')) }, { trusted: true })).risk, 'native')
  bad(await run(m => { mod(m); m.set('dice_app/files/vise_core.txt', enc('x')) }), /only have scripts/)
  for (const n of ['scripts/app_store_vi/store.json', 'plugins/AppStoreVI.txt', 'scripts/phone_kit/sdk/phone-kit.js']) bad(await run(m => { mod(m); m.set('dice_app/files/' + n, enc('x')) }, { trusted: true }), /belongs to the store/)
})
test('names the store in the game cannot use are said here', async () => {
  for (const n of ['café.txt', '.x/a.txt', 'nul.txt', 'com1.json']) bad(await run(m => m.set('dice_app/' + n, enc('x'))), /file names can only/)
  assert.ok((await run(m => { mod(m); m.set("dice_app/files/mods/my app/Read me (1).txt", enc('x')) })).ok)
})
test('a zip that lies is not read', async () => {
  for (const n of ['dice_app/../../x.txt', '/x.txt', 'C:/x.txt', 'dice_app/a|b', 'dice_app/x.', 'dice_app//x']) bad(await check(await writeZip([[n, enc('x')]])), /file name/)
  bad(await check(enc('hello'.repeat(20))), /not a zip/)
  bad(await check(await writeZip([['dice_app/A.txt', enc('1')], ['dice_app/a.txt', enc('2')]])), /same name/)
  const z = await writeZip([['dice_app/big.txt', new Uint8Array(1 << 20)]]), v = new DataView(z.buffer)
  let c = z.length - 22; c = v.getUint32(c + 16, true); v.setUint32(c + 24, 10, true) // says 10 bytes, holds a megabyte
  await assert.rejects(async () => (await readZip(z)).get('dice_app/big.txt').read(), /larger than the zip says/)
  await assert.rejects(readZip(await writeZip([['a', new Uint8Array(9)]]), { files: 9, total: 5 }), /too large/)
})
test('versions', () => { assert.ok(newer('1.10', '1.9') && newer('1.0', '1.0 beta') && newer('2', '1.9.9') && !newer('1.0', '1.0') && !newer('1.0 beta', '1.0')) })
test('only YouTube videos', () => {
  for (const u of ['https://youtu.be/dQw4w9WgXcQ?t=3', 'https://www.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ']) assert.equal(youtube(u), 'dQw4w9WgXcQ')
  for (const u of ['https://evil.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)']) assert.equal(youtube(u), null)
})

test('links lead where they say', () => {
  assert.equal(place('tiktok', '@ana.b'), 'https://tiktok.com/@ana.b'); assert.equal(place('discord', 'discord.gg/abc'), 'https://discord.gg/abc'); assert.equal(place('x', 'https://www.twitter.com/ana?s=20'), 'https://www.twitter.com/ana'); assert.equal(place('website', 'ana.dev'), 'https://ana.dev/'); assert.equal(place('github', ''), '')
  for (const [k, u] of [['discord', 'https://evil.com/discord.gg'], ['discord', 'https://discord.gg.evil.com/a'], ['instagram', 'https://instagram.com@evil.com/a'], ['website', 'javascript:alert(1)'], ['website', 'ftp://ana.dev'], ['website', 'data:text/html,x'], ['website', 'https://127.0.0.1/'], ['website', 'https://localhost/'], ['constructor', 'x.com']]) assert.equal(place(k, u), null, u)
  for (const u of ['https://a.com:8080/', 'https://a:b@c.com/', 'http://a.com/', 'https://1.1.1.1/']) assert.equal(address(u), null, u)
  const h = rich('see (https://ana.dev/x?a=1&b=2), javascript:alert(1) http://a.com https://ana.dev/"onmouseover="x <b>'); assert.equal(h.match(/<a /g).length, 2); assert.ok(h.includes('href="https://ana.dev/x?a=1&#38;b=2"') && h.includes('nofollow ugc noopener') && !/<b>|"onmouse/.test(h))
  assert.equal(split('https://u@evil.com/ hi').filter(x => x[1]).length, 0)
  const id = 'abc123'; assert.ok(ours(`https://${id}.public.blob.vercel-storage.com/waiting/x-1.zip`, id)); for (const u of ['https://other.public.blob.vercel-storage.com/waiting/x.zip', `https://${id}.public.blob.vercel-storage.com/waiting/../x.zip`, `https://${id}.public.blob.vercel-storage.com/x.zip`]) assert.ok(!ours(u, id)); assert.ok(!ours('https://.public.blob.vercel-storage.com/waiting/x.zip', ''))
})
test('a zip can be changed in part', async () => {
  const a = await readZip(await writeZip([...base()])), b = await readZip(await writeZip([...a].map(([n, f]) => [n, n.endsWith('app.json') ? enc('{}') : f])))
  assert.deepEqual([...b.keys()], [...a.keys()]); assert.equal(new TextDecoder().decode(await b.get('dice_app/app.json').read()), '{}'); assert.deepEqual(await b.get('dice_app/tile.png').read(), await a.get('dice_app/tile.png').read())
})

// ---- the site itself, with a database in memory
const { server, at } = await serve()
test.after(() => { server.close(); server.closeAllConnections() })
const person = () => {
  let cookie = ''
  const p = async (what, data, { origin = at, type = 'application/json', raw } = {}) => {
    const r = await fetch(`${at}/api/${what}`, { method: 'POST', headers: { origin, 'content-type': type, cookie }, body: raw ?? JSON.stringify(data ?? {}) })
    if (r.headers.getSetCookie().length) cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
    return { ...{ code: r.status }, ...await r.json() }
  }
  p.see = async path => { const r = await fetch(at + path, { headers: { cookie }, redirect: 'manual' }); return { code: r.status, head: r.headers, text: await r.text() } }
  return p
}
const ICON = `apps/i/${sha(readFileSync(T + 'icon.png')).slice(0, 40)}.png`, PAGE = { name: 'Dice', subtitle: 'Two of them', category: 'Games', kind: 'game', description: 'Throw two dice on the phone.', icon: ICON, cover: '', shots: '[]' }
const upload = async (p, change, notes, more = { page: PAGE }) => { const t = await p('ticket'), m = base(); change?.(m); const { url } = await fetch(at + t.put, { method: 'POST', body: await writeZip([...m]) }).then(r => r.json()); return p('submit', { url, notes, ...more }) }
const robot = b => fetch(at + '/api/sync', { method: b ? 'POST' : 'GET', headers: { authorization: 'Bearer dev' }, body: b && JSON.stringify(b) }).then(r => r.json())
const boss = person(), ana = person(), bob = person(), nobody = person()
let code
test('accounts', async () => {
  assert.equal((await boss('login', { name: 'Santicrgt', pass: 'password-of-dev' })).to, '/')
  for (const [n, p, w] of [['a', 'long enough', /3 to 20/], ['admin', 'long enough', /not available/], ['ana', 'short', /8 characters/], ['ana', '12345678', /easy/], ['santicrgt', 'long enough', /taken/], ['<b>x</b>', 'long enough', /3 to 20/]]) assert.match((await ana('join', { name: n, pass: p })).error, w)
  const r = await ana('join', { name: 'Ana', pass: 'long enough' }); code = r.code; assert.match(code, /^([A-Z0-9]{5}-){3}[A-Z0-9]{5}$/)
  assert.ok((await bob('join', { name: 'bob', pass: 'long enough' })).ok)
  assert.equal((await nobody('login', { name: 'ana', pass: 'wrong wrong' })).code, 403)
  assert.equal((await nobody('login', { name: 'ana', pass: 'long enough', next: '//evil.com' })).to, '/')
  await nobody('logout'); assert.equal(JSON.parse((await nobody.see('/api/me')).text).name, null)
  const all = JSON.stringify(await (await open()).q('select * from users')) + JSON.stringify(await (await open()).q('select * from sessions'))
  assert.ok(!all.includes('long enough') && !all.includes(code))
})
test('only from the site, only when signed in, only what exists', async () => {
  assert.equal((await ana('about', { about: 'x' }, { origin: 'https://evil.com' })).code, 403)
  assert.equal((await ana('about', { about: 'x' }, { type: 'text/plain' })).code, 415)
  assert.equal((await nobody('comment', { app: 'tocai', body: 'hello' })).code, 401)
  for (const w of ['constructor', '__proto__', 'nope']) assert.equal((await ana(w)).code, 404)
  for (const [w, d] of [['approve', { id: 1 }], ['reject', { id: 1 }], ['give', { app: 'tocai', to: 'ana' }], ['person', { name: 'bob', what: 'ban' }], ['edit', { app: 'tocai' }], ['notes', { id: 1 }], ['hide', { app: 'tocai', hide: '1' }]]) assert.equal((await ana(w, d)).code, 403, w)
  assert.equal((await ana.see('/dashboard/review')).code, 404); assert.equal((await ana.see('/dashboard/app/apple_music_vi/page')).code, 404); assert.equal((await boss.see('/dashboard/app/apple_music_vi/page')).code, 200)
  assert.equal((await nobody.see('/account')).code, 303); assert.equal((await fetch(at + '/api/sync')).status, 403)
})
test('stars and comments', async () => {
  assert.match((await boss('star', { app: 'apple_music_vi', n: 5 })).error, /your own/)
  await ana('star', { app: 'apple_music_vi', n: 5 }); await bob('star', { app: 'apple_music_vi', n: 2 }); await bob('star', { app: 'apple_music_vi', n: 4 })
  assert.ok((await ana('star', { app: 'apple_music_vi', n: 9 })).error)
  const c = await ana('comment', { app: 'apple_music_vi', body: '<script>alert(1)</script> nice\u202e\n\n\n\nreally' }), id = Number(c.at.slice(1))
  assert.ok((await boss('comment', { app: 'apple_music_vi', body: 'Thank you!', parent: id })).ok)
  assert.match((await bob('comment', { app: 'tocai', body: 'x y', parent: id })).error, /gone/)
  const t = (await nobody.see('/app/apple_music_vi')).text
  assert.ok(!t.includes('<script>alert') && !t.includes('\u202e') && t.includes('4.5') && t.includes('2 comments') && t.includes('Maker'))
  assert.equal((await bob('uncomment', { id })).code, 403)
  await bob('report', { id }); await bob('report', { id }); assert.match((await boss.see('/dashboard/review')).text, /1 reported comment</)
  await ana('uncomment', { id }); assert.ok((await nobody.see('/app/apple_music_vi')).text.includes('0 comments'))
  let last; for (let i = 0; i < 8; i++) last = await bob('comment', { app: 'tocai', body: 'again ' + i }); assert.equal(last.code, 429)
})
test('an app from its maker to the game, and its next version', async () => {
  assert.ok((await upload(ana, m => m.delete('dice_app/icon.png'))).result.errors[0].includes('icon.png'))
  assert.ok((await ana('submit', { url: 'https://evil.com/x.zip' })).result.errors.length)
  assert.ok((await upload(ana, m => { mod(m); m.set('dice_app/files/scripts/x.dll', enc('x')) })).result.errors.length)
  assert.match((await upload(ana, null, '', {})).result.errors.join(), /Subtitle is empty[^]*description is too short[^]*Choose a kind/)
  assert.equal((await upload(ana, null, 'The first one')).ok, true)
  assert.match((await upload(ana, m => json(m, j => j.version = '1.1'))).result.errors[0], /still waiting/)
  assert.match((await upload(bob)).result.errors[0], /someone else/)
  const has = async () => (await fetch(at + '/catalog.json').then(r => r.json())).apps.find(a => a.id === 'dice_app')
  assert.equal(await has(), undefined); assert.equal((await nobody.see('/app/dice_app')).code, 404)
  const id = Number((await boss.see('/dashboard/review')).text.match(/name="id" value="(\d+)"/)[1])
  assert.ok((await boss('approve', { id })).ok); assert.ok((await boss('approve', { id })).error)
  const [v] = await robot(); assert.equal(v.app, 'dice_app')
  assert.equal((await robot({ id, url: 'https://evil.com/dice_app.zip' })).ok, false)
  const url = 'https://github.com/ssnticrgt/vi-apps/releases/download/dice_app-1.0/dice_app-1.0.zip'
  assert.equal((await robot({ id, url })).ok, true); await robot({ counts: { 'dice_app-1.0.zip': 1234, 'x': 5 } })
  const a = await has(); assert.deepEqual([a.version, a.zip.url, a.zip.sha256, a.whats_new, a.downloads, a.developer], ['1.0', url, v.sha256, 'The first one', 1234, 'Ana'])
  assert.equal((await fetch(`${at}/${a.icon}`)).headers.get('content-type'), 'image/png')
  assert.match((await upload(ana)).result.errors[0], /higher version/)
  assert.equal((await upload(ana, m => json(m, j => j.version = '1.1'), '', {})).ok, true); assert.equal((await has()).version, '1.0')
  const two = Number((await boss.see('/dashboard/review')).text.match(/name="id" value="(\d+)"/)[1])
  await boss('reject', { id: two, reason: 'It does not start' }); assert.match((await ana.see('/dashboard/apps')).text, /It does not start/)
})
test('a maker changes the page', async () => {
  assert.ok((await ana('image', null, { type: 'image/png', raw: Buffer.concat([readFileSync(T + 'icon.png'), enc('<script>')]) })).error, 'something after the picture')
  const icon = readFileSync(T + 'icon.png'), up = b => ana('image', null, { type: 'image/png', raw: b })
  const n = (await up(icon)).name; assert.ok((await up(enc('no picture'))).error)
  const f = { app: 'dice_app', name: 'My "App"', subtitle: 'Now better', description: 'A description that is long enough.', category: 'Games', kind: 'game', icon: n, cover: '', shots: '[]', videos: 'https://youtu.be/dQw4w9WgXcQ', link: '' }
  assert.ok((await ana('edit', f)).ok); assert.equal((await bob('edit', f)).code, 403)
  for (const x of [{ icon: '../../x.png' }, { cover: n }, { shots: `["apps/i/${'0'.repeat(40)}.png"]` }, { videos: 'https://evil.com' }, { link: 'javascript:alert(1)' }, { name: '' }, { category: 'Nonsense' }]) assert.ok((await ana('edit', { ...f, ...x })).error, JSON.stringify(x))
  // a screenshot of the whole game is wide, and its name says so; a wide one is no banner
  const blank = (w, h) => { const b = Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(17), Buffer.from('000000017445587400000000000000000049454e44ae426082', 'hex')]); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b }
  const wide = (await up(blank(768, 432))).name, tall = (await up(blank(384, 768))).name, cover = (await up(blank(880, 496))).name; assert.match(wide, /^apps\/i\/[0-9a-f]{40}w\.png$/); assert.match(tall + cover, /^apps\/i\/[0-9a-f]{40}\.pngapps\/i\/[0-9a-f]{40}\.png$/); assert.ok((await up(blank(500, 500))).error)
  assert.equal((await fetch(`${at}/${wide}`)).status, 200); assert.ok((await ana('edit', { ...f, cover: wide })).error); assert.ok((await ana('edit', { ...f, shots: JSON.stringify([cover]) })).error)
  assert.ok((await ana('edit', { ...f, cover, shots: JSON.stringify([wide, tall]) })).ok); const w = (await fetch(at + '/catalog.json').then(r => r.json())).apps.find(a => a.id === 'dice_app'); assert.deepEqual([w.screenshots, w.cover], [[wide, tall], cover]); assert.match((await nobody.see('/app/dice_app')).text, /width="768" height="432"/)
  assert.ok((await ana('edit', f)).ok)
  const t = (await nobody.see('/app/dice_app')).text; assert.ok(t.includes('Now better') && t.includes('My &#34;App&#34;') && t.includes('dQw4w9WgXcQ'))
  await boss('hide', { app: 'dice_app', hide: '1' }); assert.equal((await nobody.see('/app/dice_app')).code, 404); assert.equal((await ana('hide', { app: 'dice_app', hide: '' })).code, 403)
  await boss('hide', { app: 'dice_app', hide: '' }); await ana('hide', { app: 'dice_app', hide: '1' }); assert.ok((await ana('hide', { app: 'dice_app', hide: '' })).ok)
})
test('an update brings its page along, and nothing changes before it is approved', async () => {
  const has = async () => (await fetch(at + '/catalog.json').then(r => r.json())).apps.find(a => a.id === 'dice_app'), id = async () => Number((await boss.see('/dashboard/review')).text.match(/name="id" value="(\d+)"/)[1])
  const k = await ana('known', { id: 'dice_app' }); assert.deepEqual([k.app.name, k.app.developer, k.live, k.waits], ['My "App"', '', '1.0', null]); assert.equal((await bob('known', { id: 'dice_app' })).taken, true); assert.equal((await ana('known', { id: 'nothing_yet' })).app, null)
  const icon = `apps/i/${sha(readFileSync(T + 'icon.png')).slice(0, 40)}.png`, page = { ...k.app, name: 'Dice Two', category: 'Casino', icon }, up = (v, more) => upload(ana, m => json(m, j => { j.version = v; j.restart = true }), '', { page, base: { name: 'Dice', junk: 'x' }, ...more })
  for (const p of [{ name: '' }, { category: 'Tools' }, { developer: 'Santicrgt' }, { icon: `apps/i/${'0'.repeat(40)}.png` }, { shots: '[{}]' }, { link: 'https://a@b.com' }]) assert.ok((await up('1.1', { page: { ...page, ...p } })).result.errors.length, JSON.stringify(p))
  assert.ok((await up('1.1')).ok); assert.equal((await has()).name, 'My "App"'); assert.equal((await ana('known', { id: 'dice_app' })).waits, '1.1'); assert.match((await boss.see('/dashboard/review')).text, /Dice Two[^]*start again/)
  // a change to the page meanwhile is not lost
  assert.ok((await ana('edit', { app: 'dice_app', ...k.app, subtitle: 'Said later' })).ok)
  const v = await id(); await boss('approve', { id: v }); assert.ok((await robot({ id: v, url: 'https://github.com/ssnticrgt/vi-apps/releases/download/dice_app-1.1/dice_app-1.1.zip' })).ok)
  const a = await has(); assert.deepEqual([a.name, a.category, a.subtitle, a.restart, a.maker, a.developer, a.version], ['Dice Two', 'Casino', 'Said later', true, 'ana', 'Ana', '1.1']); assert.equal((await ana('known', { id: 'dice_app' })).base.name, 'Dice')
})
test('links on a page and in comments', async () => {
  assert.ok((await ana('about', { about: 'Hi', link_discord: 'discord.gg/abc', link_x: '@ana' })).said); assert.match((await ana('about', { link_discord: 'https://evil.com/x' })).error, /Discord/); assert.match((await ana('about', { link_website: 'javascript:alert(1)' })).error, /Website/)
  const t = (await nobody.see('/u/ana')).text; assert.ok(t.includes('href="https://discord.gg/abc"') && t.includes('href="https://x.com/ana"') && t.includes('nofollow'))
  const m = await fetch(at + '/api/maker/ana.json').then(r => r.json()); assert.deepEqual([m.shown, m.links[0], m.apps], ['Ana', { label: 'Discord', url: 'https://discord.gg/abc' }, ['dice_app']]); assert.ok(!JSON.stringify(m).includes('pass')); assert.equal((await fetch(at + '/api/maker/nobody_here.json')).status, 404)
  const c = await ana('comment', { app: 'apple_music_vi', body: 'Look: https://ana.dev/a' }); assert.ok((await nobody.see('/app/apple_music_vi')).text.includes('<a href="https://ana.dev/a" target="_blank" rel="nofollow ugc noopener noreferrer">')); await ana('uncomment', { id: Number(c.at.slice(1)) })
  assert.match((await ana('comment', { app: 'apple_music_vi', body: 'https://a.co/1 https://a.co/2 https://a.co/3 https://a.co/4' })).error, /3 links/)
})
test('the catalogue has all that the store in the game reads', async () => {
  const c = await fetch(at + '/catalog.json').then(r => r.json()); assert.equal(c.format, 1)
  for (const id of readdirSync('apps')) {
    const was = JSON.parse(readFileSync(`apps/${id}/app.json`, 'utf8')), x = JSON.parse(readFileSync(`apps/${id}/entry.json`, 'utf8')), a = c.apps.find(a => a.id === id)
    for (const k of ['name', 'subtitle', 'developer', 'category', 'version', 'description', 'whats_new', 'link']) assert.equal(a[k], was[k], id + k)
    assert.deepEqual([a.mod, a.zip, a.risk], [was.mod, x.zip, x.risk])
    for (const p of [a.icon, ...a.screenshots, ...(a.apps ?? []).flatMap(q => [q.icon, ...q.screenshots])]) assert.equal((await fetch(`${at}/${p}`)).status, 200, p)
  }
})
test('a lost password, and leaving', async () => {
  assert.equal((await nobody('recover', { name: 'ana', code: 'WRONG', pass: 'another one' })).code, 403)
  const r = await nobody('recover', { name: 'ana', code: code.toLowerCase(), pass: 'another one' }); assert.ok(r.ok && r.code !== code)
  assert.equal((await ana.see('/account')).code, 303); assert.equal((await ana('recover', { name: 'ana', code, pass: 'another one' })).code, 403)
  assert.ok((await ana('login', { name: 'ana', pass: 'another one' })).ok); assert.equal((await ana('leave', { pass: 'wrong wrong' })).code, 403)
  assert.ok((await ana('leave', { pass: 'another one' })).ok); assert.equal((await nobody.see('/app/dice_app')).code, 200); assert.equal((await nobody.see('/u/ana')).code, 404)
  await boss('person', { name: 'bob', what: 'ban' }); assert.equal((await bob('about', { about: 'x' })).code, 401)
})
const game = (key = '') => { const h = { authorization: 'Bearer ' + (key || sha(String(Math.random())) ) }; const g = (w, d) => fetch(`${at}/api/game/${w}`, { method: 'POST', headers: h, body: JSON.stringify(d ?? {}) }).then(async r => ({ status: r.status, ...await r.json() })); g.zip = id => fetch(`${at}/api/game/zip/${id}`, { headers: h }); return g }
test('a game makes an account, and nobody gets in with its code alone', async () => {
  const g = game(), web = person(), other = person()
  assert.equal((await g('comment', { app: 'tocai', body: 'hi' })).status, 401); assert.equal((await fetch(at + '/api/game/state', { method: 'POST', body: '{}' })).status, 403)
  const { code: c } = await g('code'); assert.match(c, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/); assert.equal((await g('state')).wait, undefined)
  assert.match((await web('link', { code: 'AAAA-AAAA' })).error, /not right/)
  assert.equal((await web('link', { code: c.toLowerCase() })).ask, 'name'); assert.match((await web('link', { code: c, name: 'santicrgt' })).wrong, /taken/)
  const { key } = await web('link', { code: c, name: 'Carla' }); assert.ok(key)
  assert.match((await other('link', { code: c, name: 'thief' })).error, /used/)
  assert.equal((await web('linked', { key })).wait, true); assert.equal((await web.see('/account')).code, 303)
  const s = await g('state'); assert.deepEqual([s.wait, s.how], ['Carla', 'new'])
  assert.equal((await g('answer', { yes: true, who: 'Someone' })).status, 400); assert.ok((await g('answer', { yes: true, who: 'Carla' })).ok)
  const done = await web('linked', { key }); assert.ok(done.code); assert.equal((await web('linked', { key })).code, 400); assert.equal((await web.see('/account')).code, 200)
  assert.ok((await web('password', { pass: 'a new password' })).said); assert.equal((await web('password', { pass: 'another password' })).code, 403)
  // rating from the phone; comments are only written on the site
  assert.ok((await g('star', { app: 'tocai', n: 4 })).ok); assert.equal((await g('me', { app: 'tocai' })).star, 4)
  assert.equal((await g('comment', { app: 'tocai', body: 'From the phone' })).status, 403); await web('comment', { app: 'tocai', body: 'From the site' })
  const a = await fetch(at + '/api/app/tocai.json').then(r => r.json()); assert.deepEqual([a.stars, a.votes, a.comments[0].body, a.comments[0].by, a.versions[0].version], [4, 1, 'From the site', 'Carla', '1.1.0'])
  // a browser comes in with the game; saying no leaves it out
  let x = await g('code'), k = await other('link', { code: x.code }); assert.equal((await g('state')).how, 'browser'); await g('answer', { yes: false, who: 'Carla' }); assert.ok((await other('linked', { key: k.key })).error)
  x = await g('code'); k = await other('link', { code: x.code }); await g('answer', { yes: true, who: 'Carla' }); assert.equal((await other('linked', { key: k.key })).to, '/account'); assert.equal(JSON.parse((await other.see('/api/me')).text).name, 'carla')
  // the one who runs the site needs the password
  const b = game(), y = await b('code'), bk = await boss('link', { code: y.code }); assert.equal((await b('state')).how, 'connect'); await b('answer', { yes: true, who: 'santicrgt' }); assert.ok((await boss('linked', { key: bk.key })).ok)
  assert.match((await person()('link', { code: (await b('code')).code })).error, /password/)
  // an app for the maker's own phone
  const send = async (p, m) => p('test', null, { type: 'application/zip', raw: await writeZip([...m]) }), box = (await g('state')).box, n = () => fetch(`${at}/api/box/${box}`).then(r => r.json()).then(r => r.n)
  assert.equal(await n(), 0); const tpl = new Map(readdirSync(T).map(f => [`my_app/${f}`, new Uint8Array(readFileSync(T + f))]))
  assert.ok((await send(web, tpl)).ok, 'the template as it is may be tried'); const t = (await g('tests')).tests[0]; assert.equal(await n(), t.id); assert.deepEqual([t.app, t.risk], ['my_app', 'safe'])
  const z = new Uint8Array(await (await g.zip(t.id)).arrayBuffer()); assert.equal(sha(z), t.sha256); assert.equal((await b.zip(t.id)).status, 404)
  await g('took', { id: t.id, status: 'failed', why: 'line 3' }); assert.equal((await web('tests')).tests[0].why, 'line 3'); assert.equal(await n(), 0)
  assert.equal((await send(web, new Map([['x.txt', enc('x')]]))).ok, false); assert.ok((await send(boss, tpl)).ok); assert.equal((await g('tests')).tests.length, 0)
  assert.equal((await g('leave')).ok, true); assert.equal((await g('star', { app: 'tocai', n: 1 })).status, 401)
})
test('the dashboard: only one’s own, and what happens on the phone shows up', async () => {
  const dana = person(), eve = person(), g = game()
  await dana('join', { name: 'Dana', pass: 'long enough' }); await eve('join', { name: 'Eve_1', pass: 'long enough' })
  assert.equal((await dana.see('/dashboard')).code, 308); assert.ok(!(await dana.see('/dashboard/apps')).text.includes('Overview'))
  for (const p of ['/apps', '/comments', '/test', '/new']) { assert.equal((await person().see('/dashboard' + p)).code, 303); assert.equal((await dana.see('/dashboard' + p)).code, 200, p) }
  for (const p of ['/review', '/people']) { assert.equal((await dana.see('/dashboard' + p)).code, 404); assert.equal((await boss.see('/dashboard' + p)).code, 200) }
  for (const p of ['', '/page', '/versions', '/comments', '/settings']) { assert.equal((await dana.see('/dashboard/app/apple_music_vi' + p)).code, 404); assert.equal((await boss.see('/dashboard/app/apple_music_vi' + p)).code, 200, p) }
  assert.equal((await dana.see('/test')).head.get('location'), '/dashboard/test'); assert.equal((await dana.see('/edit/tocai')).head.get('location'), '/dashboard/app/tocai/page')
  // one of the pictures, and no other
  assert.equal((await dana('about', { about: 'Hi', avatar: '../x' })).code, 400); assert.ok((await dana('about', { about: 'Hi', avatar: 'cat' })).again)
  assert.equal(JSON.parse((await dana.see('/api/me')).text).face, 'cat'); assert.ok((await nobody.see('/u/dana')).text.includes('/img/a/cat.svg'))
  await dana('comment', { app: 'apple_music_vi', body: 'Is there a queue?' }); assert.ok((await boss.see('/dashboard/comments')).text.includes('Is there a queue?')); assert.ok(!(await dana.see('/dashboard/comments')).text.includes('Is there a queue?'))
  assert.equal((await fetch(at + '/api/app/apple_music_vi.json').then(r => r.json())).comments[0].face, 'cat')
  // a test app that is taken off the phone, and sent once more
  const { code: c } = await g('code'); await dana('link', { code: c }); await g('answer', { yes: true, who: 'Dana' })
  await dana('test', null, { type: 'application/zip', raw: await writeZip(readdirSync(T).map(f => [`my_app/${f}`, new Uint8Array(readFileSync(T + f))])) })
  const { id } = (await dana('tests')).tests[0]; await g('took', { id, status: 'here' }); await g('took', { id, status: 'gone' })
  const t = (await dana('tests')).tests[0]; assert.deepEqual([t.status, t.again], ['gone', true]); assert.equal((await eve('retest', { id })).code, 400)
  assert.ok((await dana('retest', { id })).ok); const n = (await g('tests')).tests[0]; assert.ok(n.id > id && n.app === 'my_app'); assert.equal((await g.zip(n.id)).status, 200)
  // downloads day by day
  const d = await open(); await d.q("delete from days"); await d.q("insert into days (app, day, n) values ('tocai', current_date - 3, 10), ('tocai', current_date - 1, 25)")
  const { daily } = await import('../lib/apps.mjs'), y = await daily(['tocai']); assert.equal(y.days.length, 30); assert.equal(y.days.reduce((n, d) => n + d.n, 0), 15); assert.equal(y.days.at(-2).n, 15)
  // whoever leaves takes what was not in the store along
  assert.ok((await upload(eve, m => { for (const [k, v] of [...m]) { m.delete(k); m.set(k.replace(/^[^/]+/, 'eve_app'), k.endsWith('app.json') ? enc('{"id":"eve_app","name":"Eve","version":"1.0"}') : v) } })).ok); assert.ok((await boss.see('/dashboard/review')).text.includes('eve_1'))
  const r = await boss('person', { name: 'eve_1', what: 'code' }); assert.ok(r.code); assert.ok((await person()('recover', { name: 'eve_1', code: r.code, pass: 'something new' })).ok)
  await eve('login', { name: 'eve_1', pass: 'something new' }); assert.ok((await eve('leave', { pass: 'something new' })).ok); assert.equal((await d.q("select 1 from apps where id = 'eve_app'")).length, 0)
})
test('the store itself: only signed, only from who runs the site, and then everyone gets it', async () => {
  const { generateKeyPairSync, sign, createHash } = await import('node:crypto'), { checkStore } = await import('../tools/storezip.mjs'), store = await import('../lib/release.mjs')
  const k = generateKeyPairSync('ec', { namedCurve: 'P-256' }), { x, y } = k.publicKey.export({ format: 'jwk' }), pub = Buffer.concat([x, y].map(v => Buffer.from(v, 'base64url'))).toString('hex')
  const make = (version, more = []) => { const asi = enc('asi ' + version), l = Buffer.from(JSON.stringify({ version, files: { 'plugins/AppStoreVI.asi': createHash('sha256').update(asi).digest('hex') } })); return writeZip([['plugins/AppStoreVI.asi', asi], ['INSTALL.txt', enc('x')], ['AppStoreVI/update.json', new Uint8Array(l)], ['AppStoreVI/update.sig', enc(sign('sha256', l, { key: k.privateKey, dsaEncoding: 'ieee-p1363' }).toString('hex'))], ...more].filter(([n], i, a) => a.findLastIndex(z => z[0] === n) === i)) }
  assert.equal((await checkStore(await make('1.0'), pub)).version, '1.0')
  assert.match((await checkStore(await make('1.0'))).errors[0], /signature/); assert.match((await checkStore(await make('1.0', [['plugins/AppStoreVI.asi', enc('evil')]]), pub)).errors[0], /not the file that was signed/); assert.match((await checkStore(await writeZip([...base()]))).errors[0], /not a zip of App Store VI/)
  const boss = person(); assert.equal((await boss('login', { name: 'santicrgt', pass: 'password-of-dev' })).ok, true)
  const eve = person(); assert.ok((await eve('join', { name: 'eve_two', pass: 'long enough' })).ok)
  const cat = () => fetch(at + '/catalog.json').then(r => r.json()), up = async z => { const t = await boss('ticket'); return (await fetch(at + t.put, { method: 'POST', body: z }).then(r => r.json())).url }
  assert.match((await nobody.see('/download')).text, /comes out soon/); assert.equal((await cat()).store, undefined)
  assert.equal((await eve('release', { url: await up(await make('1.0')) })).code, 403); assert.equal((await eve.see('/dashboard/store')).code, 404)
  assert.match((await boss('release', { url: await up(await make('1.0')) })).error, /signature/, 'not with another key')
  assert.equal((await boss.see('/dashboard/store')).code, 200)
  assert.ok((await store.release({ url: await up(await make('1.0')), notes: 'First <b>one</b>' }, pub)).ok)
  assert.match((await store.release({ url: await up(await make('1.1')) }, pub)).errors[0], /on its way/); assert.equal((await cat()).store, undefined)
  const out = async v => { const [q] = (await robot()).filter(q => q.app === 'app_store_vi'); assert.equal(q.version, v); assert.ok((await robot({ id: q.id, url: `https://github.com/ssnticrgt/vi-apps/releases/download/app_store_vi-${v}/AppStoreVI-${v}.zip` })).ok); return q }
  const one = await out('1.0'); await robot({ counts: { 'AppStoreVI-1.0.zip': 77 } })
  let c = await cat(); assert.deepEqual([c.store.version, c.store.sha256, c.store.size], ['1.0', one.sha256, one.size]); assert.ok(!c.apps.some(a => a.id === 'app_store_vi')); assert.equal((await nobody.see('/app/app_store_vi')).code, 404)
  const p = (await nobody.see('/download')).text; assert.ok(p.includes('AppStoreVI-1.0.zip') && p.includes('First &#60;b&#62;one')); assert.match((await boss.see('/dashboard/store')).text, /77/); assert.ok(!(await nobody.see('/')).text.includes('/app/app_store_vi'))
  assert.match((await store.release({ url: await up(await make('1.0')) }, pub)).errors[0], /higher/)
  assert.ok((await store.release({ url: await up(await make('1.10')) }, pub)).ok); const two = await out('1.10'); assert.equal((await cat()).store.version, '1.10')
  assert.equal((await eve('unrelease', { id: two.id })).code, 403); assert.ok((await boss('unrelease', { id: two.id })).ok); assert.equal((await cat()).store.version, '1.0')
  assert.ok((await upload(eve, m => { for (const [n, b] of [...m]) { m.delete(n); m.set(n.replace('dice_app', 'app_store_vi'), b) } const f = 'app_store_vi/app.json', j = JSON.parse(new TextDecoder().decode(m.get(f))); j.id = 'app_store_vi'; m.set(f, enc(JSON.stringify(j))) })).result.errors.length)
})
test('games that open the store are counted by version, and never in the way', async () => {
  const { createServer } = await import('node:http'), { saw, active, version } = await import('../lib/active.mjs'), { default: middleware, config } = await import('../middleware.js')
  assert.deepEqual(['AppStoreVI/1.0.0', 'AppStoreVI/1.10.0', 'AppStoreVI/1.0.2', 'AppStoreVI/1.0.0 x', 'Mozilla/5.0', null].map(version), ['1.0', '1.10', '1.0.2', null, null, null])
  assert.equal(await saw('AppStoreVI/1.0.0', '1.1.1.1'), false); assert.equal(await active(['1.0']), null)
  const sets = new Map(), seen = []; let broken = false
  const r = createServer(async (q, s) => { const b = []; for await (const c of q) b.push(c); if (broken) { s.writeHead(500); return s.end() } assert.equal(q.headers.authorization, 'Bearer t')
    s.end(JSON.stringify(JSON.parse(Buffer.concat(b)).map(([c, k, ...a]) => { seen.push(c + k + a); if (c === 'PFADD') { const l = sets.get(k) ?? new Set(), n = l.size; sets.set(k, l.add(a[0])); return { result: l.size > n ? 1 : 0 } } return { result: c === 'EXPIRE' ? 1 : new Set([k, ...a].flatMap(k => [...sets.get(k) ?? []])).size } }))) })
  await new Promise(d => r.listen(0, '127.0.0.1', d)); Object.assign(process.env, { KV_REST_API_URL: `http://127.0.0.1:${r.address().port}`, KV_REST_API_TOKEN: 't' })
  try {
    const go = (agent, ip) => { const all = []; assert.equal(middleware(new Request('http://x/catalog.json', { headers: { 'user-agent': agent, 'x-real-ip': ip } }), { waitUntil: p => all.push(p) }), undefined); return Promise.all(all) }
    assert.equal(config.matcher, '/catalog.json')
    await go('AppStoreVI/1.0.0', '1.1.1.1'); await go('AppStoreVI/1.0.0', '1.1.1.1'); await go('AppStoreVI/1.0.0', '2.2.2.2'); await go('AppStoreVI/1.10.0', '2.2.2.2'); await go('Mozilla/5.0', '3.3.3.3')
    const on = await active(['1.10', '1.0']); assert.deepEqual([on.all, on.by.map(v => v.day), on.days], [{ now: 2, day: 2, week: 2 }, [1, 2], [0, 0, 0, 0, 0, 0, 2]])
    assert.ok(!seen.join().includes('1.1.1.1'))
    // which apps they have: once a day, from 1.2 on, and a game that asks again in the same hour is not counted twice
    const have = (ip, apps, again) => { const all = []; middleware(new Request('http://x/catalog.json', { headers: { 'user-agent': 'AppStoreVI/1.2.0', 'x-real-ip': ip, ...(apps && { 'x-vi-apps': apps }), ...(again && { 'x-vi-again': '1' }) } }), { waitUntil: p => all.push(p) }); return Promise.all(all) }
    const { players } = await import('../lib/active.mjs'); let n = seen.length
    await have('5.5.5.5', 'hers_app,x y,../z,hers_app,UP', true); assert.deepEqual(seen.slice(n).map(x => x.slice(0, 6)), ['PFADDa', 'EXPIRE']); n = seen.length
    await have('5.5.5.5', 'hers_app', true); assert.equal(seen.length, n + 1, 'known already: its end is set'); n = seen.length; await have('5.5.5.5', '', true); assert.equal(seen.length, n)
    await have('6.6.6.6', 'hers_app,other_app'); const on2 = await players('hers_app'); assert.deepEqual([on2.today, on2.yesterday, on2.week, on2.month, on2.days.length, on2.days.at(-1)], [2, 0, 2, 2, 30, { day: new Date().toISOString().slice(0, 10), n: 2 }])
    assert.equal((await players('other_app')).today, 1); assert.ok(!seen.join().includes('5.5.5.5'))
    await middleware(new Request('http://x/catalog.json', { headers: { 'user-agent': 'Mozilla/5.0', 'x-real-ip': '7.7.7.7', 'x-vi-apps': 'hers_app' } }), { waitUntil() {} }); assert.equal((await players('hers_app')).today, 2)
    const boss = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' })
    assert.match((await boss.see('/dashboard/store')).text, /Active users<[^]*Last 24 hours/)
    broken = true; assert.deepEqual(await go('AppStoreVI/1.0.0', '4.4.4.4'), [undefined]); assert.match((await boss.see('/dashboard/store')).text, /cannot be read right now/)
  } finally { delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; r.close(); r.closeAllConnections() }
})
test('its maker sees who plays with an app, and nobody else', async () => {
  const { createServer } = await import('node:http'), d = await open(); await d.q('delete from limits'); const pat = person(), other = person(); assert.ok((await pat('join', { name: 'pat_mods', pass: 'long enough' })).ok); assert.ok((await other('join', { name: 'other_one', pass: 'long enough' })).ok)
  await d.q("insert into apps (id, owner, status, name, subtitle, developer, category, description, icon) select 'pat_app', id, 'live', 'Pat', 's', 'pat_mods', 'Utilities', 'd', 'img/logo.png' from users where name = 'pat_mods'")
  assert.match((await pat.see('/dashboard/app/pat_app')).text, /Active users<[^]*Nothing is counted yet/)
  let broken = false; const r = createServer(async (q, s) => { const b = []; for await (const c of q) b.push(c); if (broken) { s.writeHead(500); return s.end() } s.end(JSON.stringify(JSON.parse(Buffer.concat(b)).map(c => ({ result: c.length > 20 ? 1234 : c.length > 5 ? 321 : 7 })))) })
  await new Promise(f => r.listen(0, '127.0.0.1', f)); Object.assign(process.env, { KV_REST_API_URL: `http://127.0.0.1:${r.address().port}`, KV_REST_API_TOKEN: 't' })
  try {
    const t = (await pat.see('/dashboard/app/pat_app')).text; assert.match(t, /Today<\/dt><dd>7<[^]*Last 7 days<\/dt><dd>321<[^]*Last 30 days<\/dt><dd>1\.2K</); assert.match(t, /: 7 users</); assert.equal((await other.see('/dashboard/app/pat_app')).code, 404)
    broken = true; assert.match((await pat.see('/dashboard/app/pat_app')).text, /cannot be read right now/)
  } finally { delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; r.close(); r.closeAllConnections(); await d.q("delete from apps where id = 'pat_app'") }
})
test('announcements: from who runs the site to every game', async () => {
  const d = await open(); await d.q('delete from limits'); const boss = person(), eve = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' }); assert.ok((await eve('join', { name: 'eve_three', pass: 'long enough' })).ok)
  const cat = () => fetch(at + '/catalog.json').then(r => r.json()), good = { title: 'Más apps  hoy', body: 'Line one\nline two <b>', app: 'apple_music_vi', days: '7' }
  assert.equal((await cat()).news, undefined)
  assert.equal((await eve('announce', good)).code, 403); assert.equal((await eve.see('/dashboard/announce')).code, 404); assert.equal((await nobody('announce', good)).code, 401)
  for (const [k, v, w] of [['title', '', /title is empty/], ['title', 'x'.repeat(61), /longer than 60/], ['body', 'x'.repeat(201), /longer than 200/], ['body', 'ñ'.repeat(200), /too long for the game/], ['body', 'Hi 🎉', /cannot write “🎉”/], ['days', '900', /how long/]]) assert.match((await boss('announce', { ...good, [k]: v })).error, w)
  assert.equal((await boss('announce', good)).again, true)
  const [n] = (await cat()).news; assert.deepEqual([n.title, n.body, n.app], ['Más apps hoy', 'Line one line two <b>', undefined]); assert.ok(Math.abs(n.until - Date.now() / 1000 - 7 * 86400) < 60)
  const p = (await boss.see('/dashboard/announce')).text; assert.ok(p.includes('line two &#60;b&#62;') && p.includes('Stop it')); assert.ok(!(await eve.see('/dashboard/apps')).text.includes('/dashboard/announce'))
  await d.q("update apps set status = 'hidden' where id = 'apple_music_vi'"); assert.equal((await cat()).news[0].app, undefined); await d.q("update apps set status = 'live' where id = 'apple_music_vi'")
  for (let i = 0; i < 4; i++) assert.equal((await boss('announce', { ...good, app: '', title: 'n' + i })).again, true); assert.match((await boss('announce', good)).error, /Five are out/)
  assert.deepEqual((await cat()).news.map(x => x.title), ['n3', 'n2', 'n1', 'n0', 'Más apps hoy'])
  assert.equal((await eve('unannounce', { id: n.id })).code, 403); assert.equal((await boss('unannounce', { id: n.id })).again, true); assert.match((await boss('unannounce', { id: n.id })).error, /over already/); assert.equal((await cat()).news.length, 4)
  await d.q('drop table news'); assert.ok((await cat()).apps.length); for (const x of (await import('../lib/db.mjs')).SCHEMA.split(';\n').filter(s => /(exists|table) news/.test(s))) await d.q(x)
})
test('an announcement has a page, which can be changed', async () => {
  const d = await open(); await d.q('delete from limits'); const boss = person(), eve = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' }); assert.ok((await eve('join', { name: 'eve_four', pass: 'long enough' })).ok)
  const cat = () => fetch(at + '/catalog.json').then(r => r.json()), pic = k => { const [w, h] = image.SIZES[k], b = Buffer.alloc(57); b.writeUInt32BE(0x89504e47); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b.write('IEND', 37); return image.keep(b) }
  const cover = await pic('cover'), wide = await pic('wide'), shot = await pic('shot'), good = { title: 'Big one', body: 'Look', days: '3', cover, shots: JSON.stringify([wide, shot]), info: 'First.\n\n\n\nSecond 🎉', label0: 'Discord', url0: 'https://discord.gg/abc', url2: 'www.example.com/a?b=1' }
  for (const [k, v, w] of [['info', 'x'.repeat(3001), /3000/], ['url0', 'javascript:alert(1)', /Link 1/], ['url1', 'ftp://a.com', /Link 2/], ['label3', 'no address', /Link 4/], ['label0', 'x'.repeat(41), /40 letters/], ['cover', wide, /not there any more/], ['cover', '../x', /not right/], ['shots', JSON.stringify([cover]), /not there any more/], ['shots', '{', /not right/], ['shots', JSON.stringify(Array(9).fill(shot)), /not right/]]) assert.match((await boss('announce', { ...good, [k]: v })).error ?? '', w, k + ' ' + v.slice(0, 20))
  assert.equal((await boss('announce', good)).again, true)
  const n = (await cat()).news[0]; assert.deepEqual([n.cover, n.shots, n.info, n.links], [cover, [wide, shot], 'First.\n\nSecond 🎉', [{ label: 'Discord', url: 'https://discord.gg/abc' }, { label: 'example.com', url: 'https://www.example.com/a?b=1' }]])
  const p = await boss.see('/dashboard/announce/' + n.id); assert.equal(p.code, 200); assert.ok(p.text.includes('value="https://discord.gg/abc"') && p.text.includes('Second'))
  assert.equal((await eve.see('/dashboard/announce/' + n.id)).code, 404); assert.equal((await boss.see('/dashboard/announce/99999')).code, 404); assert.equal((await eve('reannounce', { ...good, id: n.id })).code, 403)
  await image.sweep(); await d.q("update images set created = now() - interval '2 days'"); await image.sweep(); assert.ok(await image.read(shot.slice(7, -4)), 'its pictures stay')
  assert.match((await boss('reannounce', { ...good, id: n.id, title: 'Bigger', cover: '', label0: '', url0: '', app: 'apple_music_vi' })).said, /Saved/)
  const m = (await cat()).news[0]; assert.deepEqual([m.id, m.title, m.cover, m.links.length, m.app, m.until], [n.id, 'Bigger', undefined, 1, undefined, n.until])
  assert.ok((await boss('unannounce', { id: n.id })).again); assert.match((await boss('reannounce', { ...good, id: n.id })).error, /over already/); assert.equal((await boss.see('/dashboard/announce/' + n.id)).code, 404)
})
test('a mod with an .asi from anybody waits for a person', async () => {
  await (await open()).q('delete from limits'); const gil = person(), boss = person(); assert.ok((await gil('join', { name: 'gil_mods', pass: 'long enough' })).ok); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' })
  const asi = enc('an asi'), t = await gil('ticket'), m = base(); mod(m); m.set('dice_app/files/plugins/gil.asi', asi)
  const z = await writeZip([...m].map(([n, b]) => [n.replace('dice_app', 'gil_app'), n === 'dice_app/app.json' ? enc(new TextDecoder().decode(b).replaceAll('dice_app', 'gil_app')) : b]))
  const { url } = await fetch(at + t.put, { method: 'POST', body: z }).then(r => r.json()), r = await gil('submit', { url, page: PAGE }); assert.deepEqual(r.result?.errors, [])
  assert.ok(!(await fetch(at + '/catalog.json').then(r => r.json())).apps.some(a => a.id === 'gil_app')); assert.ok(!(await robot()).some(v => v.app === 'gil_app'))
  const p = (await boss.see('/dashboard/review')).text; assert.ok(p.includes('files/plugins/gil.asi') && p.includes('virustotal.com/gui/file/' + sha(asi)) && p.includes('did you check them?'))
})
test('opening the numbers gets the downloads from GitHub', async () => {
  const { createServer } = await import('node:http'), d = await open(), boss = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' })
  await d.q("insert into apps (id, status, name, subtitle, developer, category, description, icon) values ('app_store_vi', 'hidden', 'App Store VI', '', '', 'Utilities', '', 'img/logo.png') on conflict do nothing")
  await d.q("delete from versions where app = 'app_store_vi'"); await d.q("insert into versions (app, version, notes, status, url, size, sha256, risk, found) values ('app_store_vi', '1.0', '', 'live', 'https://github.com/x/AppStoreVI-1.0.zip', 1, '', 'native', '{}')")
  const r = createServer((q, s) => s.end(JSON.stringify([{ assets: [{ name: 'AppStoreVI-1.0.zip', download_count: 47 }] }]))); await new Promise(f => r.listen(0, '127.0.0.1', f)); process.env.GITHUB_API = `http://127.0.0.1:${r.address().port}`
  try { assert.match((await boss.see('/dashboard/store')).text, /Downloads<[^]{0,40}47/) } finally { delete process.env.GITHUB_API; r.close(); r.closeAllConnections() }
})
test('a large one that waits can be sent to the phone of who looks at it', async () => {
  const d = await open(); await d.q('delete from limits'); const boss = person(), hal = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' }); assert.ok((await hal('join', { name: 'hal_mods', pass: 'long enough' })).ok)
  const g = game(), y = await g('code'), k = await boss('link', { code: y.code }); await g('answer', { yes: true, who: 'santicrgt' }); assert.ok((await boss('linked', { key: k.key })).ok)
  const m = base(), noise = new Uint8Array(6 << 20); mod(m); for (let i = 0; i < noise.length; i += 65536) crypto.getRandomValues(noise.subarray(i, i + 65536)); m.set('dice_app/files/plugins/hal.asi', noise)
  const z = await writeZip([...m].map(([n, b]) => [n.replace('dice_app', 'hal_app'), n === 'dice_app/app.json' ? enc(new TextDecoder().decode(b).replaceAll('dice_app', 'hal_app')) : b])); assert.ok(z.length > 5 << 20)
  const t = await hal('ticket'), { url } = await fetch(at + t.put, { method: 'POST', body: z }).then(r => r.json()); assert.deepEqual((await hal('submit', { url, page: PAGE })).result?.errors, [])
  const [v] = await d.q("select id from versions where app = 'hal_app'"); assert.match((await boss('tryit', { id: v.id })).said ?? '', /On its way/)
  const [s] = await d.q("select id, size, sha256, length(data) as kept from tests where app = 'hal_app'"); assert.deepEqual([s.size, s.sha256, s.kept < 500], [z.length, sha(z), true])
  const r = await g.zip(s.id); assert.equal(r.status, 200); assert.equal(sha(new Uint8Array(await r.arrayBuffer())), sha(z)); assert.equal((await game().zip(s.id)).status, 404)
  await boss('reject', { id: v.id, reason: 'no' }); assert.equal((await g.zip(s.id)).status, 404)
})
test('who runs the site is told when an app comes in', async () => {
  const { seal, pass, good, publicKey } = await import('../lib/push.mjs'), { createECDH, createDecipheriv, createHmac, createPublicKey, verify, randomBytes } = await import('node:crypto'), { createServer } = await import('node:http'), un = s => Buffer.from(s, 'base64url')
  // the example of RFC 8291
  const as = createECDH('prime256v1'); as.setPrivateKey(un('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'))
  assert.equal(seal('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, un('DGv6ra1nlYgDCS1FRnbzlw'), as).toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
  const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(pass('https://fcm.googleapis.com/fcm/send/x')), [h, b, sg] = t.split('.'), pub = un(k); assert.equal(k, publicKey()); assert.equal(JSON.parse(un(b)).aud, 'https://fcm.googleapis.com')
  assert.ok(verify('sha256', Buffer.from(h + '.' + b), { key: createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } }), dsaEncoding: 'ieee-p1363' }, un(sg)))
  const d = await open(); await d.q('delete from limits'); const boss = person(), ivy = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' }); assert.ok((await ivy('join', { name: 'ivy_mods', pass: 'long enough' })).ok)
  const me = createECDH('prime256v1'), auth = randomBytes(16), got = []; me.generateKeys(); let code = 201
  const hm = (k, ...l) => createHmac('sha256', k).update(Buffer.concat(l.map(x => Buffer.from(x)))).digest(), read = z => { const salt = z.subarray(0, 16), p = z.subarray(21, 86), prk = hm(salt, hm(hm(auth, me.computeSecret(p)), 'WebPush: info\0', me.getPublicKey(), p, [1])), c = createDecipheriv('aes-128-gcm', hm(prk, 'Content-Encoding: aes128gcm\0', [1]).subarray(0, 16), hm(prk, 'Content-Encoding: nonce\0', [1]).subarray(0, 12)); c.setAuthTag(z.subarray(-16)); const o = Buffer.concat([c.update(z.subarray(86, -16)), c.final()]); assert.equal(o.at(-1), 2); const j = JSON.parse(o.subarray(0, -1)); assert.equal(j.web_push, 8030); assert.ok(j.notification.navigate.startsWith('https://')); return j.notification }
  const r = createServer(async (q, s) => { const l = []; for await (const c of q) l.push(c); got.push(read(Buffer.concat(l))); s.writeHead(code); s.end() }); await new Promise(f => r.listen(0, '127.0.0.1', f))
  try {
    const f = { endpoint: `http://127.0.0.1:${r.address().port}/a`, keys: { p256dh: me.getPublicKey('base64url'), auth: auth.toString('base64url') } }
    for (const bad of ['https://example.com/x', 'https://fcm.googleapis.com.evil.com/x', 'http://fcm.googleapis.com/x']) assert.ok(!good({ ...f, endpoint: bad })); assert.ok(good({ ...f, endpoint: 'https://web.push.apple.com/x' }) && !good({ ...f, keys: { p256dh: 'x', auth: 'y' } }))
    assert.ok((await ivy('push', f)).error); assert.ok(!(await ivy.see('/dashboard/apps')).text.includes('id="notify"')); assert.ok((await boss.see('/dashboard/review')).text.includes('id="notify"'))
    assert.equal((await boss('push', f)).how, 'sent'); assert.equal(got.pop().title, 'Notifications are on')
    const send = async (p, id) => { const m = base(), t = await p('ticket'), z = await writeZip([...m].map(([n, b]) => [n.replace('dice_app', id), n === 'dice_app/app.json' ? enc(new TextDecoder().decode(b).replaceAll('dice_app', id)) : b])), { url } = await fetch(at + t.put, { method: 'POST', body: z }).then(r => r.json()); assert.deepEqual((await p('submit', { url, page: PAGE })).result?.errors, []) }
    await send(ivy, 'ivy_one'); assert.equal(got.length, 1); assert.equal(got[0].title, 'New app to review'); assert.match(got[0].body, /by ivy_mods/)
    await send(boss, 'boss_one'); assert.equal(got.length, 1)
    // an update from GitHub that is not taken: said once, with why
    await d.q("insert into repos (app, repo, asset, setup, tag) values ('ivy_one', 'ivy/mod', 'x.zip', '{\"id\": 5}', '')")
    const gone = () => fetch(at + '/api/sync', { method: 'POST', headers: { authorization: 'Bearer dev', 'content-type': 'application/json' }, body: JSON.stringify({ release: { app: 'ivy_one', gone: true } }) }).then(r => r.json())
    assert.equal((await gone()).new, false); await gone(); assert.equal(got.length, 2); const told = got.pop(); assert.match(told.title, /did not come in/); assert.match(told.body, /^ivy_one: .*private now/)
    await d.q("delete from repos where app = 'ivy_one'")
    code = 410; await send(ivy, 'ivy_two'); await send(ivy, 'ivy_three'); assert.equal(got.length, 2)
  } finally { r.close(); r.closeAllConnections() }
})
test('Apple Music VI goes first and the newest with it, on the site and in the game', async () => {
  const { putForward } = await import('../lib/apps.mjs'), app = (id, more) => ({ id, name: id, subtitle: 's', category: 'Music', description: '', kind: 'app', cover: '', parts: [], downloads: 0, ...more })
  const f = putForward([app('n1'), app('n2', { cover: 'apps/i/x.png', downloads: 9 }), app('g1', { kind: 'game', cover: 'apps/i/y.png' }), app('apple_music_vi', { downloads: 5 }), app('n3'), app('n4'), app('n5'), app('n6')])
  assert.equal(f.today[0].app, 'apple_music_vi'); assert.deepEqual(f.today[1].apps, ['n1', 'n2', 'g1', 'n3', 'n4', 'n5']); assert.deepEqual(f.today.slice(2).map(t => t.app), ['n2', 'g1'])
  assert.deepEqual(f.apps.featured.map(t => t.app), ['apple_music_vi', 'n2']); assert.deepEqual(f.games.featured.map(t => t.app), ['g1']); assert.deepEqual(f.apps.sections[1].apps.slice(0, 2), ['n2', 'apple_music_vi'])
  assert.ok(![...f.today, ...f.apps.featured].some(t => ['vc_network', 'tocai', 'casino'].includes(t.app))); assert.deepEqual(putForward([]).today, [])
  const j = await fetch(at + '/catalog.json').then(r => r.json()), ids = new Set(j.apps.flatMap(a => [a.id, ...(a.apps ?? []).map(p => p.id)])), pics = new Map(j.apps.map(a => [a.id, a.cover]))
  for (const t of [...j.front.today, ...j.front.apps.featured, ...j.front.games.featured]) if (t.app) assert.ok(ids.has(t.app) && (t.image || pics.get(t.app)), t.app)
  const h = await fetch(at + '/').then(r => r.text()), row = h.slice(h.indexOf('class="posters"'), h.indexOf('id="apps"')); assert.equal(/href="([^"]+)"/.exec(row)[1], '/app/apple_music_vi'); assert.equal(row.split('<li>').length, 5)
})
test('what a release is and where its files go', async () => {
  const w = await import('../tools/wrap.mjs'), of = l => w.roots(l).map(r => [r.at, r.loose])
  for (const [s, r] of [['https://github.com/ana/my-mod/releases/tag/v1', 'ana/my-mod'], ['github.com/ana/my-mod.git', 'ana/my-mod'], ['ana/my-mod', 'ana/my-mod'], ['https://evil.com/ana/my-mod', null], ['ana/..', null], ['ana', null], ['a b/c', null]]) assert.equal(w.repoOf(s), r, s)
  for (const [t, n, v] of [['v1.4.1', 'Mod-1.4.1-win64.zip', '1.4.1'], ['v1.2', 'gta6-mod.zip', '1.2'], ['v2', '', '2'], ['pack-7', 'Radio-v1.0.1.zip', '1.0.1'], ['v3.1-beta2', 'x.zip', '3.1 beta 2'], ['latest', 'mod.zip', null]]) assert.equal(w.versionOf(t, n), v, t + n)
  assert.equal(w.pattern('Mod-1.4.1-win64.zip'), w.pattern('Mod-1.10-win64.zip')); assert.notEqual(w.pattern('Mod-1.0.zip'), w.pattern('Other-1.0.zip')); assert.notEqual(w.pattern('gta6.zip'), w.pattern('gta5.zip'))
  assert.deepEqual(of(['M-1.0/scripts/a.luau', 'M-1.0/run/plugins/b.asi', 'M-1.0/source/plugins/c.asi', 'M-1.0/README.md']), [['M-1.0/', ''], ['M-1.0/run/', '']])
  assert.deepEqual(of(['a.luau', 'a/x.opus']), [['', 'scripts']]); assert.deepEqual(of(['README.md', 'b.asi', 'b.ini']), [['', 'plugins']]); assert.deepEqual(of(['README.md', 'Setup.exe']), [])
  assert.ok(w.same(w.roots(['M-2.0/scripts/a.luau']), [{ at: 'M-*/', loose: '' }])); assert.equal(w.same(w.roots(['else/scripts/a.luau']), [{ at: 'M-*/', loose: '' }]), null)
  const f = await w.unpack('x.zip', await writeZip([['scripts/a.luau', enc('g.phone.app_add("my_app1", "A")')], ['scripts/phone_kit_runtime.luau', enc('x')], ['LICENSE', enc('MIT')]])), g = w.gather(f, w.roots([...f.keys()]))
  assert.deepEqual([[...g.own.keys()], g.theirs, [...g.law.keys()], await w.guess(g.own)], [['scripts/a.luau'], ['scripts/phone_kit_runtime.luau'], ['LICENSE'], { apps: ['my_app1'], plugins: ['vise-luau.asi'] }])
})
test('an app on GitHub: only its maker’s, and new releases come in by themselves', async () => {
  const { createServer } = await import('node:http'), w = await import('../tools/wrap.mjs'), d = await open(); await d.q('delete from limits')
  const has = new Map(), hits = [], r = createServer((q, s) => { const u = decodeURIComponent(q.url); hits.push(u); const b = has.get(u); s.writeHead(b ? 200 : 404); s.end(b ?? '') }); await new Promise(f => r.listen(0, '127.0.0.1', f))
  for (const k of ['GITHUB_RAW', 'GITHUB_API', 'GITHUB_WEB']) process.env[k] = `http://127.0.0.1:${r.address().port}`
  try {
    const boss = person(), kim = person(), eve = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' }); for (const [p, n] of [[kim, 'kim_mods'], [eve, 'eve_mods']]) assert.ok((await p('join', { name: n, pass: 'long enough' })).ok)
    const icon = new Uint8Array(readFileSync(T + 'icon.png')), files = (v, more = []) => writeZip([[`Kim-${v}/scripts/kim.luau`, enc(`app_add("kim_app") -- ${v}`)], [`Kim-${v}/README.md`, enc('x')], ...more])
    const rel = async (tag, v, b) => { has.set(`/kim/mod/releases/download/${tag}/Kim-${v}.zip`, b ?? await files(v)); return { tag, body: `## New\n**Faster** ${v}`, assets: [{ id: has.size, name: `Kim-${v}.zip`, size: 900 }, { id: 9000, name: 'Other-9.0.zip', size: 5 }] } }
    const robot = b => fetch(at + '/api/sync', { method: 'POST', headers: { authorization: 'Bearer dev', 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json()), now = (...list) => ({ app: 'kim_app', id: 77, name: 'kim/mod', list })
    const rows = () => d.q("select version, status, notes, found from versions where app = 'kim_app' order by id"), note = async () => (await d.q("select note from repos where app = 'kim_app'"))[0]?.note, live = v => d.q("update versions set status = 'live' where app = 'kim_app' and version = $1", [v]).then(() => d.q("update apps set status = 'live', version = $1 where id = 'kim_app'", [v]))
    // the code is the account's own, and only the main branch counts
    const k = await kim('github', { repo: 'kim/mod' }), e = await eve('github', { repo: 'kim/mod' }); assert.ok(!k.proven && k.code !== e.code); has.set('/kim/mod/HEAD/vi-apps.txt', k.code + '\n')
    assert.ok((await kim('github', { repo: 'kim/mod' })).proven); assert.ok(!(await eve('github', { repo: 'kim/mod' })).proven); assert.ok((await kim('github', { repo: '../x' })).error)
    const one = await rel('v1.0', '1.0'), q = '/api/repo-file?repo=kim/mod&tag=v1.0&name=Kim-1.0.zip'
    assert.equal((await kim.see(q)).code, 200); assert.equal((await eve.see(q)).code, 200); assert.equal((await person().see(q)).code, 403); assert.equal((await kim.see('/api/repo-file?repo=kim/mod&tag=v1.0&name=../../x.exe')).code, 403)
    // sent by hand the first time
    const f = await w.unpack('Kim-1.0.zip', await files('1.0')), from = w.roots([...f.keys()]), z = await writeZip(w.wrap(w.gather(f, from), { id: 'kim_app', name: 'Kim', version: '1.0', plugin: 'vise-luau.asi', phone_app: 'kim_app' }, icon))
    const g = { repo: 'kim/mod', id: 77, tag: 'v1.0', file: one.assets[0].id, asset: 'Kim-*.zip', setup: { from: from.map(r => ({ at: w.pattern(r.at), loose: r.loose })), plugin: 'vise-luau.asi', phone_app: 'kim_app' } }, up = async p => { const t = await p('ticket'); return (await fetch(at + t.put, { method: 'POST', body: z }).then(r => r.json())).url }
    assert.match((await eve('submit', { url: await up(eve), page: PAGE, github: g })).error, /code is not in/); assert.ok((await kim('submit', { url: await up(kim), page: PAGE, github: { ...g, setup: { ...g.setup, plugin: '../x' } } })).error)
    assert.deepEqual((await kim('submit', { url: await up(kim), page: PAGE, github: g })).result?.errors, []); assert.match((await boss.see('/dashboard/review')).text, /From GitHub:[^]{0,120}kim\/mod/)
    assert.equal((await fetch(at + '/api/sync?repos')).status, 403); assert.deepEqual(await fetch(at + '/api/sync?repos', { headers: { authorization: 'Bearer dev' } }).then(r => r.json()), [{ app: 'kim_app', repo: 'kim/mod', id: 77 }])
    // nothing new, nothing done; a new one while the first still waits takes its place
    assert.equal((await robot({ release: now(one) })).new, false); const two = await rel('v1.1', '1.1'); assert.equal((await robot({ release: now(two, one) })).new, true)
    let l = await rows(); assert.deepEqual(l.map(v => [v.version, v.status, v.notes]), [['1.1', 'pending', 'New\nFaster 1.1']]); assert.equal(l[0].found.from.auto, true); assert.equal((await robot({ release: now(two, one) })).new, false)
    await d.q("update versions set found = jsonb_set(found, '{page}', '{\"name\": \"Kim 2\"}') where app = 'kim_app'"); const half = await rel('v1.1.5', '1.1.5'); assert.equal((await robot({ release: now(half, two) })).new, true); assert.deepEqual((await rows()).map(v => [v.version, v.found.page]), [['1.1.5', { name: 'Kim 2' }]]); assert.ok((await kim('recheck', { app: 'kim_app', now: now(half) })).again); assert.equal(await note(), '')
    const page = (await d.q("select name, icon, description from apps where id = 'kim_app'"))[0]; await live('1.1.5')
    // another mod of the same repository in the newest release is not mistaken for it
    assert.equal((await robot({ release: now({ tag: 'other-9', body: '', assets: [{ id: 9001, name: 'Other-9.0.zip', size: 5 }] }, two) })).new, false); assert.equal((await rows()).length, 1)
    // a version sent by hand waits: the release comes after it
    await d.q("insert into versions (app, version, status, url, size, sha256, risk) values ('kim_app', '1.2', 'pending', 'x', 1, '', 'safe')"); const three = await rel('v1.3', '1.3')
    assert.equal((await robot({ release: now(three, two) })).new, false); assert.match(await note(), /1\.2 has been looked at/); await d.q("delete from versions where version = '1.2' and app = 'kim_app'"); assert.equal((await robot({ release: now(three, two) })).new, true); assert.equal(await note(), ''); await live('1.3')
    assert.deepEqual((await d.q("select name, icon, description from apps where id = 'kim_app'"))[0], page)
    // what cannot be taken is said once, and is not asked for again
    const old = await rel('v1.2.5', '1.2.5'); await robot({ release: now(old) }); assert.match(await note(), /not newer than version 1\.3/)
    const moved = await rel('v1.4', '1.4', await writeZip([['new place/scripts/kim.luau', enc('x')]])); await robot({ release: now(moved) }); assert.match(await note(), /not where they were/); const n = hits.length; await robot({ release: now(moved) }); assert.equal(hits.length, n); assert.match((await kim.see('/dashboard/app/kim_app/versions')).text, /Needs a look[^]*not where they were/)
    const bad = await rel('v1.5', '1.5', await files('1.5', [['Kim-1.5/scripts/run.dll', enc('x')]])); await robot({ release: now(bad) }); assert.match(await note(), /go in files\/mods/); assert.equal((await rows()).length, 2)
    // the code is gone, or it is another repository by the same name: nothing is taken. It may be renamed
    const six = await rel('v1.6', '1.6'); has.set('/kim/mod/HEAD/vi-apps.txt', e.code); await robot({ release: now(six) }); assert.match(await note(), /not in the repository/)
    has.set('/kim/mod/HEAD/vi-apps.txt', k.code); assert.equal((await robot({ release: { ...now(six), id: 78 } })).new, false); assert.match(await note(), /another repository/); await robot({ release: { app: 'kim_app', gone: true } }); assert.match(await note(), /private now/)
    has.set('/kim/renamed/HEAD/vi-apps.txt', k.code); has.set('/kim/renamed/releases/download/v1.6/Kim-1.6.zip', has.get('/kim/mod/releases/download/v1.6/Kim-1.6.zip')); assert.equal((await robot({ release: { ...now(six), name: 'kim/renamed' } })).new, true); assert.equal((await d.q("select repo from repos where app = 'kim_app'"))[0].repo, 'kim/renamed')
    // even of who runs the site, what comes by itself waits; and "Check now" is only its maker's
    await d.q("update apps set owner = (select id from users where name = 'santicrgt') where id = 'kim_app'"); const mine = (await boss('github', { repo: 'kim/renamed' })).code; has.set('/kim/renamed/HEAD/vi-apps.txt', mine); const seven = await rel('v1.7', '1.7'); has.set('/kim/renamed/releases/download/v1.7/Kim-1.7.zip', has.get('/kim/mod/releases/download/v1.7/Kim-1.7.zip'))
    assert.ok((await kim('recheck', { app: 'kim_app', now: { ...now(seven), name: 'kim/renamed' } })).error); assert.ok((await boss('recheck', { app: 'kim_app', now: { ...now(seven), name: 'kim/renamed' } })).again); l = await rows(); assert.deepEqual([l.at(-1).version, l.at(-1).status], ['1.7', 'pending'])
    assert.ok((await kim('disconnect', { app: 'kim_app' })).error); assert.ok((await boss('disconnect', { app: 'kim_app' })).again); assert.equal(await note(), undefined)
  } finally { for (const k of ['GITHUB_RAW', 'GITHUB_API', 'GITHUB_WEB']) delete process.env[k]; r.close(); r.closeAllConnections() }
})
test('a large test goes to its maker’s phone, by the same rules as a small one', async () => {
  const d = await open(); await d.q('delete from limits'); const max = person(); assert.ok((await max('join', { name: 'max_mods', pass: 'long enough' })).ok)
  const big = async (name, more) => { const m = base(), noise = new Uint8Array(5 << 20); mod(m); for (let i = 0; i < noise.length; i += 65536) crypto.getRandomValues(noise.subarray(i, i + 65536)); m.set(`dice_app/files/${name}`, noise); more?.(m)
    const z = await writeZip([...m].map(([n, b]) => [n.replace('dice_app', 'max_app'), n === 'dice_app/app.json' ? enc(new TextDecoder().decode(b).replaceAll('dice_app', 'max_app')) : b])), t = await max('ticket'); return [z, (await fetch(at + t.put, { method: 'POST', body: z }).then(r => r.json())).url] }
  const [z, url] = await big('scripts/max/a.png'); assert.match((await max('trial', { url })).error, /Connect your game/)
  const g = game(), y = await g('code'), k = await max('link', { code: y.code }); await g('answer', { yes: true, who: 'max_mods' }); assert.ok((await max('linked', { key: k.key })).ok)
  const [z2, u2] = await big('scripts/max/a.png'); assert.deepEqual((await max('trial', { url: u2 })).result?.errors, []); const [s] = await d.q("select id from tests where app = 'max_app'"), r = await g.zip(s.id); assert.equal(sha(new Uint8Array(await r.arrayBuffer())), sha(z2))
  const [, u3] = await big('plugins/max.asi'); assert.match((await max('trial', { url: u3 })).result.errors.join(), /cannot be sent to a phone/); assert.match((await max('trial', { url: 'https://evil.com/waiting/x.zip' })).error, /not there/)
})
test('a link may be typed the way people do', async () => {
  const { typed } = await import('../lib/links.mjs'), { repoOf } = await import('../tools/wrap.mjs')
  for (const [s, u] of [['discord.gg/abc', 'https://discord.gg/abc'], ['www.tiktok.com/@a', 'https://www.tiktok.com/@a'], ['http://a.com/x?y=1', 'https://a.com/x?y=1'], [' https://a.com/x ', 'https://a.com/x'], ['<https://a.com/x>', 'https://a.com/x'], ['HTTPS://A.com/x', 'https://a.com/x'], ['https://https://a.com/x', 'https://a.com/x'], ['Join us: https://discord.gg/abc', 'https://discord.gg/abc'], ['\u200bhttps://a.com/', 'https://a.com/']]) assert.equal(typed(s)?.href, u, s)
  for (const s of ['', 'hello', 'two words', 'javascript:alert(1)', 'javascript:alert(1)//https://a.com', 'https://u@evil.com/', 'https://1.1.1.1/', 'a.com:8080', 'https://a.com https://b.com', 'data:text/html,x', 'http://localhost/x']) assert.equal(typed(s), null, s)
  for (const u of ['youtu.be/dQw4w9WgXcQ', 'www.youtube.com/live/dQw4w9WgXcQ?si=x', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ']) assert.equal(youtube(u), 'dQw4w9WgXcQ')
  assert.equal(repoOf('git@github.com:ana/mod.git'), 'ana/mod'); assert.equal(place('tiktok', 'https://vt.tiktok.com/x'), 'https://vt.tiktok.com/x')
  const d = await open(); await d.q('delete from limits'); await d.q('delete from news'); const boss = person(); await boss('login', { name: 'santicrgt', pass: 'password-of-dev' }); const say = x => boss('announce', { title: 'Hi', body: 'All', days: '1', ...x })
  assert.ok((await say({ url0: 'discord.gg/abc', url1: 'Our site', label1: 'http://a.com/x' })).again); assert.deepEqual((await d.q('select links from news'))[0].links, [{ label: 'discord.gg', url: 'https://discord.gg/abc' }, { label: 'Our site', url: 'https://a.com/x' }])
  assert.match((await say({ label0: 'Discord' })).error, /no address/); assert.match((await say({ url0: 'nope' })).error, /“nope” is not an address/); await d.q('delete from news')
})

test('a Discord account links to one VI Apps account, and the bot can verify it', async () => {
  const a = (await create('dmodder', 'passphrase1')).user
  assert.equal(await dlink.connect(a.id, '111111111111111111', 'Nova'), 'ok')
  const b = (await create('dother', 'passphrase1')).user
  assert.equal(await dlink.connect(b.id, '111111111111111111', 'Nova'), 'taken')
  assert.deepEqual(await dlink.bot({ do: 'linked', discord: '111111111111111111' }), { linked: true, shown: 'dmodder', name: 'dmodder', verified: false, channel: '', role: '' })
  assert.deepEqual(await dlink.bot({ do: 'verified', discord: '111111111111111111', channel: '222', role: '333' }), { ok: true })
  const v = await dlink.bot({ do: 'linked', discord: '111111111111111111' })
  assert.equal(v.verified, true); assert.equal(v.channel, '222'); assert.equal(v.role, '333')
  // the owner unverifies: perks gone, but the Discord link stays
  assert.deepEqual(await dlink.bot({ do: 'unverified', discord: '111111111111111111' }), { ok: true })
  assert.deepEqual(await dlink.bot({ do: 'linked', discord: '111111111111111111' }), { linked: true, shown: 'dmodder', name: 'dmodder', verified: false, channel: '', role: '' })
  await dlink.disconnect(a.id)
  assert.deepEqual(await dlink.bot({ do: 'linked', discord: '111111111111111111' }), { linked: false })
})
