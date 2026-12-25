// Makes what is the same for everyone into dist/: the guide, the forms, scripts and pictures. The rest is lib/site.mjs.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, cpSync } from 'node:fs'
import { build } from 'esbuild'
import { writeZip } from './zip.mjs'
import { site, soon, e, page as make, form, field, area } from '../lib/page.mjs'
import { frontPage } from '../lib/apps.mjs'

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/front', { recursive: true })
for (const f of ['app.js', 'link.js', 'style.css', 'img']) cpSync(`site/${f}`, `dist/${f}`, { recursive: true })
for (const f of ['submit', 'tryout']) await build({ entryPoints: [`site/${f}.js`], bundle: true, format: 'esm', minify: true, target: 'es2022', external: ['/app.js'], outfile: `dist/${f}.js`, logLevel: 'error' })
for (const n of [1, 2, 3]) cpSync(`template/my_app/shot${n}.png`, `dist/img/template${n}.png`)
for (const [f, b] of frontPage().pictures) writeFileSync(`dist/${f}`, b)
const page = (path, title, about, body, more = '') => writeFileSync(`dist${path}.html`, make(path, title, about, body).replace('</head>', more + '</head>'))

const NAME = 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required', NEW = 'type="password" autocomplete="new-password" minlength="8" maxlength="200" required'
page('/login', 'Sign in', 'Sign in to rate, comment and send your apps.', `<h1>Sign in</h1><div class="small">${form('login', field('name', 'Name', NAME) + field('pass', 'Password', 'type="password" autocomplete="current-password" required'), 'Sign in')}<p><a class="go quiet" href="/link">Use my game instead</a></p><p>New here? <a href="/join">Make an account</a></p><p><a href="/recover">I forgot my password</a></p></div>`)
page('/join', 'Make an account', 'A name and a password. No email.', `<h1>Make an account</h1><p class="lead">A name and a password, nothing else. Use it to rate and comment, and to send and look after your own apps.</p><div class="small"><p>Have App Store VI in your game? <a href="/link">Use it to sign in</a>, without a password.</p>${form('join', field('name', 'Name', NAME + ' minlength="3" pattern="[A-Za-z0-9_]+"', '3 to 20 letters, digits or _. Everyone sees it.') + field('pass', 'Password', NEW, 'At least 8 characters. Not one you use elsewhere.'), 'Make my account')}<p>Have one? <a href="/login">Sign in</a></p></div>`)
page('/link', 'Connect your game', 'Sign in with your copy of the game.', `<h1>Connect your game</h1><p class="lead">In the game, open the App Store on the phone, then your picture at the top right, then <b>Sign In</b>. It shows a code: type it here.</p>${soon}<div class="small"><form id="link">${field('code', 'Code from the game', 'autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required placeholder="ABCD-2345"')}<div id="newname" hidden>${field('name', 'Choose a name', 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20"', 'For your new account: 3 to 20 letters, digits or _. Have one already? <a href="/login?next=/link">Sign in first</a>.')}</div><p class="wrong" role="alert" hidden></p><button class="go">Go on</button></form><p class="note" id="wait" role="status" hidden>Now press <b>Yes</b> in the game.</p></div><p>Only type a code that is on <b>your own</b> phone in the game. Whoever sends you one wants to get into your account.</p>`, '<script type="module" src="/link.js"></script>\n')
page('/recover', 'Back into your account', 'Use your recovery code.', `<h1>Back into your account</h1><p class="lead">Use the recovery code you got when you made it. Lost that too? Ask on <a href="${e(site.discord)}">Discord</a>.</p><div class="small">${form('recover', field('name', 'Name', NAME) + field('code', 'Recovery code', 'autocomplete="off" autocapitalize="characters" spellcheck="false" required') + field('pass', 'New password', NEW), 'Set the password')}</div>`)
page('/submit', 'Send your app', 'Check your app here and send it.', `
<h1>Send your app</h1>
<p class="lead">A new app, or a new version of one of yours. Drop the zip: it is checked in your browser first, so you can try as often as you like.</p>
<div class="drop" id="drop"><input id="zip" type="file" accept=".zip,application/zip"><label for="zip"><b>Choose your zip</b><span>or drop it here</span></label></div>
<div id="result" aria-live="polite"></div>
<p class="note" id="signin" hidden>It is ready. <a href="/login?next=/submit">Sign in</a> or <a href="/join">make an account</a> to send it, then choose the zip again.</p>
<form id="sendit" class="forms" hidden>${area('notes', 'What’s new in this version', '', 'id="notes" rows="3" maxlength="800"')}<label class="tick"><input type="checkbox" id="own"><span>I made this, or its maker lets me share it, and it follows the <a href="/guide#rules">rules</a>.</span></label><p class="wrong" id="wrong" role="alert" hidden></p><progress id="bar" max="100" hidden></progress><button class="go">Send it</button></form>
<noscript><p>This page needs JavaScript.</p></noscript>
<section id="send"><h2>What happens next</h2>
<ol class="steps"><li>A person looks at it. You see how it goes in <a href="/account">your account</a>.</li><li>Once approved it is in the store, on the site and in the game.</li><li>From your account you change its page whenever you like: description, pictures, videos and changelog.</li></ol>
<p>Stuck? Ask on <a href="${e(site.discord)}">Discord</a>. What you send is public once it is approved.</p></section>`, '<script type="module" src="/submit.js"></script>\n')

