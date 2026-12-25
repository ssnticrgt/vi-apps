// The pages that come from the database.
import { site, soon, e, mb, count, lines, day, many, page, form, field, area, hidden } from './page.mjs'
import { KINDS, youtube } from './apps.mjs'
import { RISK } from '../tools/check.mjs'
const stars = n => n ? `<span class="rate" title="${n} of 5">★ ${n.toFixed(1)}</span>` : ''
export const row = (a, href, tag = '') => `<li class="app" data-words="${e([a.name, a.subtitle, a.developer, a.category].join(' ').toLowerCase())}" data-kind="${e(a.category)}" data-n="${a.downloads ?? 0}" data-s="${a.rating ?? 0}"><a href="${href}"><img src="/${e(a.icon)}" alt="" width="76" height="76" loading="lazy"><span class="what"><b>${e(a.name)}</b><span>${e(a.subtitle)}</span><small>${e(a.developer)}${a.rating ? ` · ${stars(a.rating)}` : ''}${a.downloads ? ` · ${many(a.downloads, 'download')}` : ''}</small></span>${tag}</a></li>`
const pill = a => a.live ? `<span class="pill">${mb(a.live.size)}</span>` : ''

export function home(apps) {
  const kinds = [...new Set(apps.flatMap(a => [a.category, ...a.parts.map(p => p.category)]))].sort()
  return page('/', `${site.name} · apps for the phone in GTA VI`, 'Apps and games made by players for the phone in GTA VI, one place to find them and to share your own.', `
<section class="hero">
<div><h1>More apps for your phone in Leonida</h1>
<p>Made by players, for App Store VI. Every one is looked at by a person before it shows up here.</p>
<p class="acts"><a class="go" href="#apps">See the apps</a><a class="go quiet" href="/guide">Make your own</a></p></div>
<div class="phones" aria-hidden="true"><img src="/img/apps.webp" alt="" width="448" height="896"><img src="/img/today.webp" alt="" width="448" height="896"></div>
</section>
<section id="apps">
<div class="bar"><h2>Apps</h2><label class="find"><span class="sr">Search apps</span><input id="find" type="search" placeholder="Search apps, makers, kinds" autocomplete="off"></label><label class="sort"><span class="sr">Order</span><select id="sort"><option value="">Newest</option><option value="n">Most downloaded</option><option value="s">Best rated</option></select></label></div>
<div class="chips" id="chips" role="group" aria-label="Kind"><button type="button" aria-pressed="true" data-kind="">All</button>${kinds.map(k => `<button type="button" aria-pressed="false" data-kind="${e(k)}">${e(k)}</button>`).join('')}</div>
<ul class="apps">${apps.map(a => row(a, `/app/${a.id}`, pill(a))).join('')}</ul>
${apps.filter(a => a.parts.length).map(a => `<h2 class="set">Inside ${e(a.name)}</h2><ul class="apps">${a.parts.map(p => row(p, `/app/${a.id}#${p.id}`)).join('')}</ul>`).join('')}
<p class="none" id="none" hidden>No app matches that. Try another word, or <a href="/guide">make it yourself</a>.</p>
</section>`)
}
const maker = a => a.owner_name ? `<a href="/u/${e(a.owner_name)}">${e(a.developer)}</a>` : e(a.developer)
function comment(c, replies = null) {
  return `<li id="c${c.id}" data-by="${e(c.name)}" data-id="${c.id}"><p class="who"><a href="/u/${e(c.name)}"><b>${e(c.shown)}</b></a>${c.maker ? ' <span class="pill">Maker</span>' : ''}${c.stars && !c.maker ? ` <span class="rate" title="${c.stars} of 5">${'★'.repeat(c.stars)}</span>` : ''} <small>${day(c.created)}${c.version ? ` · version ${e(c.version)}` : ''}</small></p>${lines(c.body)}<p class="does" hidden><button type="button" class="link" data-act="${c.parent ? '' : 'reply'}">Reply</button><button type="button" class="link" data-act="report">Report</button><button type="button" class="link" data-act="uncomment">Delete</button></p>${replies?.length ? `<ul>${replies.map(r => comment(r)).join('')}</ul>` : ''}</li>`
}
export function app(a, versions, comments, others, by) {
  const live = versions.find(v => v.version === a.version), same = others.filter(o => o.id !== a.id && (a.owner ? o.owner === a.owner : o.developer === a.developer))
  const like = others.filter(o => o.id !== a.id && !same.includes(o)).sort((x, y) => (y.category === a.category) - (x.category === a.category) || y.downloads - x.downloads).slice(0, 6)
  const top = comments.filter(c => !c.parent), under = id => comments.filter(c => c.parent === id).reverse()
  const bars = [5, 4, 3, 2, 1].map(n => [n, by[n] ?? 0])
  return page(`/app/${a.id}`, a.name, a.subtitle, `
<article class="one">
${a.cover ? `<img class="cover" src="/${e(a.cover)}" alt="" width="880" height="496">` : ''}
<header><img src="/${e(a.icon)}" alt="" width="148" height="148"><div><h1>${e(a.name)}</h1><p class="sub">${e(a.subtitle)}</p><p class="by">${maker(a)}</p>${live ? `<span class="have">Get it in the game</span><p class="hint">Open the App Store on the phone and press GET. Or <a href="${e(live.url)}">download the zip</a> (${mb(live.size)}) to look at it.</p>` : ''}<p id="mine" hidden><a class="go quiet" href="/edit/${a.id}">Edit this app</a></p></div></header>
<dl class="facts"><div><dt>Rating</dt><dd>${a.rating ? `<a href="#ratings">${stars(a.rating)}</a>` : 'None yet'}</dd></div><div><dt>Downloads</dt><dd>${count(a.downloads)}</dd></div><div><dt>Kind</dt><dd>${e(a.category)}</dd></div><div><dt>Version</dt><dd>${e(a.version || '–')}</dd></div>${live ? `<div><dt>Size</dt><dd>${mb(live.size)}</dd></div>` : ''}<div><dt>Updated</dt><dd>${day(live?.created ?? a.updated)}</dd></div>${live ? `<div><dt>After GET</dt><dd>${a.mod?.restart || /\.dll$/i.test(a.mod?.plugin ?? '') ? 'Start the game again' : 'Ready at once'}</dd></div>` : ''}</dl>
${a.shots.length ? `<div class="shots" tabindex="0" role="group" aria-label="Screenshots">${a.shots.map((s, i) => `<img src="/${e(s)}" alt="${e(a.name)}, screenshot ${i + 1}" width="384" height="768" loading="lazy">`).join('')}</div>` : ''}
${a.videos.length ? `<section class="wide"><h2>Videos</h2><div class="videos">${a.videos.map((v, i) => `<button type="button" class="video" data-video="${e(v)}"><img src="https://i.ytimg.com/vi/${e(v)}/hqdefault.jpg" alt="" width="480" height="270" loading="lazy"><span>Play video ${a.videos.length > 1 ? i + 1 : ''}</span></button>`).join('')}</div></section>` : ''}
<section><h2>About</h2>${lines(a.description)}</section>
${a.parts.length ? `<section><h2>${a.parts.length} apps in it</h2><ul class="parts">${a.parts.map(p => `<li id="${e(p.id)}"><img src="/${e(p.icon)}" alt="" width="64" height="64" loading="lazy"><div><b>${e(p.name)}</b><p>${e(p.description.split('\n')[0])}</p></div></li>`).join('')}</ul></section>` : ''}
${versions.length ? `<section id="changes"><h2>What’s new</h2>${versions.slice(0, 30).map((v, i) => `<details${i ? '' : ' open'}><summary><b>${e(v.version)}</b> <small>${day(v.created)} · ${many(v.downloads, 'download')}</small></summary>${lines(v.notes) || '<p>Nothing was written about this version.</p>'}</details>`).join('')}</section>` : ''}
<section><h2>What it can do on your PC</h2><p class="risk ${live?.risk ?? 'safe'}">${e(RISK[live?.risk ?? 'safe'])}</p></section>
${a.link ? `<section><h2>Where it is from</h2><p><a href="${e(a.link)}" rel="nofollow noopener">${e(new URL(a.link).host)}</a></p></section>` : ''}
<section id="ratings"><h2>Ratings</h2>
<div class="rating"><p class="big">${a.rating ? a.rating.toFixed(1) : '–'}<small>${many(a.ratings, 'rating')}</small></p><dl>${bars.map(([n, k]) => `<div><dt>${n} ★</dt><dd><meter min="0" max="${Math.max(1, a.ratings)}" value="${k}">${k}</meter></dd></div>`).join('')}</dl></div>
<div class="give" id="give" hidden><p>Your rating</p><div role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${many(n, 'star')}" aria-pressed="false">★</button>`).join('')}</div></div>
<p class="out"><a href="/login?next=/app/${a.id}">Sign in</a> to rate it and to comment.</p></section>
<section id="comments"><h2>${many(a.comments, 'comment')}</h2>
<div id="say" hidden>${form('comment', hidden('app', a.id) + area('body', 'Write a comment', '', 'rows="3" maxlength="1000" required'), 'Send')}</div>
${top.length ? `<ul class="comments">${top.map(c => comment(c, under(c.id))).join('')}</ul>` : '<p class="out-none">Nobody has written anything yet.</p>'}</section>
</article>
${same.length ? `<section><h2>More by ${e(a.developer)}</h2><ul class="apps">${same.map(o => row(o, `/app/${o.id}`, pill(o))).join('')}</ul></section>` : ''}
${like.length ? `<section><h2>You might also like</h2><ul class="apps">${like.map(o => row(o, `/app/${o.id}`, pill(o))).join('')}</ul></section>` : ''}`, { image: a.cover || a.icon, data: ` data-app="${a.id}"` })
}
export const profile = (u, apps) => page(`/u/${u.name}`, u.shown, `Apps by ${u.shown}`, `
<h1>${e(u.shown)}</h1><p class="lead">${u.about ? e(u.about) : `Here since ${day(u.created)}`}</p>
<dl class="facts"><div><dt>Apps</dt><dd>${apps.length}</dd></div><div><dt>Downloads</dt><dd>${count(apps.reduce((n, a) => n + a.downloads, 0))}</dd></div><div><dt>Joined</dt><dd>${day(u.created)}</dd></div></dl>
${apps.length ? `<ul class="apps">${apps.map(a => row(a, `/app/${a.id}`)).join('')}</ul>` : '<p>No apps yet.</p>'}`)

const STATE = { pending: 'Waiting to be looked at', approved: 'Approved, on its way', live: 'In the store', rejected: 'Not taken' }
const version = v => `<li><b>${e(v.version)}</b> <span class="state ${v.status}">${STATE[v.status]}</span>${v.status === 'live' ? ` <small>${many(v.downloads, 'download')}</small>` : ''}${v.reason ? `<p class="wrong">${e(v.reason)}</p>` : ''}${v.status === 'pending' ? form('withdraw', hidden('id', v.id), 'Take it back', { quiet: true, ask: 'Take this version back? Its zip is deleted.' }) : ''}</li>`
export function account(u, apps, phones) {
  const sum = k => apps.reduce((n, a) => n + a[k], 0), rated = apps.filter(a => a.ratings)
  return page('/account', u.shown, 'Your account', `
