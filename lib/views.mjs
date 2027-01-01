// The pages that come from the database.
import { site, needs, e, mb, count, lines, day, many, rich, pic, page, form, field, area, hidden } from './page.mjs'
import { KINDS, frontPage, credit, newest } from './apps.mjs'
import { FACES, face } from './faces.mjs'
import { PLACES } from './links.mjs'
import { RISK } from '../tools/check.mjs'
import { publicKey } from './push.mjs'
import { DAYS, SINCE, LINKS } from './news.mjs'
const stars = n => n ? `<span class="rate" title="${n} of 5">★ ${n.toFixed(1)}</span>` : ''
// The picture of an app that has no cover of its own: the one on the store's front page, or its icon, large and out of focus.
const front = () => frontPage(), shown = a => a.cover || [...front().json.apps.featured, ...front().json.games.featured].find(f => f.app === a.id)?.image || ''
const art = a => shown(a) ? `<span class="art"><img src="/${e(shown(a))}" alt="" width="440" height="248" loading="lazy"></span>` : `<span class="art plain"><img src="/${e(a.icon)}" alt="" width="256" height="256" loading="lazy"></span>`
export const card = (a, href, under) => `<li class="app" data-words="${e([a.name, a.subtitle, a.developer, a.category, ...(a.parts ?? []).map(p => p.name)].join(' ').toLowerCase())}" data-kind="${e([a.category, ...(a.parts ?? []).map(p => p.category)].join('|'))}" data-n="${a.downloads ?? 0}" data-s="${a.rating ?? 0}"><a href="${href}">${art(a)}<span class="what"><img src="/${e(a.icon)}" alt="" width="52" height="52" loading="lazy"><span><b>${e(a.name)}</b>${under ?? `<small>${e(a.developer)}</small>`}</span></span>${under ? '' : `<span class="nums">${stars(a.rating) || '<span>No ratings</span>'}<span>${many(a.downloads ?? 0, 'download')}</span></span>`}</a></li>`