// ---- the guide
const code = readFileSync('template/my_app/app.luau', 'utf8'), json = readFileSync('template/my_app/app.json', 'utf8')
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
page('/guide', 'Make an app', 'Everything you need to make an app for the phone in GTA VI: the template, app.json, what an app can draw, and the rules.', `
<div class="doc">
<h1>Make an app</h1>
<p class="lead">An app is a folder with a few pictures and one file of Lua. Nothing to compile. If you can change numbers in a file, you can make one.</p>
<p class="acts"><a class="go" href="/my_app.zip" download>Get the template</a><a class="go quiet" href="/ask-ai.txt" download>Get the text for an AI</a></p>
<nav class="toc" aria-label="On this page"><a href="#need">What you need</a><a href="#steps">Step by step</a><a href="#json">app.json</a><a href="#phone">What an app can do</a><a href="#mods">Your mod has a phone app</a><a href="#rules">Rules</a><a href="#accounts">Your data</a></nav>
<div class="shots tpl">${[1, 2, 3].map(n => `<img src="/img/template${n}.png" alt="The template, ${['its list', 'its game', 'its settings'][n - 1]}" width="384" height="768">`).join('')}</div>
<h2 id="need">What you need</h2>
<ul><li>GTA VI on PC with VODKA and VISE, and App Store VI ${e(site.store)} or newer</li><li>A text editor</li><li>An idea of your own, or its maker’s permission</li></ul>
<h2 id="steps">Step by step</h2>
<ol>
<li><b>Get the template</b> and unpack it. It is an app that works already: a list with ticks, a small game and settings, each on its own tab, with day and night. Its title bar, rows, switches, buttons and tabs are yours to use.</li>
<li><b>Rename the folder</b> from <code>my_app</code> to the name of your app, in small letters, digits and <code>_</code>. That name is yours for good.
<pre>my_app
  app.json    what the store shows
  app.luau    the app
  icon.png    256 x 256, corners rounded
  tile.png    256 x 256, round, for the home screen
  shot1.png   384 x 768, up to 8 of them</pre></li>
<li><b>Try it.</b> ${site.soon ? `With App Store VI ${e(site.soon)}, which is not out yet: ` : ''}<a href="/link">Connect your game</a>, turn on Receive My Test Apps in it, and drop the zip on <a href="/test">Test</a>: it opens on your phone. Or put the folder in <code>VODKA\\scripts\\app_store_vi\\apps</code> and start the game.</li>
<li><b>Change it</b> until it is yours: start with the part “CHANGE THIS” of <code>app.luau</code>, then your name and your words in <code>app.json</code>, then the pictures. Delete the tabs you do not need. Send it to your phone after every change. If the app stops, the Test page says why, and so does <code>VODKA\\vise.log</code>, in lines that start with <code>AppStoreVI:</code>. <code>print</code> writes there too.</li>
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
<h2 id="accounts">Your account and your data</h2>
<ul><li>We keep your name, your password in a form nobody can read back, and what you post: apps, ratings and comments. No email, no tracking, no ads.</li><li>One cookie keeps you signed in. If you connect your game, we keep a scrambled key for it, and an app you send to your phone for up to two days. Your network address is only kept scrambled, for up to a day, to stop floods.</li><li>Lost your password? The recovery code you got at the start sets a new one.</li><li>You can delete your account from its page. Your ratings and comments go with it.</li></ul>
</div>`)
writeFileSync('dist/my_app.zip', await writeZip(readdirSync('template/my_app').map(f => [`my_app/${f}`, new Uint8Array(readFileSync(`template/my_app/${f}`))])))
console.log(`${readdirSync('dist', { recursive: true }).length} files`)