<div class="bar"><h1>${e(u.shown)}</h1>${form('logout', '', 'Sign out', { quiet: true })}</div>
${u.admin ? '<p class="acts"><a class="go" href="/review">Review apps</a></p>' : ''}
<dl class="facts"><div><dt>Your apps</dt><dd>${apps.length}</dd></div><div><dt>Downloads</dt><dd>${count(sum('downloads'))}</dd></div><div><dt>Rating</dt><dd>${rated.length ? stars(rated.reduce((n, a) => n + a.rating * a.ratings, 0) / sum('ratings')) : 'None yet'}</dd></div><div><dt>Comments</dt><dd>${count(sum('comments'))}</dd></div></dl>
<section><h2>Your apps</h2>${apps.length ? `<ul class="own">${apps.map(a => `<li><img src="/${e(a.icon)}" alt="" width="76" height="76"><div><h3>${e(a.name)}</h3><p><small>${many(a.downloads, 'download')} · ${a.rating ? `${stars(a.rating)} (${a.ratings})` : 'no ratings'} · ${many(a.comments, 'comment')}${a.status === 'hidden' ? ' · <b>hidden</b>' : ''}</small></p><ul class="versions">${a.versions.slice(0, 5).map(version).join('')}</ul></div><p class="acts"><a class="go" href="/edit/${a.id}">Edit</a><a class="go quiet" href="/submit">Update</a>${a.status === 'draft' ? '' : `<a class="go quiet" href="/app/${a.id}">See it</a>`}</p></li>`).join('')}</ul>` : '<p>None yet. <a href="/guide">Make one</a> or <a href="/submit">send one you have</a>.</p>'}</section>
<section class="forms"><h2>Your game</h2>${phones.length ? `<ul class="versions">${phones.map(p => `<li>Connected ${day(p.since)}${form('unlink', hidden('id', p.id), 'Disconnect', { quiet: true, ask: 'Disconnect this game?' })}</li>`).join('')}</ul><p class="acts"><a class="go" href="/test">Test an app on my phone</a><a class="go quiet" href="/link">Connect another</a></p>` : '<p>Connect it to rate and comment from the phone, and to try your apps on it without copying files.</p><p class="acts"><a class="go" href="/link">Connect my game</a></p>'}</section>
<section class="forms"><h2>Your account</h2>
${form('about', area('about', 'About you', u.about, 'rows="2" maxlength="200"', 'Shown on <a href="/u/' + e(u.name) + '">your page</a>.'), 'Save')}
<details><summary>${u.pass === '!' ? 'Set a password' : 'Change your password'}</summary>${form('password', (u.pass === '!' ? '<p>You came in with your game. A password lets you in without it.</p>' : field('old', 'Password now', 'type="password" autocomplete="current-password" required')) + field('pass', 'New password', 'type="password" autocomplete="new-password" minlength="8" required'), u.pass === '!' ? 'Set it' : 'Change it')}</details>
<details><summary>Get a new recovery code</summary>${form('newcode', field('pass', 'Password', 'type="password" autocomplete="current-password" required', 'The code you have now stops working.'), 'Get a new code')}</details>
<details><summary>Delete your account</summary>${form('leave', '<p>Your comments and ratings go with it. Apps of yours stay in the store unless you hide them first.</p>' + field('pass', 'Password', 'type="password" autocomplete="current-password" required'), 'Delete my account', { ask: 'Delete your account? This cannot be undone.' })}</details></section>`)
}
export const test = (u, phones) => page('/test', 'Test on your phone', 'Send an app to your own phone in the game.', `
<h1>Test on your phone</h1><p class="lead">Drop your zip and it is on your phone in the game a few seconds later. Nobody else gets it. Send it again after every change: the app starts anew by itself.</p>${soon}
${phones ? '' : '<p class="note"><b>Your game is not connected yet.</b> <a href="/link">Connect it first</a>.</p>'}
<div class="drop" id="drop"><input id="zip" type="file" accept=".zip,application/zip"><label for="zip"><b>Choose your zip</b><span>or drop it here, up to 4 MB</span></label></div>
<div id="result" aria-live="polite"></div>
<section><h2>Sent</h2><ul class="versions sent" id="sent"><li>Nothing yet.</li></ul></section>
<section class="doc"><h2>In the game</h2><ol class="steps"><li>Open the App Store on the phone, then your picture at the top right.</li><li>Turn on <b>Receive My Test Apps</b>. It stays on until you turn it off.</li><li>An app made with the template opens by itself. One with files of its own asks first, in the store.</li></ol><p>If your app stops, what went wrong is shown here. Ready for everyone? <a href="/submit">Send it to the store</a>.</p></section>`).replace('</head>', '<script type="module" src="/tryout.js"></script>\n</head>')
export function edit(a, versions, admin) {
  const kinds = KINDS.includes(a.category) ? KINDS : [a.category, ...KINDS]
  const pic = (k, label, hint, v) => `<div class="pic ${k}" data-pic="${k}"><span>${label}</span><img src="${v ? '/' + e(v) : ''}" alt=""${v ? '' : ' hidden'}><label class="go quiet">Choose a picture<input type="file" accept="image/*" class="sr"></label>${k === 'cover' ? `<button type="button" class="link" data-clear${v ? '' : ' hidden'}>Take it off</button>` : ''}<small>${hint}</small>${hidden(k, v)}</div>`
  return page('/edit', `Edit ${a.name}`, 'Edit your app', `