export function home(apps) {
  const kinds = [...new Set(apps.flatMap(a => [a.category, ...a.parts.map(p => p.category)]))].sort()
  const first = apps.filter(a => a.id === 'apple_music_vi'), own = front().json.today, posters = [...first, ...newest(apps, first.length ? 3 : 4)]
  const poster = a => { const t = own.find(t => t.app === a.id), pic = a.cover || (!t && a.icon); return `<li><a href="/app/${a.id}"${pic ? ` class="own${a.cover ? '' : ' bare'}"` : ''}>${pic ? `<img src="/${e(pic)}" alt="" width="880" height="496"><img src="/${e(pic)}" alt="" width="880" height="496">` : `<img src="/${e(t.image)}" alt="" width="464" height="540">`}<span><small>${first.includes(a) ? 'Now on your phone' : `New ${a.kind === 'game' ? 'game' : 'app'}`}</small><b>${e(first.includes(a) && t ? t.title : a.name)}</b>${first.includes(a) ? '' : `<i>${e(a.subtitle)}</i>`}</span></a></li>` }
  return page('/', `${site.name} · apps for the phone in GTA VI`, 'Apps and games made by players for the phone in GTA VI, one place to find them and to share your own.', `
<section class="hero"><h1>Apps for your phone in Leonida</h1>
<p>Made by players for App Store VI. A person looks at every one before it shows up here.</p>
<p class="acts"><a class="go" href="/download">Get App Store VI</a></p></section>
${posters.length ? `<ul class="posters">${posters.map(poster).join('')}</ul>` : ''}
<section id="apps">
<div class="bar"><h2>All apps</h2><label class="find"><span class="sr">Search apps</span><input id="find" type="search" placeholder="Search apps and makers" autocomplete="off"></label><label class="sort"><span class="sr">Order</span><select id="sort"><option value="">Newest</option><option value="n">Most downloaded</option><option value="s">Best rated</option></select></label></div>
<div class="chips" id="chips" role="group" aria-label="Kind"><button type="button" aria-pressed="true" data-kind="">All</button>${kinds.map(k => `<button type="button" aria-pressed="false" data-kind="${e(k)}">${e(k)}</button>`).join('')}</div>
<ul class="apps">${apps.map(a => card(a, `/app/${a.id}`)).join('')}</ul>
<p class="none" id="none" hidden>No app matches that. Try another word, or <a href="/guide">make it yourself</a>.</p>
</section>
${apps.filter(a => a.parts.length).map(a => `<section><h2>Inside ${e(a.name)}</h2><ul class="tiles">${a.parts.map(p => `<li><a href="/app/${a.id}#${e(p.id)}"><img src="/${e(p.icon)}" alt="" width="88" height="88" loading="lazy">${e(p.name)}</a></li>`).join('')}</ul></section>`).join('')}
<section class="make"><div><h2>Make one yourself</h2><p>One folder and one file of Lua. Start from an app that works, send it to your own phone in the game, and share it when it is ready.</p><p class="acts"><a class="go" href="/dashboard">Open the dashboard</a><a class="go quiet" href="/guide">Read the guide</a></p></div>
<div class="tpl" aria-hidden="true">${[1, 2, 3].map(n => `<img src="/img/template${n}.png" alt="" width="384" height="768" loading="lazy">`).join('')}</div></section>`)
}
const maker = a => a.owner_name ? `<a href="/u/${e(a.owner_name)}">${e(a.developer)}</a>` : e(a.developer)
function comment(c, replies = null) {
  return `<li id="c${c.id}" data-by="${e(c.name)}" data-id="${c.id}"><p class="who"><a href="/u/${e(c.name)}">${pic(c.avatar, c.name)}<b>${e(c.shown)}</b></a>${c.maker ? ' <span class="pill">Maker</span>' : ''}${c.stars && !c.maker ? ` <span class="rate" title="${c.stars} of 5">${'★'.repeat(c.stars)}</span>` : ''} <small>${day(c.created)}${c.version ? ` · version ${e(c.version)}` : ''}</small></p>${rich(c.body)}<p class="does" hidden><button type="button" class="link" data-act="${c.parent ? '' : 'reply'}">Reply</button><button type="button" class="link" data-act="report">Report</button><button type="button" class="link" data-act="uncomment">Delete</button></p>${replies?.length ? `<ul>${replies.map(r => comment(r)).join('')}</ul>` : ''}</li>`
}
export function app(a, versions, comments, others, by) {
  const live = versions.find(v => v.version === a.version), same = others.filter(o => o.id !== a.id && (a.owner ? o.owner === a.owner : o.developer === a.developer))
  const like = others.filter(o => o.id !== a.id && !same.includes(o)).sort((x, y) => (y.category === a.category) - (x.category === a.category) || y.downloads - x.downloads).slice(0, 6)
  const top = comments.filter(c => !c.parent), under = id => comments.filter(c => c.parent === id).reverse()
  const bars = [5, 4, 3, 2, 1].map(n => [n, by[n] ?? 0])
  const media = [...(shown(a) ? [`<img src="/${e(shown(a))}" alt="" width="880" height="496" class="wide">`] : []),
    ...a.videos.map((v, i) => `<button type="button" class="video" data-video="${e(v)}"><img src="https://i.ytimg.com/vi/${e(v)}/hqdefault.jpg" alt="" width="480" height="270" loading="lazy"><span>Play video ${a.videos.length > 1 ? i + 1 : ''}</span></button>`),
    ...a.shots.map((s, i) => `<img src="/${e(s)}" alt="${e(a.name)}, screenshot ${i + 1}" ${/w\.png$/.test(s) ? 'width="768" height="432"' : 'width="384" height="768"'} loading="lazy">`)]
  return page(`/app/${a.id}`, a.name, a.subtitle, `
<article class="one">
<header><img src="/${e(a.icon)}" alt="" width="112" height="112"><div><h1>${e(a.name)}</h1><p>${e(a.subtitle)}</p><p class="nums"><span>${maker(a)}</span><a href="#ratings">${a.rating ? `${stars(a.rating)} (${count(a.ratings)})` : 'No ratings'}</a><span>${many(a.downloads, 'download')}</span></p></div><p id="mine" hidden><a class="go quiet" href="/dashboard/app/${a.id}">Manage</a></p></header>
${a.id === 'leonida_link_vi' ? '<p class="note"><b>It works on your real phone too.</b> Talk to your friends, look at the market and sell your cars without the game. <a href="/leonida">Open Leonida Link</a></p>\n' : ''}${media.length ? `<div class="media" tabindex="0" role="group" aria-label="Pictures and videos">${media.join('')}</div>` : ''}
<div class="cols"><div>
<section><h2>About</h2>${lines(a.description)}</section>
${a.parts.length ? `<section><h2>${a.parts.length} apps in it</h2><ul class="parts">${a.parts.map(p => `<li id="${e(p.id)}"><img src="/${e(p.icon)}" alt="" width="56" height="56" loading="lazy"><div><b>${e(p.name)}</b><p>${e(p.description.split('\n')[0])}</p></div></li>`).join('')}</ul></section>` : ''}
${versions.length ? `<section id="changes"><h2>What’s new</h2>${versions.slice(0, 30).map((v, i) => `<details${i ? '' : ' open'}><summary><b>${e(v.version)}</b> <small>${day(v.created)} · ${many(v.downloads, 'download')}</small></summary>${lines(v.notes) || '<p>Nothing was written about this version.</p>'}</details>`).join('')}</section>` : ''}
<section id="ratings"><h2>Ratings</h2>
<div class="rating"><p class="big">${a.rating ? a.rating.toFixed(1) : '–'}<small>${many(a.ratings, 'rating')}</small></p><dl>${bars.map(([n, k]) => `<div><dt>${n} ★</dt><dd><meter min="0" max="${Math.max(1, a.ratings)}" value="${k}">${k}</meter></dd></div>`).join('')}</dl></div>
<div class="give" id="give" hidden><p>Your rating</p><div role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${many(n, 'star')}" aria-pressed="false">★</button>`).join('')}</div></div>
<p class="out"><a href="/login?next=/app/${a.id}">Sign in</a> to rate it and to comment.</p></section>
<section id="comments"><h2>${many(a.comments, 'comment')}</h2>
<div id="say" hidden>${form('comment', hidden('app', a.id) + area('body', 'Write a comment', '', 'rows="3" maxlength="1000" required', 'Links work: up to 3, starting with https://'), 'Send')}</div>
${top.length ? `<ul class="comments">${top.map(c => comment(c, under(c.id))).join('')}</ul>` : '<p class="dim">Nobody has written anything yet.</p>'}</section>
</div>
<aside class="panel">${live ? `<h2>Get it in the game</h2><p>Open the App Store on the phone, find ${e(a.name)} and press GET.</p><p>No App Store on your phone yet? <a href="/download">Get App Store VI</a></p>` : ''}
<dl class="facts"><div><dt>Kind</dt><dd>${e(a.category)}</dd></div><div><dt>Version</dt><dd>${e(a.version || '–')}</dd></div>${live ? `<div><dt>Size</dt><dd>${mb(live.size)}</dd></div>` : ''}<div><dt>Updated</dt><dd>${day(live?.created ?? a.updated)}</dd></div>${live ? `<div><dt>After GET</dt><dd>${a.restart || a.mod?.restart || /\.dll$/i.test(a.mod?.plugin ?? '') ? 'Start the game again' : 'Ready at once'}</dd></div>` : ''}${a.link ? `<div><dt>From</dt><dd><a href="${e(a.link)}" rel="nofollow noopener">${e(new URL(a.link).host)}</a></dd></div>` : ''}</dl>
<h3>On your PC</h3><p class="risk ${live?.risk ?? 'safe'}">${e(RISK[live?.risk ?? 'safe'])}</p>${live ? `<p><a href="${e(live.url)}">Download the zip</a> to look inside.</p>` : ''}</aside></div>
</article>
${same.length ? `<section><h2>More by ${e(a.developer)}</h2><ul class="apps">${same.map(o => card(o, `/app/${o.id}`)).join('')}</ul></section>` : ''}
${like.length ? `<section><h2>You might also like</h2><ul class="apps">${like.map(o => card(o, `/app/${o.id}`)).join('')}</ul></section>` : ''}`, { image: a.cover || a.icon, data: ` data-app="${a.id}"` })
}
const tiles = l => `<dl class="stats">${l.map(([k, v, more = '']) => `<div><dt>${k}</dt><dd>${v}</dd>${more ? `<dd class="dim">${more}</dd>` : ''}</div>`).join('')}</dl>`
export const profile = (u, apps) => page(`/u/${u.name}`, u.shown, `Apps by ${u.shown}`, `
<header class="person">${pic(u.avatar, u.name, 112)}<div><h1>${e(u.shown)}</h1>${u.about ? `<p>${e(u.about)}</p>` : ''}${Object.keys(u.links).length ? `<p class="places">${Object.keys(PLACES).filter(k => u.links[k]).map(k => `<a href="${e(u.links[k])}" target="_blank" rel="nofollow me noopener noreferrer">${e(k === 'website' ? new URL(u.links[k]).host : PLACES[k].label)}</a>`).join('')}</p>` : ''}<p class="nums"><span>Joined ${day(u.created)}</span><span>${many(apps.length, 'app')}</span><span>${many(apps.reduce((n, a) => n + a.downloads, 0), 'download')}</span></p></div></header>
${apps.length ? `<ul class="apps">${apps.map(a => card(a, `/app/${a.id}`)).join('')}</ul>` : '<p class="dim">No apps yet.</p>'}`)

// ---- your account: who you are, your game, your password
export const account = (u, phones) => page('/account', 'Your account', 'Your account', `
<header class="person">${pic(u.avatar, u.name, 112)}<div><h1>${e(u.shown)}</h1><p class="nums"><a href="/u/${e(u.name)}">See your page</a><a href="/dashboard">Creator dashboard</a></p></div></header>
<div class="forms">
<section><h2>Profile</h2>${form('about', `<fieldset class="faces"><legend>Your picture</legend>${FACES.map(f => `<label><input type="radio" name="avatar" value="${f}"${f === face(u.avatar, u.name) ? ' checked' : ''}><img src="/img/a/${f}.svg" alt="${f}" width="64" height="64"></label>`).join('')}</fieldset>` + area('about', 'About you', u.about, 'rows="2" maxlength="200"', 'Everyone sees both, on your page and beside your comments.') + `<fieldset class="links"><legend>Your links</legend><p class="dim">On your page, here and in the game. Type your name there or paste the address.</p><div class="two">${Object.entries(PLACES).map(([k, p]) => field('link_' + k, p.label, `value="${e(u.links[k] ?? '')}" maxlength="300" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${p.name ? '@name' : k === 'discord' ? 'discord.gg/…' : 'https://…'}"`)).join('')}</div></fieldset>`, 'Save')}</section>
<section id="game"><h2>Your game</h2>${phones.length ? `<ul class="rows">${phones.map(p => `<li><span>Connected ${day(p.since)}</span>${form('unlink', hidden('id', p.id), 'Disconnect', { quiet: true, ask: 'Disconnect this game?' })}</li>`).join('')}</ul><p class="acts"><a class="go quiet" href="/link">Connect another</a></p>` : '<p>Connect it to rate from the phone, and to try your own apps on it.</p><p class="acts"><a class="go" href="/link">Connect my game</a></p>'}</section>
<section><h2>Discord</h2>${u.discord_id
  ? `<p>Connected as <b>${e(u.discord_name)}</b>.${u.verified ? ' <span class="state live">Verified modder</span>' : ''}</p>${form('undiscord', '', 'Disconnect Discord', { quiet: true, ask: 'Disconnect Discord? If you are a verified modder you lose that link.' })}`
  : '<p>Link your Discord to the server. It is required to become a <b>verified modder</b> and get your own announcements channel for your mods.</p><p class="acts"><a class="go" href="/discord/start">Connect Discord</a></p>'}</section>
<section><h2>Security</h2>
<details${u.pass === '!' ? ' open' : ''}><summary>${u.pass === '!' ? 'Set a password' : 'Change your password'}</summary>${form('password', (u.pass === '!' ? '<p>You came in with your game. A password lets you in without it.</p>' : field('old', 'Password now', 'type="password" autocomplete="current-password" required')) + field('pass', 'New password', 'type="password" autocomplete="new-password" minlength="8" required'), u.pass === '!' ? 'Set it' : 'Change it')}</details>
<details><summary>Get a new recovery code</summary>${form('newcode', field('pass', 'Password', 'type="password" autocomplete="current-password" required', 'The code you have now stops working.'), 'Get a new code')}</details>
<details><summary>Delete your account</summary>${form('leave', '<p>Your comments and ratings go with it, and apps that are not in the store yet. Apps in the store stay unless you hide them first.</p>' + field('pass', 'Password', 'type="password" autocomplete="current-password" required'), 'Delete my account', { ask: 'Delete your account? This cannot be undone.' })}</details></section></div>`)

// ---- the dashboard. x: { u, waiting, app } what its menu needs
const dash = (x, path, title, body, script = '') => {
  const item = ([h, t, n]) => `<a href="${h}"${h === path || (path === '/dashboard/new' && h === '/dashboard/apps') || (path === `${at}/new` && h === `${at}/versions`) ? ' aria-current="page"' : ''}>${t}${n ? ` <b class="n">${n}</b>` : ''}</a>`, a = x.app, at = a && `/dashboard/app/${a.id}`
  const side = a ? `<a class="up" href="/dashboard/apps">All my apps</a><p class="which"><img src="/${e(a.icon)}" alt="" width="40" height="40"><b>${e(a.name)}</b></p><nav aria-label="${e(a.name)}">${[[at, 'Overview'], [at + '/page', 'Store page'], [at + '/versions', 'Versions'], [at + '/comments', 'Comments'], [at + '/settings', 'Settings']].map(item).join('')}</nav>`
    : `<nav aria-label="Dashboard">${[['/dashboard/apps', 'My apps'], ['/dashboard/comments', 'Comments'], ['/dashboard/test', 'Test on my phone']].map(item).join('')}</nav>${x.u.admin ? `<nav aria-label="Running the site"><small>Running the site</small>${[['/dashboard/review', 'Review', x.waiting], ['/dashboard/store', 'App Store VI'], ['/dashboard/announce', 'Announcements'], ['/dashboard/people', 'Accounts']].map(item).join('')}</nav>` : ''}`
  const p = page(path, title, 'Creator dashboard', body, { side })
  return script ? p.replace('</head>', `<script type="module" src="/${script}.js"></script>\n</head>`) : p
}
const D = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
// The bars of `days`, one for each: `word` is what they count.
function bars(days, word, label) {
  const top = Math.max(4, ...days.map(d => d.n)), W = 720, H = 150, w = W / days.length
  return `<svg class="chart" viewBox="0 -22 ${W} ${H + 50}" role="img" aria-label="${label}"><path class="grid" d="M0 .5H${W}M0 ${H / 2}H${W}M0 ${H}H${W}"/>${days.map((d, i) => { const h = d.n / top * H; return `<g><title>${D(d.day)}: ${many(d.n, word)}</title><rect class="hit" x="${(i * w).toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${H}"/>${d.n ? `<rect class="fill" x="${(i * w + 3).toFixed(1)}" y="${(H - Math.max(3, h)).toFixed(1)}" width="${(w - 6).toFixed(1)}" height="${Math.max(3, h).toFixed(1)}" rx="3"/>` : ''}</g>` }).join('')}<text x="0" y="${H + 22}">${D(days[0].day)}</text><text x="${W}" y="${H + 22}" text-anchor="end">Today</text><text x="${W}" y="-7" text-anchor="end">${top}</text></svg>`
}
function chart({ days, since }) {
  const sum = days.reduce((n, d) => n + d.n, 0)
  return `<section class="panel"><div class="bar"><h2>Downloads</h2><p class="dim">${many(sum, 'download')} in the last 30 days</p></div>
${bars(days, 'download', `Downloads a day over the last 30 days, ${sum} in all`)}
${since && since > days[0].day ? `<p class="dim">Day by day since ${D(since)}. What came before is only in the total.</p>` : !since ? '<p class="dim">The first day is still being counted.</p>' : ''}</section>`
}
const week = d => d.days.slice(-7).reduce((n, x) => n + x.n, 0)
const STATE = { pending: 'Waiting for review', approved: 'Approved, on its way', live: 'In the store', rejected: 'Not taken' }
const APP = { draft: 'Not in the store yet', live: 'In the store', hidden: 'Hidden' }
const badge = (k, t) => `<span class="state ${k}">${t}</span>`
const talk = (l, one) => l.length ? `<ul class="comments">${l.map(c => `<li id="c${c.id}"><p class="who"><a href="/u/${e(c.name)}">${pic(c.avatar, c.name)}<b>${e(c.shown)}</b></a>${c.stars ? ` <span class="rate" title="${c.stars} of 5">${'★'.repeat(c.stars)}</span>` : ''} <small>${one ? '' : `<a href="/dashboard/app/${c.app}/comments">${e(c.app_name)}</a> · `}${day(c.created)}${c.version ? ` · version ${e(c.version)}` : ''}</small>${c.answered ? badge('live', 'Answered') : ''}</p>${rich(c.body)}<div class="does"><details><summary>Reply</summary>${form('comment', hidden('app', c.app) + hidden('parent', c.id) + area('body', 'Your reply', '', 'rows="2" maxlength="1000" required'), 'Send')}</details>${form('report', hidden('id', c.id), 'Report', { cls: 'plain' })}</div></li>`).join('')}</ul>` : '<p class="dim">Nobody has written anything yet.</p>'
const total = (apps, k) => apps.reduce((n, a) => n + a[k], 0)
const average = apps => { const n = total(apps, 'ratings'); return n ? apps.reduce((s, a) => s + (a.rating ?? 0) * a.ratings, 0) / n : 0 }
const numbers = (apps, d) => tiles([['Downloads', count(total(apps, 'downloads')), `${count(week(d))} in the last 7 days`], ['Rating', stars(average(apps)) || '–', many(total(apps, 'ratings'), 'rating')], ['Comments', count(total(apps, 'comments'))]])
const start = phones => `<section class="panel"><h2>Your first app</h2><ol class="steps">
<li><b>Get the template.</b> It is an app that works. Change the words, the pictures and the buttons.<br><a href="/my_app.zip" download>Download it</a> or <a href="/guide">read the guide</a></li>
<li><b>Try it on your phone in the game.</b> Drop the zip here and it opens there.<br>${phones ? '<a href="/dashboard/test">Test on my phone</a>' : '<a href="/link">Connect your game first</a>'}</li>
<li><b>Upload it.</b> A person looks at it, then it is in the store for everyone.<br><a href="/dashboard/new">Upload a new app</a></li></ol></section>`
export const mine = (x, apps, news, phones) => dash(x, '/dashboard/apps', 'My apps', `
<div class="bar"><h1>My apps</h1><a class="go" href="/dashboard/new">Upload a new app</a></div>
${apps.length ? '' : start(phones)}${news.length ? `<section class="panel"><h2>On their way</h2><ul class="rows">${news.map(v => `<li><img src="/${e(v.icon)}" alt="" width="40" height="40"><span><a href="/dashboard/app/${v.app}/versions"><b>${e(v.name)}</b> ${e(v.version)}</a>${v.reason ? `<br><small>${e(v.reason)}</small>` : ''}</span>${badge(v.status, STATE[v.status])}</li>`).join('')}</ul></section>` : ''}
${apps.length ? `<ul class="apps">${apps.map(a => card(a, `/dashboard/app/${a.id}`, `<small>${many(a.downloads, 'download')}${a.rating ? ` · ★ ${a.rating.toFixed(1)}` : ''}</small>${badge(a.status, APP[a.status])}`)).join('')}</ul>` : ''}`)
export const said = (x, l) => dash(x, x.app ? `/dashboard/app/${x.app.id}/comments` : '/dashboard/comments', 'Comments', `<h1>Comments</h1>${talk(l, !!x.app)}`)
// on: players() of lib/active.mjs. null: nothing counts yet; false: it cannot be read now.
const played = on => !on ? `<section class="panel"><h2>Active users</h2><p class="dim">${on === null ? 'Nothing is counted yet.' : 'They cannot be read right now. Try again in a minute.'}</p></section>`
  : `<section id="users"><h2>Active users</h2>${tiles([['Today', count(on.today), 'since 00:00 UTC'], ['Yesterday', count(on.yesterday)], ['Last 7 days', count(on.week)], ['Last 30 days', count(on.month)]])}
<section class="panel"><h2>Each day</h2>${bars(on.days, 'user', `Active users a day over the last 30 days, ${on.month} different ones`)}
<p class="dim">Players who had your app installed on a day they played, once for each home network. App Store VI tells it from version ${SINCE} on, so older copies are missing here.</p></section></section>`
export const own = (x, versions, d, on = null) => { const a = x.app, live = versions.filter(v => v.status === 'live'), top = Math.max(1, ...live.map(v => v.downloads)); return dash(x, `/dashboard/app/${a.id}`, a.name, `
<div class="bar"><h1>${e(a.name)}</h1><p class="acts">${badge(a.status, APP[a.status])}${a.status === 'live' ? `<a class="go quiet" href="/app/${a.id}">See it in the store</a>` : ''}</p></div>
${a.status === 'draft' ? `<p class="note">${STATE[versions[0]?.status] ?? 'No version yet'}. You can get its <a href="/dashboard/app/${a.id}/page">store page</a> ready in the meantime.</p>` : `${numbers([a], d)}${played(on)}${chart(d)}
<section class="panel"><h2>By version</h2><table><thead><tr><th>Version</th><th>Date</th><th class="num">Downloads</th></tr></thead><tbody>${live.slice(0, 12).map(v => `<tr><td><b>${e(v.version)}</b></td><td>${day(v.created)}</td><td class="num">${count(v.downloads)}<meter min="0" max="${top}" value="${v.downloads}">${v.downloads}</meter></td></tr>`).join('')}</tbody></table></section>`}`) }
const repoPanel = (a, r) => r ? `<section class="panel" id="repo" data-app="${a.id}" data-repo="${e(r.repo)}"><div class="bar"><h2>GitHub</h2>${badge(r.note ? 'rejected' : 'live', r.note ? 'Needs a look' : 'Connected')}</div><p><a href="https://github.com/${e(r.repo)}" target="_blank" rel="noopener noreferrer">${e(r.repo)}</a>. New releases come in by themselves, a few times a day, and wait for review. In a hurry? Press Check now.</p>${r.note ? `<p class="wrong">${e(r.note)}</p>` : ''}<p class="dim">Last looked at ${day(r.checked)}. The file it takes: <code>${e(r.asset)}</code></p><div class="acts"><button type="button" class="go quiet" id="recheck">Check now</button>${form('disconnect', hidden('app', a.id), 'Disconnect', { cls: 'plain', ask: 'Disconnect it? The versions you have stay. New ones you upload yourself.' })}</div><p class="wrong" id="norecheck" role="alert" hidden></p></section>`
  : `<section class="panel"><h2>GitHub</h2><p>Is it on GitHub? Connect it, and your new releases come in by themselves.</p><p><a class="go quiet" href="/dashboard/app/${a.id}/new#github">Connect it</a></p></section>`
export const list = (x, versions, repo) => dash(x, `/dashboard/app/${x.app.id}/versions`, 'Versions', `
<div class="bar"><h1>Versions</h1><a class="go" href="/dashboard/app/${x.app.id}/new">Upload a new version</a></div>
${repoPanel(x.app, repo)}
${versions.map(v => `<section class="panel"><div class="bar"><h2>${e(v.version)}</h2>${badge(v.status, STATE[v.status])}</div><p class="dim">${day(v.created)} · ${mb(v.size)}${v.status === 'live' ? ` · ${many(v.downloads, 'download')}` : ''}</p>${v.reason ? `<p class="wrong">${e(v.reason)}</p>` : ''}${v.status === 'rejected' ? '' : form('notes', hidden('id', v.id) + area('notes', 'What’s new', v.notes, 'rows="3" maxlength="800"'), 'Save', { quiet: true })}${v.status === 'pending' ? form('withdraw', hidden('id', v.id), 'Take it back', { cls: 'plain', ask: 'Take this version back? Its zip is deleted.' }) : ''}</section>`).join('') || '<p class="dim">No versions yet.</p>'}`, repo ? 'repo' : '')
export const settings = x => { const a = x.app; return dash(x, `/dashboard/app/${a.id}/settings`, 'Settings', `<h1>Settings</h1><div class="forms">
${a.status !== 'draft' ? `<section class="panel"><h2>${a.status === 'hidden' ? 'Show it again' : 'Take it off the store'}</h2><p>${a.status === 'hidden' ? 'It is hidden now. Nobody can find or download it from the store.' : 'It is hidden, not deleted: you can bring it back. Whoever has it keeps it.'}</p>${form('hide', hidden('app', a.id) + hidden('hide', a.status === 'hidden' ? '' : '1'), a.status === 'hidden' ? 'Show it' : 'Hide it', { quiet: true })}</section>` : '<p>It is not in the store yet. To drop it, take its version back in <a href="/dashboard/app/' + a.id + '/versions">Versions</a>.</p>'}
<section class="panel"><h2>Its name in files</h2><p><code>${a.id}</code> is the folder in your zip. It cannot be changed.</p></section>
${x.u.admin ? `<section class="panel"><h2>Whose it is</h2>${form('give', hidden('app', a.id) + field('to', 'Account', `value="${e(a.owner_name ?? '')}" autocomplete="off"`, 'That account can edit and update it. Empty: nobody’s. Now shown as ' + e(a.developer) + '.'), 'Hand it over', { quiet: true })}</section>` : ''}</div>`) }
const git = (about, code = '', a) => `<section class="panel" id="github"><h2>Or take it from GitHub</h2><p>${about}</p>
<form class="ask" id="repo"><label class="field"><span>Repository</span><input name="repo" placeholder="github.com/you/your-mod" autocomplete="off" autocapitalize="none" spellcheck="false" required></label><button class="go quiet">Find it</button></form>${code}
<form id="how" data-name="${e(a?.name ?? '')}" data-icon="${e(a?.icon ?? '')}" hidden></form><p class="wrong" id="norepo" role="alert" hidden></p><p class="dim" id="wait" role="status" hidden></p></section>`
export const test = (x, phones) => dash(x, '/dashboard/test', 'Test on my phone', `
<h1>Test on my phone</h1><p class="lead">Drop your zip and it is on your phone in the game a few seconds later. Nobody else gets it.</p>${needs}
${phones ? '' : '<p class="note"><b>Your game is not connected yet.</b> <a href="/link">Connect it first</a>.</p>'}
<div class="drop" id="drop"><input id="zip" type="file" accept=".zip,application/zip"><label for="zip"><b>Choose your zip</b><span>or drop it here, up to 50 MB</span></label></div>
${git('We take the file of your newest release, pre-releases too, so you can try one before everyone gets it. Nothing to add to your repository.')}
<div id="result" aria-live="polite"></div>
<section class="panel"><h2>Sent</h2><ul class="rows" id="sent"><li>Nothing yet.</li></ul></section>
<section class="panel"><h2>In the game</h2><ol class="steps"><li>Open the App Store on the phone and press Y.</li><li>Open your name and turn on <b>Receive My Test Apps</b>. It stays on until you turn it off.</li><li>An app made with the template opens by itself. One with files of its own asks first, in the store.</li></ol></section>`, 'tryout')
// What the page of an app says, to be changed: on the store page, and right after a zip was chosen.
const picture = (k, label, hint, v) => `<div class="pic ${k}" data-pic="${k}"><span>${label}</span><img src="${v ? '/' + e(v) : ''}" alt=""${v ? '' : ' hidden'}><label class="go quiet">Choose a picture<input type="file" accept="image/*" class="sr"></label><button type="button" class="link" data-adjust hidden>Adjust</button>${k === 'cover' ? `<button type="button" class="link" data-clear${v ? '' : ' hidden'}>Take it off</button>` : ''}<small>${hint}</small>${hidden(k, v)}</div>`
const gallery = (shots, label) => `<div class="field"><span>${label}</span><ul class="shotlist" id="shotlist"></ul><label class="go quiet">Add ${label.toLowerCase()}<input type="file" id="addshots" accept="image/*" multiple class="sr"></label><small>Up to 8. Pictures of the whole game stay wide and pictures of the phone upright; press Adjust to choose what shows.</small>${hidden('shots', JSON.stringify(shots))}</div>`
const EMPTY = { name: '', subtitle: '', developer: '', category: '', kind: 'app', description: '', link: '', videos: [], icon: '', cover: '', shots: [] }
const words = (a, by) => { const kinds = !a.category || KINDS.includes(a.category) ? KINDS : [a.category, ...KINDS]; return `<div class="pics">${picture('icon', 'Icon', '256 x 256. The corners are rounded for you.', a.icon)}${picture('cover', 'Banner', 'Optional, 880 x 496 or any wide picture. It is on its page and on the front of the store.', a.cover)}</div>
${field('name', 'Name', `value="${e(a.name)}" maxlength="40" required`)}${field('subtitle', 'Subtitle', `value="${e(a.subtitle)}" maxlength="60" required`)}
<div class="two"><label class="field"><span>Category</span><select name="category" required>${a.category ? '' : '<option value="">Choose one</option>'}${kinds.map(k => `<option${k === a.category ? ' selected' : ''}>${e(k)}</option>`).join('')}</select></label><label class="field"><span>It is</span><select name="kind"><option value="app">An app</option><option value="game"${a.kind === 'game' ? ' selected' : ''}>A game</option></select></label></div>
${area('description', 'Description', a.description, 'rows="8" maxlength="1500" required')}
${gallery(a.shots, 'Screenshots')}
${area('videos', 'Videos', a.videos.map(v => `https://youtu.be/${v}`).join('\n'), 'rows="2" spellcheck="false"', 'Optional. Up to 4 YouTube links, one on each line.')}
<div class="two">${field('developer', 'Maker', `value="${e(credit(a) ?? '')}" maxlength="60" placeholder="${e(by)}"`, 'Optional. Empty: the name of the account.')}${field('link', 'Its page elsewhere', `value="${e(a.link)}" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="300" placeholder="https://"`, 'Optional.')}</div>` }
const look = by => `<aside class="look" aria-label="Preview"><p class="dim">On the phone</p><div class="screen" data-by="${e(by)}"><img data-v="cover" alt="" hidden><div class="top-row"><img data-v="icon" alt=""><div><b data-v="name"></b><span data-v="subtitle"></span><i>GET</i></div></div><div class="strip" data-v="shots"></div><p data-v="description"></p><p class="by"><span data-v="developer"></span><small>Developer</small></p><dl><div><dt>Category</dt><dd data-v="category"></dd></div></dl></div></aside>`
export const send = x => { const a = x.app, by = a?.owner_shown ?? x.u.shown; return dash(x, a ? `/dashboard/app/${a.id}/new` : '/dashboard/new', a ? 'Upload a new version' : 'Upload a new app', `
<h1>${a ? 'Upload a new version' : 'Upload a new app'}</h1>
<ol class="track" id="track"><li aria-current="step">Your zip</li><li>Its store page</li><li>Review</li></ol>
<div id="one"><p class="lead">${a ? `The zip of ${e(a.name)}, with a higher version in app.json.` : 'It is checked in your browser first, so you can try as often as you like.'}</p>
<div class="drop" id="drop"><input id="zip" type="file" accept=".zip,application/zip"><label for="zip"><b>Choose your zip</b><span>or drop it here</span></label></div>
${git('Your mod’s folders stay as they are: we make the package from your newest release. Later releases come in by themselves.', `
<div id="code" hidden><h3>Is it yours?</h3><p>Add this file to it, so nobody else can send your mod. The code is only for your account, and it has to stay there.</p><p><code id="codefile"></code> with <code id="codetext"></code></p><p class="acts"><a class="go" id="addcode" target="_blank" rel="noopener noreferrer">Add it on GitHub</a><button type="button" class="go quiet" id="added">I added it</button></p></div>`, a)}</div>
<div id="result" aria-live="polite"></div>
<div class="editor" id="two" hidden><form id="sendit" data-app="${a?.id ?? ''}">
<p class="lead" id="intro"></p>
${words(EMPTY, by)}${area('notes', 'What’s new in this version', '', 'rows="3" maxlength="800"', 'Optional.')}
<label class="tick"><input type="checkbox" id="own"><span>I made this, or its maker lets me share it, and it follows the <a href="/guide#rules" target="_blank">rules</a>.</span></label><p class="wrong" id="wrong" role="alert" hidden></p><progress id="bar" max="100" hidden></progress>
<p class="acts"><button class="go">Send it to review</button><button type="button" class="link" id="another">Choose another zip</button></p><p class="dim">This page is kept here, not in your zip. You can change it whenever you like without uploading again.</p></form>${look(by)}</div>
${a ? '' : `<section class="panel" id="next"><h2>What happens next</h2><ol class="steps"><li>You see its store page and change what you like.</li><li>A person looks at the app. You see how it goes in My apps.</li><li>Once approved it is in the store, on the site and in the game.</li></ol><p>No app yet? <a href="/my_app.zip" download>Get the template</a>. Stuck? Ask on <a href="${e(site.discord)}">Discord</a>.</p></section>`}`, 'submit') }
export function edit(x) {
  const a = x.app, by = a.owner_shown ?? a.developer
  return dash(x, `/dashboard/app/${a.id}/page`, 'Store page', `
<h1>Store page</h1><p class="lead">What you change shows up on the site at once, and in the game the next time the store is opened. Your zip has none of this, so there is nothing to upload again.</p>
<div class="editor">${form('edit', hidden('app', a.id) + words(a, by), 'Save')}${look(by)}</div>`)
}
export function review(x, waiting, approved, reports) {
  const one = v => { const f = v.found; return `<li class="panel"><header><img src="/${e(v.icon)}" alt="" width="76" height="76"><div><h3>${e(v.name)} ${e(v.version)}</h3><p>${e(v.subtitle)}</p><p><small>by ${v.owner_name ? `<a href="/u/${e(v.owner_name)}">${e(v.owner_shown)}</a>` : 'nobody'} · ${v.was ? `update of ${e(v.was)}` : '<b>new app</b>'}${v.developer && v.developer !== v.owner_shown ? ` · says it is by <b>${e(v.developer)}</b>` : ''} · ${mb(v.size)} · ${day(v.created)}</small></p></div></header>
<p class="risk ${v.risk}">${e(RISK[v.risk])}</p>${f.natives?.length ? `<div class="natives"><p><b>Runs with full access to the PC of everyone who gets it.</b> Look each one up before you approve; if VirusTotal does not know it, download the zip and upload the file there.</p><ul>${f.natives.map(n => `<li><code>${e(n.name)}</code> <a href="https://www.virustotal.com/gui/file/${e(n.sha256)}" target="_blank" rel="noopener noreferrer">VirusTotal</a></li>`).join('')}</ul></div>` : ''}${f.hosts?.length ? `<p><b>Addresses it mentions:</b> ${f.hosts.map(h => `<code>${e(h)}</code>`).join(' ')}</p>` : ''}${f.from ? `<p><b>From GitHub:</b> <a href="https://github.com/${e(f.from.repo)}/releases/tag/${e(f.from.tag.split('/').map(encodeURIComponent).join('/'))}" target="_blank" rel="noopener noreferrer">${e(f.from.repo)} ${e(f.from.tag)}</a>${f.from.auto ? '. It came in by itself' : ''}</p>` : ''}${v.link ? `<p><b>Links to</b> <code>${e(v.link)}</code></p>` : ''}${f.restart || f.mod?.restart ? '<p>Needs the game to start again.</p>' : ''}${f.warnings?.length ? `<p>${f.warnings.map(e).join('<br>')}</p>` : ''}
<details><summary>Page and ${f.count} files</summary>${lines(v.description)}${v.notes ? `<p><b>What’s new:</b></p>${lines(v.notes)}` : ''}<div class="media">${v.shots.map(s => `<img src="/${e(s)}" alt="" width="384" height="768" loading="lazy">`).join('')}</div><ul class="files">${(f.files ?? []).map(x => `<li><code>${e(x.name)}</code> ${mb(x.size)}</li>`).join('')}</ul><p><small>sha256 <code>${e(v.sha256)}</code></small></p></details>
<div class="acts">${form('approve', hidden('id', v.id), 'Approve', { ask: `Publish ${v.name} ${v.version}?${f.natives?.length ? ' It has programs or .dll or .asi files: did you check them?' : ''}` })}${v.size <= 100 << 20 ? form('tryit', hidden('id', v.id), 'Send to my phone', { quiet: true, ask: f.natives?.length ? 'It has programs or .dll or .asi files, which run on your PC. Did you check them?' : undefined }) : ''}<a class="go quiet" href="${e(v.url.startsWith('https:') ? v.url : '#')}">Download</a></div>
${v.size > 100 << 20 ? '<p class="dim">Too large to send to your phone: download it and copy it in.</p>' : ''}<details class="no"><summary>Do not take it</summary>${form('reject', hidden('id', v.id) + field('reason', 'Why not', 'maxlength="300" required', 'Its maker reads this.'), 'Send it back', { quiet: true })}</details></li>` }
  return dash(x, '/dashboard/review', 'Review', `
<h1>Review</h1><section class="panel" id="notify" data-key="${e(publicKey())}"><h2>Notifications</h2><p aria-live="polite">Looking at this browser…</p><div class="acts"><button class="go" data-on hidden>Turn on here</button><button class="go quiet" data-test hidden>Send a test</button><button class="go quiet" data-off hidden>Turn off here</button></div></section>${approved.length ? `<p class="note">On their way to the store, within about 15 minutes: ${approved.map(v => `${e(v.name)} ${e(v.version)}`).join(', ')}. In a hurry? <a href="https://github.com/${site.repo}/actions/workflows/publish.yml">Press “Run workflow” on GitHub</a>.</p>` : ''}
<section><h2>${many(waiting.length, 'version')} waiting</h2>${waiting.length ? `<ul class="cards">${waiting.map(one).join('')}</ul>` : '<p>Nothing to look at.</p>'}</section>
<section><h2>${many(reports.length, 'reported comment')}</h2>${reports.length ? `<ul class="cards">${reports.map(c => `<li class="panel"><p><b>${e(c.shown)}</b> on <a href="/app/${c.app}#c${c.id}">${e(c.app)}</a> · ${many(c.n, 'report')}</p>${rich(c.body)}<div class="acts">${form('uncomment', hidden('id', c.id), 'Delete it')}${form('fine', hidden('id', c.id), 'It is fine', { quiet: true })}</div></li>`).join('')}</ul>` : '<p>None.</p>'}</section>`, 'notify').replace('</head>', '<link rel="manifest" href="/app.webmanifest">\n<link rel="apple-touch-icon" href="/img/app192.png">\n</head>')
}
// Leonida Link VI on a phone: the frame; site/leonida.js does the rest
// code: from the picture in the game. The app that is put on the home screen starts with it, as an iPhone keeps its cookies apart
export const leonidaApp = code => ({ id: '/leonida', name: 'Leonida Link VI', short_name: 'Leonida Link', description: 'Friends, cars and money from GTA VI, on your phone.', start_url: '/leonida?app=1' + (code ? '&code=' + code : ''), scope: '/', display: 'standalone', orientation: 'portrait', background_color: '#ffd426', theme_color: '#ffd426',
  icons: [['192', 'any'], ['512', 'any'], ['512', 'maskable']].map(([n, purpose]) => ({ src: `/img/leonida${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose })) })
