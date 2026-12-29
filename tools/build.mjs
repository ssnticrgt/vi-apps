// Makes what is the same for everyone into dist/: the guide, the forms, scripts and pictures. The rest is lib/site.mjs.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, cpSync } from 'node:fs'
import { build } from 'esbuild'
import { writeZip } from './zip.mjs'
import { site, needs, e, page as make, form, field, area } from '../lib/page.mjs'
import { frontPage, KINDS } from '../lib/apps.mjs'

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/front', { recursive: true })
for (const f of ['app.js', 'link.js', 'notify.js', 'announce.js', 'sw.js', 'app.webmanifest', 'leonida.js', 'leonida.css', 'leonida.webmanifest', 'style.css', 'img', 'font']) cpSync(`site/${f}`, `dist/${f}`, { recursive: true })
for (const f of ['submit', 'tryout', 'release', 'repo']) await build({ entryPoints: [`site/${f}.js`], bundle: true, format: 'esm', minify: true, target: 'es2022', external: ['/app.js'], outfile: `dist/${f}.js`, logLevel: 'error' })
for (const n of [1, 2, 3]) cpSync(`template/shot${n}.png`, `dist/img/template${n}.png`)
for (const [f, b] of frontPage().pictures) writeFileSync(`dist/${f}`, b)
const page = (path, title, about, body, more = '') => writeFileSync(`dist${path}.html`, make(path, title, about, body).replace('</head>', more + '</head>'))

const NAME = 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required', NEW = 'type="password" autocomplete="new-password" minlength="8" maxlength="200" required'
page('/login', 'Sign in', 'Sign in to rate, comment and send your apps.', `<h1>Sign in</h1><div class="small">${form('login', field('name', 'Name', NAME) + field('pass', 'Password', 'type="password" autocomplete="current-password" required'), 'Sign in')}<p><a class="go quiet" href="/link">Use my game instead</a></p><p>New here? <a href="/join">Make an account</a></p><p><a href="/recover">I forgot my password</a></p></div>`)
page('/join', 'Make an account', 'A name and a password. No email.', `<h1>Make an account</h1><p class="lead">A name and a password, nothing else. Use it to rate and comment, and to send and look after your own apps.</p><div class="small"><p>Have App Store VI in your game? <a href="/link">Use it to sign in</a>, without a password.</p>${form('join', field('name', 'Name', NAME + ' minlength="3" pattern="[A-Za-z0-9_]+"', '3 to 20 letters, digits or _. Everyone sees it.') + field('pass', 'Password', NEW, 'At least 8 characters. Not one you use elsewhere.'), 'Make my account')}<p>Have one? <a href="/login">Sign in</a></p></div>`)
page('/link', 'Connect your game', 'Sign in with your copy of the game.', `<h1>Connect your game</h1><p class="lead">In the game, open the App Store on the phone, then your picture at the top right, then <b>Sign In</b>. It shows a code: type it here.</p>${needs}<div class="small"><form id="link">${field('code', 'Code from the game', 'autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required placeholder="ABCD-2345"')}<div id="newname" hidden>${field('name', 'Choose a name', 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20"', 'For your new account: 3 to 20 letters, digits or _. Have one already? <a href="/login?next=/link">Sign in first</a>.')}</div><p class="wrong" role="alert" hidden></p><button class="go">Go on</button></form><p class="note" id="wait" role="status" hidden>Now press <b>Yes</b> in the game.</p></div><p class="note">Only type a code that is on <b>your own</b> phone in the game. Whoever sends you one wants to get into your account.</p>`, '<script type="module" src="/link.js"></script>\n')
page('/recover', 'Back into your account', 'Use your recovery code.', `<h1>Back into your account</h1><p class="lead">Use the recovery code you got when you made it. Lost that too? Ask on <a href="${e(site.discord)}">Discord</a>.</p><div class="small">${form('recover', field('name', 'Name', NAME) + field('code', 'Recovery code', 'autocomplete="off" autocapitalize="characters" spellcheck="false" required') + field('pass', 'New password', NEW), 'Set the password')}</div>`)
// ---- the guide
const code = readFileSync('template/my_app/app.luau', 'utf8'), { _help, ...json } = JSON.parse(readFileSync('template/my_app/app.json', 'utf8'))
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
Here is the template, a whole app that works. Use its pieces (top, row, tick, switch, button, tabs), and leave out what my app does not need:

