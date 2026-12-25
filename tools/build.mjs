// Makes the site from apps/ into dist/. No packages, no server: every page is a file.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, cpSync, existsSync, statSync } from 'node:fs'
import { writeZip } from './zip.mjs'
import { RISK } from './check.mjs'
import { createHash } from 'node:crypto'

const site = JSON.parse(readFileSync('site.json', 'utf8'))
const e = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const read = f => JSON.parse(readFileSync(f, 'utf8'))
const mb = n => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`
const lines = s => String(s ?? '').split('\n').filter(l => l.trim()).map(l => `<p>${e(l)}</p>`).join('')
const issues = site.repo && `https://github.com/${site.repo}/issues/new?template=submit.yml`

const apps = readdirSync('apps').filter(id => existsSync(`apps/${id}/entry.json`)).map(id => {
  const inner = `apps/${id}/apps`
  return { ...read(`apps/${id}/app.json`), ...read(`apps/${id}/entry.json`), id, at: `/apps/${id}/`,
    parts: existsSync(inner) ? readdirSync(inner).map(p => ({ ...read(`${inner}/${p}/app.json`), id: p, at: `/${inner}/${p}/` })).sort((a, b) => a.name.localeCompare(b.name)) : [] }
}).sort((a, b) => b.added.localeCompare(a.added) || a.name.localeCompare(b.name))

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist', { recursive: true })
cpSync('site', 'dist', { recursive: true })
for (const f of ['check.mjs', 'zip.mjs']) cpSync(`tools/${f}`, `dist/${f}`)
cpSync('apps', 'dist/apps', { recursive: true, filter: f => statSync(f).isDirectory() || f.endsWith('.png') })