export const leonida = code => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>Leonida Link VI</title>
<meta name="robots" content="noindex, nofollow">
<meta name="description" content="Friends, cars and money from GTA VI, on your phone.">
<meta name="theme-color" content="#f1f1ed" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0c0c0d" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/img/leonida192.png">
<link rel="apple-touch-icon" href="/img/leonida192.png">
<link rel="manifest" href="/leonida.webmanifest${code ? `?code=${code}` : ''}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Leonida Link">
<link rel="preload" href="/font/archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/leonida.css">
<script src="/leonida-first.js"></script>
<script type="module" src="/leonida.js"></script>
</head>
<body data-key="${publicKey()}" data-v="${e(process.env.VERCEL_DEPLOYMENT_ID ?? 'dev')}">
<header id="top"><h1>Leonida Link</h1></header>
<main id="app"><p class="dim">One moment…</p><noscript><p>This page needs JavaScript.</p></noscript></main>
<nav id="tabs" aria-label="Main"></nav>
</body>
</html>
`
// what players reported in Leonida Link VI
export const reports = (x, l) => dash(x, '/dashboard/leonida', 'Leonida Link', `
<h1>Leonida Link</h1><p class="lead">What players reported. To shut an account out, go to <a href="/dashboard/people">Accounts</a>.</p>
${l.length ? l.map(r => `<section class="panel"><p><b>${e(r.about_shown)}</b>, a ${r.what === 'message' ? 'message' : 'car for sale'}. Reported by ${e(r.by_shown)}, ${day(r.created)}</p>${r.body ? `<blockquote>${lines(r.body)}</blockquote>` : ''}${r.photo ? `<img src="/api/leonida/photo/${e(r.photo)}" alt="The photo that was reported" width="480" height="270">` : ''}
<div class="acts">${form('leonida', hidden('id', r.id) + hidden('what', 'remove'), 'Remove it', { ask: 'Remove it for everyone?' })}${form('leonida', hidden('id', r.id) + hidden('what', 'keep'), 'Nothing wrong', { quiet: true })}</div></section>`).join('') : '<p class="note">Nothing was reported.</p>'}`)
export const people = (x, l) => dash(x, '/dashboard/people', 'Accounts', `
<h1>Accounts</h1><div class="forms"><section class="panel">${form('person', field('name', 'Account', 'required autocomplete="off" list="names"') + `<datalist id="names">${l.map(p => `<option value="${e(p.shown)}">`).join('')}</datalist>` + '<label class="field"><span>What to do</span><select name="what"><option value="trust">Trust: may send programs and larger zips</option><option value="untrust">Do not trust any more</option><option value="code">Give a new recovery code</option><option value="ban">Shut out, and delete its comments</option><option value="unban">Let back in</option></select></label>', 'Do it', { quiet: true, ask: 'Sure?' })}</section></div>
<section><h2>The newest ${l.length}</h2><div class="table"><table><thead><tr><th>Account</th><th>Joined</th><th class="num">Apps</th><th class="num">Comments</th><th></th></tr></thead><tbody>${l.map(p => `<tr><td><a class="face-name" href="/u/${e(p.name)}">${pic(p.avatar, p.name, 28)}${e(p.shown)}</a></td><td>${day(p.created)}</td><td class="num">${p.apps}</td><td class="num">${p.comments}</td><td>${p.banned ? badge('rejected', 'Shut out') : p.admin ? badge('live', 'Runs the site') : p.trusted ? badge('live', 'Trusted') : ''}</td></tr>`).join('')}</tbody></table></div></section>`)
// ---- App Store VI itself: where everyone gets it, and where its versions are published
export const download = v => page('/download', 'Get App Store VI', 'App Store VI: an app store for the phone in GTA VI on PC. Free.', `
<div class="get"><section class="start"><div><h1>Get App Store VI</h1><p class="lead">The mod that puts the App Store on your phone in GTA VI. It comes empty and small: you get the apps in the game.</p>${v ? `<p class="acts"><a class="go" href="${e(v.url)}">Download ${e(v.version)}</a><span class="dim">${mb(v.size)} zip, free</span></p>` : `<p><b>It comes out soon.</b> The day is told on <a href="${e(site.discord)}">Discord</a>.</p>`}</div>
<div class="shots">${[1, 2].map(n => `<img src="/img/store${n}.webp" alt="App Store VI, ${['its apps', 'the page of an app'][n - 1]}" width="392" height="784">`).join('')}</div></section>
${v?.notes ? `<section><h2>What’s new in ${e(v.version)}</h2>${lines(v.notes)}</section>` : ''}
<section><h2>Before you start</h2><ul><li>GTA VI 1.0.2.1 on PC</li><li>VODKA, with <a href="https://github.com/letilav0/VISE/releases/latest">VISE 0.9.9</a> or newer</li><li>Microsoft Edge WebView2. Windows 11 already has it</li></ul></section>
<section><h2>Install</h2><ol class="flow">
<li><h3>Close the game and unpack the zip</h3></li>
<li><h3>Copy three folders</h3><p>Put <code>plugins</code>, <code>scripts</code> and <code>AppStoreVI</code> in your VODKA folder, where <code>vodka.exe</code> is. Say yes to merge and replace.</p></li>
<li><h3>Start the game and take out the phone</h3><p>App Store is on the home screen. Choose an app, then GET.</p></li></ol>
<p class="note">Some apps need one more step after GET, such as signing in. <code>INSTALL.txt</code> in the zip has it for each one, and <code>INSTALAR.txt</code> has it in Spanish.</p></section>
<section><h2>Update or remove it</h2><p>It updates itself while you play, and says when it is done. Coming from 0.2.0? Copy this one over it: your apps stay.</p><p>To remove it, first remove your apps in the store. Then close the game and delete <code>plugins\\AppStoreVI.asi</code>, <code>scripts\\app_store_vi</code> and <code>AppStoreVI</code>.</p><p>Something does not work? Ask on <a href="${e(site.discord)}">Discord</a>.</p></section></div>`)
// What everyone with the store is told: lib/news.mjs
const notice = n => `<fieldset class="part"><legend>The notification</legend>${field('title', 'Title', `value="${e(n.title)}" maxlength="60" required autocomplete="off"`)}${area('body', 'Short text', n.body, 'rows="3" maxlength="200" required', 'Up to 200 letters. No emoji: the game cannot write them.')}</fieldset>
<fieldset class="part"><legend>Its page in the store</legend><p class="dim">All of it is optional. The notification opens this page.</p>
<div class="pics">${picture('cover', 'Banner', '880 x 496 or any wide picture.', n.cover)}</div>
${area('info', 'More about it', n.info, 'rows="8" maxlength="3000"', 'Up to 3000 letters. An empty line starts a new part.')}
${gallery(n.shots, 'Photos')}
<fieldset class="links"><legend>Links</legend><p class="dim">They open in the player’s browser. One to an app or a maker of this site opens inside the store.</p>${Array.from({ length: LINKS }, (_, i) => `<div class="two">${field('label' + i, `Link ${i + 1}: what it says`, `value="${e(n.links[i]?.label ?? '')}" maxlength="40" autocomplete="off" ${i ? '' : 'placeholder="Join the Discord"'}`)}${field('url' + i, 'Address', `value="${e(n.links[i]?.url ?? '')}" maxlength="300" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://"`)}</div>`).join('')}</fieldset>
</fieldset>`
const inGame = `<aside class="look" aria-label="Preview"><p class="dim">The notification</p><div class="toast-game"><img src="/img/logo.png" alt="" width="44" height="44"><div><b data-v="title" data-no="Title"></b><p data-v="body" data-no="Short text"></p></div></div><p class="dim">Its page</p><div class="screen notice"><img data-v="cover" alt="" hidden><h3 data-v="title" data-no="Title"></h3><p data-v="body" data-no="Short text"></p><p class="long" data-v="info"></p><div class="strip" data-v="shots"></div><ul data-v="links"></ul></div></aside>`
export const announce = (x, l) => dash(x, '/dashboard/announce', 'Announcements', `
<h1>Announcements</h1><p class="lead">Everyone with App Store VI ${SINCE} or newer gets it as a notification of the game’s phone, once, and finds it on the first page of the store. Players can turn them off.</p>
<div class="editor"><section class="panel">${form('announce', notice({ title: '', body: '', info: '', cover: '', shots: [], links: [] })
  + `<label class="field"><span>For</span><select name="days">${DAYS.map(n => `<option value="${n}"${n === 7 ? ' selected' : ''}>${many(n, 'day')}</option>`).join('')}</select><small>Whoever plays in that time gets it.</small></label>`, 'Send to everyone', { ask: 'Send this to everyone who has App Store VI? You can change its page afterwards, but the notification goes out only once.' })}</section>${inGame}</div>
<section><h2>Sent</h2>${l.map(n => `<section class="panel"><div class="bar"><h3>${e(n.title)}</h3>${badge(n.on ? 'live' : 'hidden', n.on ? 'Out' : 'Over')}</div><p>${e(n.body)}</p><p class="dim">${day(n.created)} to ${day(n.until)}</p>${n.on ? `<p class="acts"><a class="go quiet" href="/dashboard/announce/${n.id}">Edit</a></p>${form('unannounce', hidden('id', n.id), 'Stop it', { cls: 'plain', ask: 'Stop it? It leaves the store, and whoever has not seen it yet does not get it.' })}` : ''}</section>`).join('') || '<p class="dim">None yet.</p>'}</section>`, 'announce')
export const reannounce = (x, n) => dash(x, '/dashboard/announce', n.title, `
<p><a href="/dashboard/announce">All announcements</a></p><h1>${e(n.title)}</h1><p class="lead">Out until ${day(n.until)}. Whoever had the notification gets no second one: they see the new page.</p>
<div class="editor"><section class="panel">${form('reannounce', hidden('id', n.id) + notice(n), 'Save')}</section>${inGame}</div>`, 'announce')
const OUT = { approved: 'On its way', live: 'Out', rejected: 'Stopped' }
// on: lib/active.mjs. null: nothing counts yet; false: it cannot be read now.
function users(on, newest) {
  if (!on) return `<section class="panel"><h2>Active users</h2><p class="dim">${on === null ? 'Nothing is counted yet.' : 'They cannot be read right now. Try again in a minute.'}</p></section>`
  const { all, by, days } = on, got = by.find(v => v.version === newest)?.day ?? 0, top = Math.max(1, ...days), ago = i => i === 6 ? 'Last 24 hours' : i === 5 ? 'The day before' : `${6 - i} days before`
  return `<section id="users"><h2>Active users</h2>${tiles([['Now', count(all.now), 'in the last 2 hours'], ['Last 24 hours', count(all.day)], ['Last 7 days', count(all.week)], [`On ${e(newest)}`, all.day ? `${Math.min(100, Math.round(got / all.day * 100))}%` : '–', 'of the last 24 hours']])}
<section class="panel"><table><thead><tr><th>Version</th><th class="num">2 hours</th><th class="num">24 hours</th><th class="num">7 days</th></tr></thead><tbody>${by.map(v => `<tr><td><b>${e(v.version)}</b></td><td class="num">${count(v.now)}</td><td class="num">${count(v.day)}</td><td class="num">${count(v.week)}</td></tr>`).join('')}</tbody></table></section>
<section class="panel"><table><thead><tr><th>Each day</th><th class="num">Users</th></tr></thead><tbody>${days.map((n, i) => `<tr><td>${ago(i)}</td><td class="num">${count(n)}<meter min="0" max="${top}" value="${n}">${n}</meter></td></tr>`).reverse().join('')}</tbody></table>
<p class="dim">Games that started with the store or opened it, once for each home network. Older versions than 1.0 cannot be counted. Copies from other pages, or passed on by hand, are here and not in the downloads.</p></section></section>`
}
export const release = (x, versions, d, on = null) => { const now = versions.filter(v => v.status === 'live'); return dash(x, '/dashboard/store', 'App Store VI', `
<div class="bar"><h1>App Store VI</h1><a class="go quiet" href="/download">See its page</a></div>
<p class="lead">Publish a new version here. Every copy of the store looks for it when the game starts, gets it by itself and offers to start the game again if it has to.</p>
${versions.some(v => v.status === 'approved') ? `<p class="note">On its way: it is out within about 15 minutes. In a hurry? <a href="https://github.com/${site.repo}/actions/workflows/publish.yml">Press “Run workflow” on GitHub</a>.</p>` : ''}
<div class="drop" id="drop"><input id="zip" type="file" accept=".zip,application/zip"><label for="zip"><b>Choose the new zip</b><span>or drop it here</span></label></div>
<div id="result" aria-live="polite"></div>
<form id="publish" class="panel" hidden>${area('notes', 'What’s new', '', 'rows="4" maxlength="800"', 'Everyone sees it on the download page.')}<p class="wrong" id="wrong" role="alert" hidden></p><progress id="bar" max="100" hidden></progress><p class="acts"><button class="go">Publish it</button></p></form>
${now.length ? `${users(on, now[0].version)}${tiles([['Downloads', count(now.reduce((n, v) => n + v.downloads, 0)), `from this site`], ['Newest', e(now[0].version), day(now[0].created)]])}${chart(d)}` : ''}
<section><h2>Versions</h2>${versions.map(v => `<section class="panel"><div class="bar"><h3>${e(v.version)}</h3>${badge(v.status, OUT[v.status] ?? v.status)}</div><p class="dim">${day(v.created)} · ${mb(v.size)} · ${many(v.downloads, 'download')}</p>${v.status === 'rejected' ? '' : form('notes', hidden('id', v.id) + area('notes', 'What’s new', v.notes, 'rows="3" maxlength="800"'), 'Save', { quiet: true }) + form('unrelease', hidden('id', v.id), 'Stop this version', { cls: 'plain', ask: `Stop ${v.version}? Nobody gets it any more. Whoever has it keeps it until you publish a higher one.` })}</section>`).join('') || '<p class="dim">None yet.</p>'}</section>`, 'release') }
export const missing = () => page('/404', 'Not here', 'This page does not exist.', '<h1>There is nothing here</h1><p class="lead">The app may have been renamed or taken off.</p><p><a class="go" href="/">See the apps</a></p>')
export const broken = () => page('/500', 'One moment', 'Something went wrong.', '<h1>That did not work</h1><p class="lead">Something went wrong on our side. Try again in a minute.</p>')
