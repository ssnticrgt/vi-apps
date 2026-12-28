// A mod's own release, as its maker packs it for GitHub, put into the folders the store takes. Its files stay as they are:
// only where they go is worked out here. Used in the browser of who connects a repository, and by the site for each new release.
import { THEIRS, goodVersion } from './check.mjs'
import { readZip, writeZip } from './zip.mjs'
const enc = s => new TextEncoder().encode(s), dec = b => new TextDecoder().decode(b)
const NOT = /\.(md|cmd|bat|ps1|sh|exe|config|html?|h|hpp|c|cpp|rs|py|pdb|lib|zip)$|(^|\/)(readme|licen[cs]es?|notice|changelog|credits|copying|third.?party|install|sha256sums)[^/]*(\/|$)/i
const LAW = /(^|\/)(LICEN[CS]E|NOTICE|COPYING|CREDITS|THIRD.?PARTY)[^/]*$/i
export const goodRepo = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(s) && !/\/\.{1,2}$/.test(s)
// "https://github.com/someone/mod/releases" or "someone/mod": someone/mod, or null
export function repoOf(s) {
  const m = String(s ?? '').trim().match(/^(?:(?:git\+)?(?:https?:\/\/)?(?:www\.)?github\.com\/|git@github\.com:)?([^/\s]+)\/([^/\s?#]+)(?:[/?#].*)?$/i), r = m && `${m[1]}/${m[2].replace(/\.git$/i, '')}`
  return goodRepo(r) ? r : null
}
// The version a release is: the one in its file's name, as one repository can have several mods, or else its tag's.
export function versionOf(tag, name = '') {
  for (const s of [name.replace(/\.[a-z]+$/i, ''), tag]) {
    const m = String(s).match(/(?:^|[^\d.a-z]|[^a-z\d]v|^v)(\d+(?:\.\d+){1,3})(?![\d])/i) ?? (s === tag ? String(s).match(/(\d+(?:\.\d+){0,3})/) : null); if (!m) continue
    const e = String(s).slice(m.index).match(/(alpha|beta)[ ._-]?(\d{1,3})?/i), v = m[1] + (e ? ` ${e[1].toLowerCase()}${e[2] ? ' ' + e[2] : ''}` : '')
    if (goodVersion(v)) return v
  }
  return null
}
// The name of a release's file without what changes in it, and the file of another release that goes by it.
export const pattern = name => name.replace(/v?\d+(\.\d+)+|(?<![a-z\d])v\d+/gi, '*')
export const usable = assets => assets.filter(a => /\.(zip|luau|asi)$/i.test(a.name) && !/linux|wine|proton|source|setup/i.test(a.name))
// The newest release that has it: a repository may take turns between several mods.
export function newest(list, asset) { for (const r of list) { const a = r.assets.find(a => pattern(a.name) === asset); if (a) return { ...r, asset: a } } return null }
// A release's file as readZip gives it; one that is no zip is alone in it.
export const unpack = async (name, bytes) => readZip(/\.zip$/i.test(name) ? bytes : await writeZip([[name, bytes]]))
// Where in the zip the game's folders are: { at, loose }[], the likeliest first. loose: files that lie there without one.
export function roots(names) {
  const by = new Map()
  for (const n of names) {
    const p = n.split('/'), i = p.findIndex((s, i) => i < p.length - 1 && /^(plugins|scripts|mods)$/i.test(s))
    if (i < 0 || p.slice(0, i).some(s => /^(source|src|docs?|tools|examples?|installer|setup|wine.*|linux.*)$/i.test(s))) continue
    const at = p.slice(0, i).map(s => s + '/').join(''); by.set(at, (by.get(at) ?? 0) + 1)
  }
  if (by.size) return [...by].map(([at, n]) => ({ at, loose: '', n })).sort((a, b) => a.at.split('/').length - b.at.split('/').length || b.n - a.n).slice(0, 12)
  for (const [kind, to] of [[/\.asi$/i, 'plugins'], [/\.luau$/i, 'scripts']]) {
    const l = names.filter(n => kind.test(n) && !NOT.test(n)).map(n => n.slice(0, n.lastIndexOf('/') + 1)).sort((a, b) => a.length - b.length)
    if (l.length) return [{ at: l[0], loose: to, n: l.length }]
  }
  return []
}
// The folders that were chosen once, in another release: their names may have the version in them. null: one is not there.
export function same(found, was) {
  const l = was.map(w => found.find(r => r.loose === w.loose && pattern(r.at) === w.at)); return l.length && l.every(Boolean) ? l : null
}
// files: of readZip. from: of roots(). The mod's own files by where they go in the runner's folder, and what was left out.
export function gather(files, from) {
  const all = { own: new Map(), theirs: [], law: new Map() }
  for (const r of from) { const g = one(files, r); all.theirs.push(...g.theirs); for (const k of ['own', 'law']) for (const [n, f] of g[k]) if (!all[k].has(n)) all[k].set(n, f) }
  return all
}
function one(files, { at, loose }) {
  const own = new Map(), theirs = [], law = new Map()
  for (const [n, f] of files) {
    if (LAW.test(n) && (n.startsWith(at) || n.split('/').length <= 2)) { const l = n.slice(n.lastIndexOf('/') + 1); if (!law.has(l)) law.set(l, f) }
    if (!n.startsWith(at)) continue
    let to = n.slice(at.length)
    if (loose) { if (NOT.test(to)) continue; to = `${loose}/${to}` }
    else { const m = to.match(/^(plugins|scripts|mods)\/(.+)$/i); if (!m) continue; to = `${m[1].toLowerCase()}/${m[2]}` }
    if (THEIRS.test(to)) theirs.push(to); else own.set(to, f)
  }
  return { own, theirs, law }
}
// What its icon on the phone is called, and which plugin it needs, as far as the files tell.
export async function guess(own) {
  const names = [...own.keys()], apps = new Set(), plugins = names.filter(n => /^plugins\/[^/]+\.asi$/i.test(n)).map(n => n.slice(8))
  for (const n of names) { const m = n.match(/^scripts\/phone_kit\/apps\/([^/]+)\//i); if (m) apps.add('pk_' + m[1]) }
  const kit = apps.size > 0
  for (const [n, f] of own) if (/\.luau$/i.test(n) && f.size < 4 << 20) for (const m of dec(await f.read()).matchAll(/app_add\s*[(,]\s*["']([\w.-]{1,60})["']/g)) apps.add(m[1])
  return { apps: [...apps], plugins: plugins.length ? plugins : [kit ? 'phone-kit.asi' : 'vise-luau.asi'] }
}
// The files of a zip the store takes: see writeZip. icon: PNG, 256 x 256
export function wrap({ own, law }, { id, name, version, plugin, phone_app }, icon) {
  const app = { id, name, version, mod: { label: name, plugin, phone_app } }
  return [[`${id}/app.json`, enc(JSON.stringify(app, null, 2) + '\n')], [`${id}/icon.png`, icon], ...[...law].map(([n, f]) => [`${id}/licenses/${n}`, f]), ...[...own].map(([n, f]) => [`${id}/files/${n}`, f])]
}
// A zip that is packed for the store already: the folder in it, or null
export function packed(files) {
  const tops = new Set([...files.keys()].map(n => n.split('/')[0])), [t] = tops
  return tops.size === 1 && files.has(`${t}/app.json`) && (files.has(`${t}/app.luau`) || [...files.keys()].some(n => n.startsWith(`${t}/files/`))) ? t : null
}
export const plain = s => String(s ?? '').replace(/<!--[^]*?-->/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/^#{1,6}\s*/gm, '').replace(/(\*\*|__|`)/g, '').replace(/^\s*[*+-]\s+/gm, '- ').trim()
