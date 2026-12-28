// The places a maker can link to from their page. Each only takes addresses of its own site; `website` takes any.
const at = (label, hosts, name) => ({ label, hosts, name })
export const PLACES = {
  discord: at('Discord', ['discord.gg', 'discord.com', 'discordapp.com']), youtube: at('YouTube', ['youtube.com', 'youtu.be'], n => `youtube.com/@${n}`), tiktok: at('TikTok', ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'], n => `tiktok.com/@${n}`),
  instagram: at('Instagram', ['instagram.com'], n => `instagram.com/${n}`), x: at('X', ['x.com', 'twitter.com'], n => `x.com/${n}`), twitch: at('Twitch', ['twitch.tv'], n => `twitch.tv/${n}`),
  github: at('GitHub', ['github.com'], n => `github.com/${n}`), kofi: at('Ko-fi', ['ko-fi.com'], n => `ko-fi.com/${n}`), website: at('Website', null),
}
const bare = h => h.replace(/^(www|m)\./, '')
// A plain https address, or null: no other kind, no name before an @, no port, so that what is read is where it leads.
export function address(s) {
  let u; try { u = new URL(s) } catch { return null }
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*$/.test(u.hostname) && u.href.length <= 300 && /^[\x21-\x7e]+$/.test(u.href) && !/["'<>\\^`{|}]/.test(u.href) ? u : null
}
// The same of what somebody typed or pasted, which may lack its https://, have http:// or come with a name in front of it.
export function typed(s) {
  s = String(s ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').trim().replace(/^[<("“]+|[>)"”]+$/g, '')
  if (/\s/.test(s)) { const l = s.match(/https?:\/\/\S+/gi) ?? []; if (l.length !== 1) return null; s = l[0] }
  s = s.replace(/^(https?:\/\/)+(?=https?:\/\/)/i, '').replace(/^http:/i, 'https:').replace(/^\/\//, '')
  return address(/^[a-z][a-z\d+.-]*:(?!\d)/i.test(s) ? s : 'https://' + s)
}
// What somebody typed for a place: its address, '' for nothing, null when it is not one of that place.
export function place(kind, text) {
  const p = Object.hasOwn(PLACES, kind) ? PLACES[kind] : null, s = String(text ?? '').trim().slice(0, 300)
  if (!p) return null
  if (!s) return ''
  if (p.name && /^@?[\w.-]{2,40}$/.test(s) && !p.hosts.some(h => s.toLowerCase().startsWith(h))) return 'https://' + p.name(s.replace(/^@/, ''))
  const u = typed(s)
  if (!u || (p.hosts && (!p.hosts.includes(bare(u.hostname)) || u.pathname === '/'))) return null
  return u.origin + u.pathname + (p.hosts ? '' : u.search)
}
// The addresses in a text: [text, address or null][]
export function split(s) {
  const out = []; let from = 0
  for (const m of String(s).matchAll(/https:\/\/[^\s<>"]+/g)) {
    const raw = m[0].replace(/[.,;:!?'’”)\]]+$/, ''), u = address(raw)
    if (!u) continue
    out.push([s.slice(from, m.index), null], [raw, u]); from = m.index + raw.length
  }
  return [...out, [s.slice(from), null]].filter(x => x[0])
}
