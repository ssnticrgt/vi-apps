// Is this zip an app the store can take? Nothing in it is run. Used by the site, the Submit page and the command line.
import { readZip } from './zip.mjs'
import { address } from '../lib/links.mjs'

export const FORMAT = 1
export const KINDS = ['Business', 'Casino', 'Finance', 'Games', 'Lifestyle', 'Music', 'News', 'Photo', 'Shopping', 'Simulation', 'Social', 'Travel', 'Utilities', 'Weather']
export const MOST = 50 << 20 // of the zip; makers on the trusted list may go over it
const FIELDS = { name: [40, 'the name of your app'], subtitle: [60, 'what it does, in a few words'] }
const PLAIN = /\.(luau|json|html|css|js|png|jpe?g|webp|svg|gif|wav|mp3|ogg|opus|mp4|webm|txt|md|xml|toml|ini|ttf|otf|woff2?)$/i
const NOTE = /(^|[/.])(LICEN[CS]E[^/.]*(\.(\d+|txt|MIT|BSD|[AL]?GPL|MPL|APACHE|OFL|ISC|ZLIB)[^/.]*)*|NOTICE|README)$/i // not LICENSE.exe
export const NATIVE = /\.(dll|asi)$/i
// what the store and the runner themselves are made of
export const THEIRS = /^(scripts\/(app_store_vi|phone_kit\/sdk|phone_kit_runtime\.luau)|plugins\/(AppStoreVI|PhoneKit|phone-kit|vise)|mods\/vc-network-apps\.txt)/i
export const goodId = s => /^[a-z][a-z0-9_]{1,39}$/.test(s)
export const goodVersion = s => typeof s === 'string' && /^\d+(\.\d+){0,3}( ?(alpha|beta)( ?\d+)?)?$/.test(s)
export function newer(a, b) { // is a after b
  const n = s => s.match(/\d+(\.\d+)*/)[0].split('.').map(Number), [x, y] = [n(a), n(b)]
  for (let i = 0; i < 4; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return /alpha|beta/.test(b) && !/alpha|beta/.test(a)
}
function png(b) { // width and height
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  return b.length > 24 && v.getUint32(0) === 0x89504e47 && v.getUint32(12) === 0x49484452 ? [v.getUint32(16), v.getUint32(20)] : null
}

export async function check(bytes, { trusted = false, test = false } = {}) {
  const r = { ok: false, id: '', app: null, parts: [], natives: [], risk: 'safe', errors: [], warnings: [], files: [], hosts: [] }
  const no = s => { r.errors.push(s) }, hm = s => { r.warnings.push(s) }
  try {
    if (bytes.length > MOST && !trusted) no(`The zip is larger than ${MOST >> 20} MB.`)
    const all = await readZip(bytes, test ? { files: 1000, total: 64 << 20 } : undefined)
    const tops = new Set([...all.keys()].map(n => n.split('/')[0]))
    if (tops.size !== 1 || [...all.keys()].some(n => !n.includes('/'))) { no('The zip must have one folder in it, named like your app, with everything inside. Compress the folder itself, not the files in it.'); return r }
    r.id = [...tops][0]
    if (!goodId(r.id)) no('The folder’s name can only have small letters, digits and _, and starts with a letter. For example: my_app')
    if (r.id === 'my_app' && !test) no('The folder still has the template’s name, my_app. Rename it after your app.')
    const files = new Map([...all].map(([n, f]) => [n.slice(r.id.length + 1), f]))
    r.files = [...files].map(([name, f]) => ({ name, size: f.size }))
    r.app = await one(files, '', no, hm)
    if (r.app?.id !== undefined && r.app.id !== r.id) no(`app.json: "id" is “${String(r.app.id).slice(0, 40)}” and the folder is ${r.id}. They have to be the same.`)
    const inner = new Set([...files.keys()].filter(n => /^apps\/[^/]+\//.test(n)).map(n => n.split('/')[1]))
    for (const id of inner) {
      if (!goodId(id)) { no(`apps/${id}: small letters, digits and _ only.`); continue }
      const a = await one(files, `apps/${id}/`, no, hm)
      if (a) r.parts.push({ ...a, id })
    }
    const own = [...files.keys()].filter(n => n.startsWith('files/'))
    if (r.app) {
      if (!test && r.app.name === 'My App') no('app.json: "name" is still “My App”. Write yours.')
      const mod = r.app.mod
      if (!files.has('app.luau') && !mod) no('There is no app.luau. If your app is a mod of its own, say so with "mod" in app.json.')
      if (files.has('app.luau') && (mod || own.length)) no('An app is either app.luau or a mod with files/, not both.')
      if (mod && !own.length) no('"mod" is there, but the folder files/ with the mod is not.')
      if (mod && !inner.size && typeof mod.phone_app !== 'string') no('mod.phone_app is missing: the name your app has in VISE.')
      if (inner.size && r.parts.some(p => typeof p.mod?.phone_app !== 'string')) no('Each app in apps/ needs its own mod.phone_app.')
    }
    for (const n of files.keys()) {
      if (n.length > 180 || n.split('/').some(p => !/^[A-Za-z0-9 ._\-()+,'&!]+$/.test(p) || /^[. ]/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d) *(\.|$)/i.test(p))) no(`${n}: file names can only have plain letters, digits, spaces and . _ - ( ) + , ' & !`)
      if (n.startsWith('files/')) {
        const to = n.slice(6)
        if (!/^(scripts|mods|plugins)\//.test(to)) no(`${n}: files/ is the runner’s folder, so it can only have scripts, mods and plugins.`)
        if (THEIRS.test(to)) no(`${n}: this belongs to the store or the runner.`)
      }
      // anybody may send these: nothing is in the store before a person has looked at it. A test goes to a phone with nobody in between
      if (NATIVE.test(n)) {
        r.risk = 'native'; r.natives.push(n)
        if (!/^files\/(mods|plugins)\//.test(n)) no(`${n}: .dll and .asi files go in files/mods or files/plugins.`)
        else if (test && !trusted) no(`${n}: a mod with .dll or .asi files cannot be sent to a phone from here. Copy it into VODKA yourself to try it; you can upload it to the store.`)
      }
      // what else a mod has, programs (.exe, .bat) too, waits for that person, who sees each one by its name. With no extension it is only data
      else if (!PLAIN.test(n) && !NOTE.test(n)) {
        const own = n.startsWith('files/'), bare = !n.split('/').at(-1).includes('.')
        if (own) { r.risk = 'native'; if (!bare) r.natives.push(n) }
        if (!trusted && !own) no(`${n}: this kind of file can only be in files/, in a mod of its own.`)
        else if (!trusted && test && !bare) no(`${n}: a mod with programs or files like this cannot be sent to a phone from here. Copy it into VODKA yourself to try it; you can upload it to the store.`)
      }
    }
    if (own.length && r.risk === 'safe') r.risk = 'scripts'
    const hosts = new Set()
    for (const [n, f] of files) if (/\.(luau|js|html|css|json)$/i.test(n) && f.size < 4 << 20)
      for (const m of new TextDecoder().decode(await f.read()).matchAll(/\b(?:https?|wss?):\/\/([a-z0-9.-]+)/gi)) hosts.add(m[1].toLowerCase())
    r.hosts = [...hosts].sort().slice(0, 40)
  } catch (e) { no(`The zip could not be read: ${e.message}.`) }
  r.ok = !r.errors.length
  return r

  async function one(files, at, no, hm) {
    const f = files.get(at + 'app.json')
    if (!f) { no(`${at}app.json is missing.`); return null }
    let j
    try { j = JSON.parse(new TextDecoder().decode(await f.read()).replace(/^\ufeff/, '')) } catch (e) { no(`${at}app.json cannot be read: ${e.message}. Look for a comma or a quote that is missing or left over.`); return null }
    if (!j || typeof j !== 'object' || Array.isArray(j)) { no(`${at}app.json has to start with { and end with }.`); return null }
    for (const [k, [most, what]] of Object.entries(FIELDS)) {
      if (!at && k !== 'name') continue // the rest of its page is written on the site
      if (typeof j[k] !== 'string' || !j[k].trim()) no(`${at}app.json: "${k}" is missing. Put ${what}.`)
      else if (j[k].length > most) no(`${at}app.json: "${k}" is longer than ${most} letters.`)
    }
    if (at) page()
    if (j.restart !== undefined && typeof j.restart !== 'boolean') no(`${at}app.json: "restart" is true or false, without quotes.`)
    if (j.version === undefined) no(`${at}app.json: "version" is missing. Put "1.0" for the first one.`)
    else if (!goodVersion(j.version)) no(`${at}app.json: "version" must look like "1.0" or "1.2.1 beta".`)
    const size = async (n, w, h, must) => {
      const f = files.get(at + n)
      if (!f) { if (must) no(`${at}${n} is missing.`); return !must }
      const d = f.size < 8 << 20 ? png(await f.read()) : null
      if (!d) { no(`${at}${n} is not a PNG picture under 8 MB.`); return false }
      if (d[0] !== w || d[1] !== h) (must && n !== 'icon.png' && n !== 'tile.png' ? hm : no)(`${at}${n} is ${d[0]} x ${d[1]}; it should be ${w} x ${h}.`)
      return true
    }
    await size('icon.png', 256, 256, true)
    await size('tile.png', 256, 256, files.has(at + 'app.luau'))
    if (!at) {
      // zips from before the page was written on the site have it in here: it fills in the page, where it can be used
      const text = (k, n) => { if (typeof j[k] !== 'string' || j[k].length > n) delete j[k] }
      for (const [k, n] of [['subtitle', 60], ['developer', 60], ['category', 30], ['description', 1500], ['whats_new', 800], ['link', 300]]) text(k, n)
      if (!KINDS.includes(j.category)) delete j.category
      if (j.link && !address(j.link)) delete j.link
      if (!['app', 'game'].includes(j.kind)) delete j.kind
      const had = []
      for (const s of Array.isArray(j.screenshots) ? j.screenshots.slice(0, 8) : []) { const f = typeof s === 'string' && /^[\w-]+\.png$/.test(s) && files.get(s), d = f && f.size < 8 << 20 && png(await f.read()); if (d && d[0] === 384 && d[1] === 768) had.push(s) }
      if (had.length) j.screenshots = had; else delete j.screenshots
    }
    const shots = at ? j.screenshots ?? [] : []
    if (!Array.isArray(shots) || shots.length > 8 || shots.some(s => typeof s !== 'string' || !/^[\w-]+\.png$/.test(s))) no(`${at}app.json: "screenshots" is a list of up to 8 PNG names.`)
    else { for (const s of shots) await size(s, 384, 768, true) }
    const out = {}
    for (const k of ['id', 'name', 'subtitle', 'developer', 'category', 'kind', 'version', 'age', 'description', 'whats_new', 'updated', 'link', 'screenshots', 'restart', 'mod']) if (j[k] !== undefined) out[k] = j[k]
    return out

    function page() { // an app inside another has its words here
      if (j.developer !== undefined && (typeof j.developer !== 'string' || j.developer.length > 60)) no(`${at}app.json: "developer" is up to 60 letters. Leave it out to use the name of your account.`)
      if (!KINDS.includes(j.category)) no(`${at}app.json: "category" ${typeof j.category === 'string' && j.category.trim() ? `is “${j.category.slice(0, 40)}”, which is not one of them` : 'is missing'}. Put one of these: ${KINDS.join(', ')}.`)
      if (typeof j.description !== 'string' || j.description.trim().length < 20) no(`${at}app.json: "description" is ${j.description === undefined ? 'missing' : 'too short'}. Say what your app does, in 20 letters or more.`)
      else if (j.description.length > 1500) no(`${at}app.json: "description" is longer than 1500 letters.`)
      if (j.whats_new !== undefined && (typeof j.whats_new !== 'string' || j.whats_new.length > 800)) no(`${at}app.json: "whats_new" is not right.`)
      if (j.kind !== undefined && !['app', 'game'].includes(j.kind)) no(`${at}app.json: "kind" is "app" or "game".`)
      if (j.link !== undefined && j.link !== '' && !(typeof j.link === 'string' && address(j.link))) no(`${at}app.json: "link" must be a plain https:// address.`)
    }
  }
}
export const RISK = {
  safe: 'Runs inside the store. It cannot reach your files, the internet or the game.',
  scripts: 'Has scripts of its own that work with the game.',
  native: 'Has programs of its own (.dll, .asi, .exe, .bat or others). They can reach the whole PC, so these are looked at more closely.',
}