<h1>Edit ${e(a.name)}</h1><p class="lead">What you change here shows up on the site at once, and in the game the next time the store is opened. To change the app itself, <a href="/submit">send a new version</a>.</p>
<div class="forms">${form('edit', `${hidden('app', a.id)}
<div class="pics">${pic('icon', 'Icon', '256 x 256. The corners are rounded for you.', a.icon)}${pic('cover', 'Cover', '880 x 496. It is cut to fit.', a.cover)}</div>
${field('name', 'Name', `value="${e(a.name)}" maxlength="40" required`)}${field('subtitle', 'Subtitle', `value="${e(a.subtitle)}" maxlength="60" required`)}
<div class="two"><label class="field"><span>Kind</span><select name="category">${kinds.map(k => `<option${k === a.category ? ' selected' : ''}>${e(k)}</option>`).join('')}</select></label><label class="field"><span>It is</span><select name="kind"><option value="app">An app</option><option value="game"${a.kind === 'game' ? ' selected' : ''}>A game</option></select></label></div>
${area('description', 'Description', a.description, 'rows="8" maxlength="1500" required')}
<div class="field"><span>Screenshots</span><ul class="shotlist" id="shotlist">${a.shots.map(s => `<li data-name="${e(s)}"><img src="/${e(s)}" alt="Screenshot" width="96" height="192"><div><button type="button" class="link" data-move="-1" aria-label="Move left">←</button><button type="button" class="link" data-move="1" aria-label="Move right">→</button><button type="button" class="link" data-off>Remove</button></div></li>`).join('')}</ul><label class="go quiet">Add screenshots<input type="file" id="addshots" accept="image/*" multiple class="sr"></label><small>Up to 8, 384 x 768. They are cut to fit.</small>${hidden('shots', JSON.stringify(a.shots))}</div>
${area('videos', 'Videos', a.videos.map(v => `https://youtu.be/${v}`).join('\n'), 'rows="3" spellcheck="false"', 'Up to 4 YouTube links, one on each line.')}
${field('link', 'Its page elsewhere', `value="${e(a.link)}" type="url" placeholder="https://"`, 'Optional.')}`, 'Save')}</div>
<section class="forms"><h2>Changelog</h2>${versions.filter(v => v.status !== 'rejected').map(v => form('notes', hidden('id', v.id) + area('notes', `Version ${e(v.version)}`, v.notes, 'rows="3" maxlength="800"'), 'Save', { quiet: true })).join('') || '<p>No versions yet.</p>'}</section>
${a.status !== 'draft' ? `<section class="forms"><h2>${a.status === 'hidden' ? 'Show it again' : 'Take it off the store'}</h2><p>${a.status === 'hidden' ? 'It is hidden now. Nobody can find or download it from the store.' : 'It is hidden, not deleted: you can bring it back. Whoever has it keeps it.'}</p>${form('hide', hidden('app', a.id) + hidden('hide', a.status === 'hidden' ? '' : '1'), a.status === 'hidden' ? 'Show it' : 'Hide it', { quiet: true })}</section>` : ''}
${admin ? `<section class="forms"><h2>Whose it is</h2>${form('give', hidden('app', a.id) + field('to', 'Account', `value="${e(a.owner_name ?? '')}" autocomplete="off"`, 'That account can edit and update it. Empty: nobody’s. Now shown as ' + e(a.developer) + '.'), 'Hand it over', { quiet: true })}</section>` : ''}`)
}
export function review(waiting, approved, reports) {
  const one = v => { const f = v.found; return `<li class="card"><header><img src="/${e(v.icon)}" alt="" width="76" height="76"><div><h3>${e(v.name)} ${e(v.version)}</h3><p>${e(v.subtitle)}</p><p><small>by ${v.owner_name ? `<a href="/u/${e(v.owner_name)}">${e(v.owner_shown)}</a>` : 'nobody'} · ${v.was ? `update of ${e(v.was)}` : '<b>new app</b>'} · ${mb(v.size)} · ${day(v.created)}</small></p></div></header>
<p class="risk ${v.risk}">${e(RISK[v.risk])}</p>${f.hosts?.length ? `<p><b>Addresses it mentions:</b> ${f.hosts.map(h => `<code>${e(h)}</code>`).join(' ')}</p>` : ''}${f.warnings?.length ? `<p>${f.warnings.map(e).join('<br>')}</p>` : ''}
<details><summary>Page and ${f.count} files</summary>${lines(v.description)}${v.notes ? `<p><b>What’s new:</b></p>${lines(v.notes)}` : ''}<div class="shots">${v.shots.map(s => `<img src="/${e(s)}" alt="" width="384" height="768" loading="lazy">`).join('')}</div><ul class="files">${(f.files ?? []).map(x => `<li><code>${e(x.name)}</code> ${mb(x.size)}</li>`).join('')}</ul><p><small>sha256 <code>${e(v.sha256)}</code></small></p></details>
<p class="acts"><a class="go quiet" href="${e(v.url.startsWith('https:') ? v.url : '#')}">Download to try it</a></p>
<div class="two">${form('approve', hidden('id', v.id), 'Approve', { ask: `Publish ${v.name} ${v.version}?` })}${form('reject', hidden('id', v.id) + field('reason', 'Why not', 'maxlength="300" required'), 'Do not take it', { quiet: true })}</div></li>` }
  return page('/review', 'Review', 'Apps that wait', `
<h1>Review</h1>${approved.length ? `<p class="note">On their way to the store, within about 15 minutes: ${approved.map(v => `${e(v.name)} ${e(v.version)}`).join(', ')}. In a hurry? <a href="https://github.com/${site.repo}/actions/workflows/publish.yml">Press “Run workflow” on GitHub</a>.</p>` : ''}
<section><h2>${many(waiting.length, 'version')} waiting</h2>${waiting.length ? `<ul class="cards">${waiting.map(one).join('')}</ul>` : '<p>Nothing to look at.</p>'}</section>
<section><h2>${many(reports.length, 'reported comment')}</h2>${reports.length ? `<ul class="cards">${reports.map(c => `<li class="card"><p><b>${e(c.shown)}</b> on <a href="/app/${c.app}#c${c.id}">${e(c.app)}</a> · ${many(c.n, 'report')}</p>${lines(c.body)}<div class="two">${form('uncomment', hidden('id', c.id), 'Delete it')}${form('fine', hidden('id', c.id), 'It is fine', { quiet: true })}</div></li>`).join('')}</ul>` : '<p>None.</p>'}</section>
<section class="forms"><h2>Accounts</h2>${form('person', field('name', 'Account', 'required autocomplete="off"') + '<label class="field"><span>What to do</span><select name="what"><option value="trust">May send .dll, .asi and programs</option><option value="untrust">May not any more</option><option value="ban">Shut out, and delete its comments</option><option value="unban">Let back in</option></select></label>', 'Do it', { quiet: true, ask: 'Sure?' })}</section>`)
}
export const missing = () => page('/404', 'Not here', 'This page does not exist.', '<h1>There is nothing here</h1><p class="lead">The app may have been renamed or taken off.</p><p><a class="go" href="/">See the apps</a></p>')
export const broken = () => page('/500', 'One moment', 'Something went wrong.', '<h1>That did not work</h1><p class="lead">Something went wrong on our side. Try again in a minute.</p>')