${code}
Make me this app: `
writeFileSync('dist/ask-ai.txt', ask)
const spec = l => `<dl class="spec">${l.map(([k, v, need]) => `<div><dt><code>${k}</code>${need === undefined ? '' : `<small>${need ? 'Needed' : 'Optional'}</small>`}</dt><dd>${v}</dd></div>`).join('')}</dl>`
const opts = l => `<span class="opts">${l.map(k => `<code>${e(k)}</code>`).join('')}</span>`
page('/guide', 'Make an app', 'Everything you need to make an app for the phone in GTA VI: the template, app.json, what an app can draw, and the rules.', `
<div class="guide"><nav class="toc" aria-label="On this page"><a href="#steps">Step by step</a><a href="#json">app.json</a><a href="#phone">What an app can do</a><a href="#mods">Mods with an app</a><a href="#rules">Rules</a><a href="#accounts">Your data</a></nav>
<div class="doc">
<section class="start"><div><h1>Make an app</h1><p class="lead">A folder with a few pictures and one file of Lua. Nothing to compile: start from an app that already works and change it.</p><p class="acts"><a class="go" href="/my_app.zip" download>Get the template</a><a class="go quiet" href="/ask-ai.txt" download>Text for an AI</a></p></div>
<div class="shots">${[1, 2].map(n => `<img src="/img/template${n}.png" alt="The template, ${['its list', 'its game'][n - 1]}" width="384" height="768">`).join('')}</div></section>
<section id="steps"><h2>Step by step</h2><p>You need GTA VI on PC with VODKA and VISE, <a href="/download">App Store VI</a> ${e(site.store)} or newer, and a text editor.</p>
<ol class="flow">
<li><h3>Name your folder</h3><p>Unpack the template and rename <code>my_app</code> in small letters, digits and <code>_</code>. That name is its <code>id</code>: put the same one in <code>app.json</code>. It ties the app to its page here, so it never changes.</p>
<pre>dice_app
  app.json    its id, name and version
  app.luau    the app
  icon.png    256 x 256, corners rounded
  tile.png    256 x 256, round, for the home screen</pre></li>
<li><h3>Make it yours</h3><p>Open <code>app.luau</code> and start with the part “CHANGE THIS”. It has a list, a small game and settings, each on its own tab: delete what you do not need. Then put its name in <code>app.json</code> and change the icon.</p><p>Want help? Give an AI <a href="/ask-ai.txt">this text</a> and say what you want at the end.</p></li>
<li><h3>Try it on your phone in the game</h3><p><a href="/link">Connect your game</a>, turn on Receive My Test Apps in it, and drop the zip on <a href="/dashboard/test">Test on my phone</a>. If the app stops, that page says why. Without it, put the folder in <code>VODKA\\scripts\\app_store_vi\\apps</code> and start the game; <code>print</code> and errors go to <code>VODKA\\vise.log</code>.</p></li>
<li><h3>Zip the folder and upload it</h3><p>Right-click it, Compress to ZIP file. In <a href="/dashboard/apps">My apps</a>, press Upload a new app. If something is missing it says what. Then you write its store page: description, category, banner, screenshots, videos and links. You can change it later without uploading again.</p></li>
<li><h3>Someone looks at it</h3><p>Then it is in the store, on the site and in the game. For a new version, raise <code>version</code> and upload it in the same place.</p></li>
</ol></section>
<section id="json"><h2>app.json</h2><p>Four lines. All that the store shows besides them is written on the site, on the app’s store page. An app you are only trying has no page, so the phone marks it Private.</p>
<pre>${e(JSON.stringify(json, null, 2))}</pre>
${spec([['id', 'The name of the folder. It never changes', 1], ['name', 'Up to 40 letters. It is under the icon on the home screen', 1], ['version', `Higher each time you upload${opts(['1.0', '1.2.1', '0.3 beta'])}`, 1], ['restart', `<code>true</code> if the game has to start again before your app works. The store says so and offers to do it${opts(['true', 'false'])}`, 0]])}</section>
<section id="phone"><h2>What an app can do</h2><p><code>app.luau</code> returns a table with <code>draw()</code>, called every frame. <code>key(k)</code> and <code>update(dt)</code> are optional.</p>
<p>The screen is 512 wide and 1024 high. Colours are <code>rrggbb</code>, or <code>rrggbbaa</code> to see through them.</p>
<h3>Shapes and pictures</h3>${spec([['phone.rect(x, y, w, h, colour, round)', 'A box, with round corners if you like'], ['phone.outline(x, y, w, h, colour, round, thick)', 'Only its edge'], ['phone.circle(x, y, r, colour)', 'A circle'], ['phone.line(x1, y1, x2, y2, colour, thick)', 'A line'], ['phone.arc(x, y, r, from, to, colour, thick)', 'Part of a ring; 0 to 1 is all the way round'], ['phone.image(file, x, y, w, h, alpha)', 'A PNG from your folder']])}
<h3>Words</h3>${spec([['phone.text(x, y, words, size, colour, bold, align)', '<code>y</code> is their middle; <code>align</code> is 0 left, 1 centre, 2 right'], ['phone.width(words, size, bold)', 'How wide they are'], ['phone.fit(words, size, bold, max)', 'Cut to a width'], ['phone.wrap(words, size, bold, max, lines)', 'Broken into lines']])}
<h3>Everything else</h3>${spec([['phone.save(table), phone.load()', 'Keep up to 64 KB between games'], ['phone.close()', 'Close the app'], ['phone.dark, hour, minute', 'Night, and the game’s clock'], ['phone.time, held', 'Seconds since you opened it, and a direction held down'], ['key(k)', `Return <code>true</code> from <code>b</code> to stay open${opts(['up', 'down', 'left', 'right', 'a', 'b', 'x', 'y', 'l1', 'r1'])}`]])}
<p class="note">Each app runs on its own. It cannot reach files, the internet or the game, it has 64 MB, and each call has to end within 0.2 seconds.</p></section>
<section id="mods"><h2>Your mod already has a phone app</h2><p>It works with VISE scripts or phone-kit? Then there is no <code>app.luau</code>.</p>
<p>Put your files in <code>files</code>, laid out as in the VODKA folder, and say in <code>app.json</code> how to find your app:</p>
<pre>my_mod
  app.json
  icon.png
  files
    scripts
      phone_kit\\apps\\my_mod\\...</pre>
