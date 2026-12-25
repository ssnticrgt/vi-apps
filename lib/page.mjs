// The frame of every page, and the small things pages are made of.
import { readFileSync } from 'node:fs'
import { face } from './faces.mjs'
import { split } from './links.mjs'
export const site = JSON.parse(readFileSync('site.json', 'utf8'))
export const e = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const mb = n => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`
export const count = n => n < 1000 ? String(n) : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, '')}K` : `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`
export const lines = s => String(s ?? '').split('\n').filter(l => l.trim()).map(l => `<p>${e(l)}</p>`).join('')
// What people wrote, with its links. They say where they lead, and count for nothing in search engines.
export const rich = s => String(s ?? '').split('\n').filter(l => l.trim()).map(l => `<p>${split(l).map(([t, u]) => { if (!u) return e(t); const w = (u.host + u.pathname + u.search).replace(/\/$/, ''); return `<a href="${e(u.href)}" target="_blank" rel="nofollow ugc noopener noreferrer">${e(w.length > 60 ? w.slice(0, 59) + '…' : w)}</a>` }).join('')}</p>`).join('')
export const day = d => { d = new Date(d); return `<time datetime="${d.toISOString()}">${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time>` }
export const many = (n, one, more = one + 's') => `${count(n)} ${n === 1 ? one : more}`
export const pic = (chosen, name, size = 36) => `<img class="face" src="/img/a/${face(chosen, name)}.svg" alt="" width="${size}" height="${size}">`
// side: the menu of the dashboard, which then stands beside the page.
export const page = (path, title, about, body, { image, data = '', side = '' } = {}) => {
  const nav = [['/', 'Apps'], ['/guide', 'Guide'], ['/dashboard', 'Create']]
  const full = path === '/' ? title : `${title} · ${site.name}`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(full)}</title>
<meta name="description" content="${e(about)}">
<meta property="og:title" content="${e(full)}">
<meta property="og:description" content="${e(about)}">${image ? `\n<meta property="og:image" content="https://vi-apps.vercel.app/${e(image)}">` : ''}
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#101114">
<link rel="icon" href="/img/logo.png">
<link rel="preload" href="/font/archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<script type="module" src="/app.js"></script>
</head>
<body${side ? ' class="dash"' : ''}${data}>
<a class="skip" href="#main">Skip to the page</a>
<header class="top"><div class="wrap">
<a class="brand" href="/"><img src="/img/logo.png" alt="" width="32" height="32">${e(site.name)}</a>
<nav aria-label="Main">${nav.map(([h, t]) => `<a href="${h}"${h === path || (side && h === '/dashboard') ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
<div id="me"><a class="go small" href="/login">Sign in</a></div>
</div></header>
${side ? `<div class="wrap split"><aside>${side}</aside>` : ''}
<main id="main"${side ? '' : ' class="wrap"'}>
${body}
</main>${side ? '</div>' : ''}
<footer><div class="wrap">
<p>${e(site.name)} is a fan-made catalogue for App Store VI, a mod. It has nothing to do with Rockstar Games, Take-Two or Apple. Every app belongs to its maker.</p>
<p><a href="${e(site.discord)}">Discord</a> <a href="https://github.com/${e(site.repo)}">GitHub</a> <a href="/guide#rules">Rules</a> <a href="/guide#accounts">Your data</a></p>
</div></footer>
</body>
</html>
`
}
// A form that app.js sends to /api/<what>. What went wrong shows up in it.
export const form = (what, inside, button, { cls = '', ask = '', quiet = false } = {}) => `<form data-do="${what}" class="${cls}"${ask ? ` data-ask="${e(ask)}"` : ''}>${inside}<p class="wrong" role="alert" hidden></p><button class="go${quiet ? ' quiet' : ''}">${button}</button></form>`
export const field = (name, label, attrs = '', hint = '') => `<label class="field"><span>${label}</span><input name="${name}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`
export const area = (name, label, value, attrs = '', hint = '') => `<label class="field"><span>${label}</span><textarea name="${name}" ${attrs}>${e(value)}</textarea>${hint ? `<small>${hint}</small>` : ''}</label>`
export const hidden = (name, value) => `<input type="hidden" name="${name}" value="${e(value)}">`
// while the store that can do this is not out: site.json has its number as `soon`
export const soon = site.soon ? `<p class="note">This works from App Store VI ${e(site.soon)}, which is not out yet.</p>` : ''