const page = (path, title, about, body, scripts = []) => {
  const nav = [['/', 'Apps'], ['/submit', 'Send your app'], ['/guide', 'Guide']]
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(about)}">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(about)}">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="/img/logo.png">
<link rel="stylesheet" href="/style.css">
${scripts.map(s => `<script type="module" src="/${s}"></script>`).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="top"><div class="wrap">
<a class="brand" href="/"><img src="/img/logo.png" alt="" width="34" height="34">${e(site.name)}</a>
<nav aria-label="Main">${nav.map(([h, t]) => `<a href="${h}"${h === path ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
</div></header>
<main id="main" class="wrap">
${body}
</main>
<footer><div class="wrap">
<p>${e(site.name)} is a fan-made catalogue for App Store VI, a mod. It has nothing to do with Rockstar Games, Take-Two or Apple. Every app belongs to its maker.</p>
<p><a href="${e(site.discord)}">Discord</a>${site.repo ? ` <a href="https://github.com/${e(site.repo)}">GitHub</a>` : ''} <a href="/guide#rules">Rules</a></p>
</div></footer>
</body>
</html>
`
  const f = path === '/' ? 'dist/index.html' : `dist${path}.html`
  mkdirSync(f.slice(0, f.lastIndexOf('/')), { recursive: true })
  writeFileSync(f, html)
}
const row = (a, href, tag = '') => `<li class="app" data-words="${e([a.name, a.subtitle, a.developer, a.category].join(' ').toLowerCase())}" data-kind="${e(a.category)}"><a href="${href}"><img src="${a.at}icon.png" alt="" width="76" height="76" loading="lazy"><span class="what"><b>${e(a.name)}</b><span>${e(a.subtitle)}</span><small>${e(a.developer)}</small></span>${tag}</a></li>`
const where = a => a.zip ? `<span class="pill">${mb(a.zip.size)}</span>` : ''

// ---- the apps
const kinds = [...new Set(apps.flatMap(a => [a.category, ...a.parts.map(p => p.category)]))].sort()
page('/', `${site.name} · apps for the phone in GTA VI`, 'Apps and games made by players for the phone in GTA VI, one place to find them and to share your own.', `
<section class="hero">
<div><h1>More apps for your phone in Leonida</h1>
<p>Made by players, for App Store VI. Every one is looked at by a person before it shows up here.</p>
<p class="acts"><a class="go" href="#apps">See the apps</a><a class="go quiet" href="/guide">Make your own</a></p></div>
<div class="phones" aria-hidden="true"><img src="/img/apps.webp" alt="" width="448" height="896"><img src="/img/today.webp" alt="" width="448" height="896"></div>
</section>
<section id="apps">
<div class="bar"><h2>Apps</h2><label class="find"><span class="sr">Search apps</span><input id="find" type="search" placeholder="Search apps, makers, kinds" autocomplete="off"></label></div>
<div class="chips" id="chips" role="group" aria-label="Kind"><button type="button" aria-pressed="true" data-kind="">All</button>${kinds.map(k => `<button type="button" aria-pressed="false" data-kind="${e(k)}">${e(k)}</button>`).join('')}</div>
<ul class="apps">${apps.map(a => row(a, `/app/${a.id}`, where(a))).join('')}</ul>
${apps.filter(a => a.parts.length).map(a => `<h2 class="set">Inside ${e(a.name)}</h2><ul class="apps">${a.parts.map(p => row(p, `/app/${a.id}#${p.id}`)).join('')}</ul>`).join('')}
<p class="none" id="none" hidden>No app matches that. Try another word, or <a href="/guide">make it yourself</a>.</p>
</section>`, ['home.js'])

for (const a of apps) {
  const same = apps.filter(o => o.id !== a.id && o.developer === a.developer), like = apps.filter(o => o.id !== a.id && o.developer !== a.developer).sort((x, y) => (y.category === a.category) - (x.category === a.category)).slice(0, 6)
  const shots = [...(a.screenshots ?? []).map(s => a.at + s)]
  const get = a.zip ? `<span class="have">Get it in the game</span><p class="hint">Open the App Store on the phone and press GET. Or <a href="${e(a.zip.url)}">download the zip</a> (${mb(a.zip.size)}) to look at it.</p>` : ''
  page(`/app/${a.id}`, `${a.name} · ${site.name}`, a.subtitle, `
<article class="one">
<header><img src="${a.at}icon.png" alt="" width="148" height="148"><div><h1>${e(a.name)}</h1><p class="sub">${e(a.subtitle)}</p><p class="by">${e(a.developer)}</p>${get}</div></header>
<dl class="facts"><div><dt>Kind</dt><dd>${e(a.category)}</dd></div><div><dt>Version</dt><dd>${e(a.version)}</dd></div>${a.zip ? `<div><dt>Size</dt><dd>${mb(a.zip.size)}</dd></div>` : ''}<div><dt>Updated</dt><dd>${e(new Date(a.added + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }))}</dd></div></dl>
${shots.length ? `<div class="shots" tabindex="0" role="group" aria-label="Screenshots">${shots.map((s, i) => `<img src="${s}" alt="${e(a.name)}, screenshot ${i + 1}" width="384" height="768" loading="lazy">`).join('')}</div>` : ''}
<section><h2>About</h2>${lines(a.description)}</section>
${a.whats_new ? `<section><h2>What’s new in ${e(a.version)}</h2>${lines(a.whats_new)}</section>` : ''}
${a.parts.length ? `<section><h2>${a.parts.length} apps in it</h2><ul class="parts">${a.parts.map(p => `<li id="${p.id}"><img src="${p.at}icon.png" alt="" width="64" height="64" loading="lazy"><div><b>${e(p.name)}</b><p>${e(p.description.split('\n')[0])}</p></div></li>`).join('')}</ul></section>` : ''}
<section><h2>What it can do on your PC</h2><p class="risk ${a.risk}">${e(RISK[a.risk])}</p></section>
${a.link ? `<section><h2>Where it is from</h2><p><a href="${e(a.link)}" rel="nofollow noopener">${e(new URL(a.link).host)}</a></p></section>` : ''}
</article>
${same.length ? `<section><h2>More by ${e(a.developer)}</h2><ul class="apps">${same.map(o => row(o, `/app/${o.id}`, where(o))).join('')}</ul></section>` : ''}
${like.length ? `<section><h2>You might also like</h2><ul class="apps">${like.map(o => row(o, `/app/${o.id}`, where(o))).join('')}</ul></section>` : ''}`)
}

page('/submit', `Send your app · ${site.name}`, 'Check your app here and send it. Your zip is checked on your own PC.', `
<h1>Send your app</h1>
<p class="lead">Drop your zip here first. It is checked in your browser and goes nowhere, so you can try as often as you like.</p>
<div class="drop" id="drop"><input id="zip" type="file" accept=".zip,application/zip"><label for="zip"><b>Choose your zip</b><span>or drop it here</span></label></div>
<div id="result" aria-live="polite"></div>
<noscript><p>The check needs JavaScript. You can still send your app below.</p></noscript>
<section id="send"><h2>Then send it</h2>
<ol class="steps"><li>Sign in to <a href="https://github.com/signup">GitHub</a>. An account is free.</li><li>Open the form, drag <b>the same zip</b> into it and send. Up to 25 MB; for a larger one, paste the link to a release of yours.</li><li>The robot answers in a minute or two. If something is missing it says what.</li><li>A person looks at it. Once approved, it is here.</li></ol>
${issues ? `<p><a class="go" id="open" href="${e(issues)}">Open the form on GitHub</a></p>` : `<p class="note">The form opens very soon. Until then, show us your app on <a href="${e(site.discord)}">Discord</a>.</p>`}
<p>No GitHub, or stuck? Ask on <a href="${e(site.discord)}">Discord</a>. Everything you send is public.</p></section>`, ['submit.js'])

// ---- the guide
const code = readFileSync('template/lucky_dice/app.luau', 'utf8'), json = readFileSync('template/lucky_dice/app.json', 'utf8')
const ask = `I want to make an app for App Store VI, a mod that adds apps to the phone in GTA VI.
The app is one file, app.luau, in Luau. It returns a table with these functions:
- draw(): draws the whole screen, every frame. The screen is 512 x 1024.
- key(k): optional. A button: "up" "down" "left" "right" "a" "b" "x" "y" "l1" "r1". "b" closes the app unless key returns true.
- update(dt): optional. Seconds since the last frame.
All it can use besides Luau's math, string, table, utf8, bit32 and buffer is the table "phone":
rect(x, y, w, h, colour, round) - outline(x, y, w, h, colour, round, thick) - line(x1, y1, x2, y2, colour, thick)
arc(x, y, r, from, to, colour, thick), from and to in turns from 0 to 1 - circle(x, y, r, colour)
text(x, y, words, size, colour, bold, align), y is the middle, align 0 left 1 centre 2 right
image(file, x, y, w, h, alpha), a PNG in the app's own folder
width(words, size, bold) - fit(words, size, bold, max) - wrap(words, size, bold, max, lines)
save(table), up to 64 KB - load() - close()
and the values phone.dark, phone.hour, phone.minute (the game's clock), phone.time (seconds), phone.held (a direction held).
Colours are "rrggbb" or "rrggbbaa". There are no files, no network, no sound, no require and nothing of the game.
Each call has to end within 0.2 seconds and the app has 64 MB.
Here is a whole app that works:

${code}
Make me this app: `
writeFileSync('dist/ask-ai.txt', ask)
page('/guide', `Make an app · ${site.name}`, 'Everything you need to make an app for the phone in GTA VI: the example, app.json, what an app can draw, and the rules.', `
<div class="doc">
<h1>Make an app</h1>
<p class="lead">An app is a folder with a few pictures and one file of Lua. Nothing to compile. If you can change numbers in a file, you can make one.</p>
<p class="acts"><a class="go" href="/lucky_dice.zip" download>Get the example</a><a class="go quiet" href="/ask-ai.txt" download>Get the text for an AI</a></p>
<nav class="toc" aria-label="On this page"><a href="#need">What you need</a><a href="#steps">Step by step</a><a href="#json">app.json</a><a href="#phone">What an app can do</a><a href="#mods">Your mod has a phone app</a><a href="#rules">Rules</a></nav>
<h2 id="need">What you need</h2>
<ul><li>GTA VI on PC with VODKA and VISE, and App Store VI ${e(site.store)} or newer</li><li>A text editor</li><li>An idea of your own, or its maker’s permission</li></ul>
<h2 id="steps">Step by step</h2>
<ol>
<li><b>Get the example</b> and unpack it. It is a small dice game that works.</li>
<li><b>Name the folder</b> after your app, in small letters, digits and <code>_</code>. That name is yours for good.
<pre>my_app
  app.json    what the store shows
  app.luau    the app
  icon.png    256 x 256, corners rounded
  tile.png    256 x 256, round, for the home screen
  shot1.png   384 x 768, up to 8 of them</pre></li>
<li><b>Try it.</b> Put the folder in <code>VODKA\\scripts\\app_store_vi\\apps</code> and start the game. It is in the App Store on the phone.</li>
<li><b>Change it</b> until it is yours. After a change to a file, close the app and open it again. A new folder or a change to <code>app.json</code> needs a new start of the game. If the app stops, <code>VODKA\\vise.log</code> says why, in lines that start with <code>AppStoreVI:</code>. <code>print</code> writes there too.</li>
<li><b>Pack it.</b> Right-click the folder, Compress to ZIP file.</li>
<li><b>Check and send it</b> on <a href="/submit">Send your app</a>.</li>
</ol>
<p>Want help from an AI? Give it <a href="/ask-ai.txt">this text</a> and write what you want at the end.</p>
<h2 id="json">app.json</h2>
<pre>${e(json)}</pre>
<div class="table"><table><thead><tr><th>Field</th><th>What it is</th></tr></thead><tbody>
<tr><td><code>name</code></td><td>Up to 40 letters</td></tr><tr><td><code>subtitle</code></td><td>What it does, up to 60</td></tr><tr><td><code>developer</code></td><td>You, up to 60</td></tr><tr><td><code>category</code></td><td>One word, like Games, Music, Utilities or Finance</td></tr><tr><td><code>kind</code></td><td><code>app</code> or <code>game</code></td></tr><tr><td><code>version</code></td><td><code>1.0</code>, <code>1.2.1</code> or <code>0.3 beta</code>. Higher each time you send it</td></tr><tr><td><code>description</code></td><td>20 to 1500 letters. <code>\\n</code> starts a new line</td></tr><tr><td><code>whats_new</code></td><td>Optional, up to 800</td></tr><tr><td><code>link</code></td><td>Optional, the page your app comes from. Starts with https://</td></tr></tbody></table></div>
<h2 id="phone">What an app can do</h2>
<p><code>app.luau</code> returns a table with <code>draw()</code> and, if you want them, <code>key(k)</code> and <code>update(dt)</code>. The screen is 512 wide and 1024 high. Colours are <code>rrggbb</code>, or <code>rrggbbaa</code> to see through them.</p>
<div class="table"><table><thead><tr><th>Call</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>phone.rect(x, y, w, h, colour, round)</code></td><td>A box, with round corners if you like</td></tr>
<tr><td><code>phone.outline(x, y, w, h, colour, round, thick)</code></td><td>Only its edge</td></tr>
<tr><td><code>phone.circle(x, y, r, colour)</code></td><td>A circle</td></tr>
<tr><td><code>phone.line(x1, y1, x2, y2, colour, thick)</code></td><td>A line</td></tr>
<tr><td><code>phone.arc(x, y, r, from, to, colour, thick)</code></td><td>Part of a ring; 0 to 1 is all the way round</td></tr>
<tr><td><code>phone.text(x, y, words, size, colour, bold, align)</code></td><td>Words. <code>y</code> is their middle; <code>align</code> is 0 left, 1 centre, 2 right</td></tr>
<tr><td><code>phone.image(file, x, y, w, h, alpha)</code></td><td>A PNG from your folder</td></tr>
<tr><td><code>phone.width</code>, <code>phone.fit</code>, <code>phone.wrap</code></td><td>Measure words, cut them to a width, or break them into lines</td></tr>
<tr><td><code>phone.save(table)</code>, <code>phone.load()</code></td><td>Keep up to 64 KB between games</td></tr>
<tr><td><code>phone.close()</code></td><td>Close the app</td></tr>
<tr><td><code>phone.dark</code>, <code>hour</code>, <code>minute</code>, <code>time</code>, <code>held</code></td><td>Night, the game’s clock, seconds since you opened it, a direction held down</td></tr>
</tbody></table></div>
<p>Buttons are <code>up down left right a b x y l1 r1</code>. Back closes your app; return <code>true</code> from <code>key("b")</code> to stay open.</p>
<p>Each app runs on its own. It cannot reach files, the internet or the game, it has 64 MB, and each call has to end within 0.2 seconds. Sound, ready-made buttons and lists, and money and the map, with the player’s permission, are planned.</p>
<h2 id="mods">Your mod already has a phone app</h2>
<p>It works with VISE scripts or phone-kit? Then there is no <code>app.luau</code>. Put your files in <code>files</code>, laid out as in the VODKA folder, and say how to find your app:</p>
<pre>my_mod
  app.json
  icon.png
  files
    scripts
      phone_kit\\apps\\my_mod\\...</pre>
<pre>"mod": { "plugin": "phone-kit.asi", "phone_app": "pk_my_mod", "label": "the words under its icon" }</pre>
<p><code>plugin</code> is what your mod needs: <code>phone-kit.asi</code> or <code>vise-luau.asi</code>. These reach the game, so we look at them more closely. Mods with <code>.dll</code>, <code>.asi</code> or programs are only taken from makers we know: ask on <a href="${e(site.discord)}">Discord</a> first.</p>
<h2 id="rules">Rules</h2>
<ul><li>Send only what you made, or what you have permission to share.</li><li>It must do what its page says, and nothing else.</li><li>No asking for passwords or payments, no downloading of programs, no hidden code.</li><li>Nothing sexual, hateful, or about real private people.</li><li>Up to 50 MB.</li><li>For story mode only.</li><li>We may turn an app down or take it off. If someone shared your work here, tell us on <a href="${e(site.discord)}">Discord</a> and it goes.</li></ul>
</div>`)
page('/404', `Not here · ${site.name}`, 'This page does not exist.', '<h1>There is nothing here</h1><p class="lead">The app may have been renamed or taken off.</p><p><a class="go" href="/">See the apps</a></p>')

writeFileSync('dist/lucky_dice.zip', await writeZip(readdirSync('template/lucky_dice').map(f => [`lucky_dice/${f}`, new Uint8Array(readFileSync(`template/lucky_dice/${f}`))])))
// What the App Store in the game will read. Addresses of pictures count from this file.
const out = ({ at, id, parts, owner, package: _, ...a }) => ({ id, ...a, icon: at.slice(1) + 'icon.png', screenshots: (a.screenshots ?? []).map(s => at.slice(1) + s), ...(parts?.length && { apps: parts.map(out) }) })
// What the store puts forward: front/front.json. A picture's address has its checksum, so a new one is never an old one.
const known = new Set(apps.flatMap(a => [a.id, ...a.parts.map(p => p.id)]))
mkdirSync('dist/front', { recursive: true })
const front = JSON.parse(readFileSync('front/front.json', 'utf8'), (k, v) => {
  if (k === 'image') {
    const b = readFileSync(`front/${v}`), to = `front/${v.slice(0, -4)}-${createHash('sha256').update(b).digest('hex').slice(0, 10)}.png`
    writeFileSync(`dist/${to}`, b)
    return to
  }
  return v
})
for (const [i, id] of [...JSON.stringify(front).matchAll(/"app":"(\w+)"/g)].entries()) if (!known.has(id[1])) console.log(`front.json: ${id[1]} is not in the catalogue`, i)
writeFileSync('dist/catalog.json', JSON.stringify({ format: 1, front, apps: apps.map(out) }))
console.log(`${apps.length} apps, ${readdirSync('dist', { recursive: true }).length} files`)