<pre>"restart": true,
"mod": { "plugin": "phone-kit.asi", "phone_app": "pk_my_mod", "label": "the words under its icon" }</pre>
<p><code>plugin</code> is what your mod needs: <code>phone-kit.asi</code> or <code>vise-luau.asi</code>. These reach the game, so we look at them more closely. Mods with <code>.dll</code> or <code>.asi</code> files can be uploaded too, in <code>files\\mods</code> or <code>files\\plugins</code>. Link their source code if you can: it makes the review faster. Programs and installers (<code>.exe</code>, <code>.bat</code>) are only taken from trusted makers: ask on <a href="${e(site.discord)}">Discord</a> first.</p>
<h3 id="github">It is on GitHub</h3><p>Then leave your folders as they are. In <a href="/dashboard/new">Upload a new app</a>, paste the address of your repository: we take the file of its newest release, find <code>plugins</code>, <code>scripts</code> and <code>mods</code> in it and make the package. You add an icon, pictures and words.</p><p>From then on each release you publish comes in by itself and waits for review. Give releases a version, such as <code>v1.2</code>, and keep naming the file the same way. Pre-releases are left alone.</p></section>
<section id="rules"><h2>Rules</h2><p>We may turn an app down or take it off. If someone shared your work here, tell us on <a href="${e(site.discord)}">Discord</a> and it goes.</p>
<div class="rules"><div class="panel"><h3>Do</h3><ul><li>Send what you made, or have permission to share</li><li>Do what your page says, and nothing else</li><li>Keep it for story mode</li><li>Stay under 50 MB</li></ul></div><div class="panel"><h3>Do not</h3><ul><li>Ask for passwords or payments</li><li>Download programs or hide code</li><li>Send anything sexual or hateful</li><li>Use real private people</li></ul></div></div></section>
<section id="accounts"><h2>Your account and your data</h2><p>No email, no tracking, no ads.</p>
<details><summary>What is kept</summary><p>Your name, your password in a form nobody can read back, and what you post: your picture, your links, apps, ratings and comments. If you connect your game, a scrambled key for it, and a zip you send to your phone for up to two days. Your network address is only kept scrambled, for up to a day, to stop floods.</p><p>We also count how many games open the store, by version, and how many have each app. Only the numbers are kept, not who.</p></details>
<details><summary>Cookies</summary><p>One keeps you signed in, and one says that you are. Nothing else.</p></details>
<details><summary>Lost your password</summary><p>The recovery code you got at the start sets a new one.</p></details>
<details><summary>Deleting your account</summary><p>Do it from its page. Your ratings and comments go with it.</p></details></section>
</div></div>`)
writeFileSync('dist/my_app.zip', await writeZip(readdirSync('template/my_app').map(f => [`my_app/${f}`, new Uint8Array(readFileSync(`template/my_app/${f}`))])))
console.log(`${readdirSync('dist', { recursive: true }).length} files`)
