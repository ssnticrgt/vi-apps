// A zip: looked at here, then its store page to write, then sent. The page is kept on the site; the zip only has the app.
import { put } from '@vercel/blob/client'
import { check, newer, RISK } from '../tools/check.mjs'
import { readZip, writeZip } from '../tools/zip.mjs'
import { post, me, own, fill } from '/app.js'
import { github } from './github.js'
const $ = i => document.getElementById(i), drop = $('drop'), zip = $('zip'), out = $('result'), form = $('sendit'), wrong = $('wrong'), bar = $('bar'), val = form.elements
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n }
const list = (title, v) => { const s = el('div'); s.append(el('h3', title)); const u = el('ul'); for (const t of v) u.append(el('li', t)); s.append(u); return s }
const WORDS = ['name', 'subtitle', 'category', 'kind', 'description', 'link', 'developer'], PAGE = [...WORDS, 'icon', 'shots', 'cover', 'videos']
let turn = 0, now = null // { id, bytes, files, json, said, from }
const step = n => { [...$('track').children].forEach((l, i) => i === n ? l.setAttribute('aria-current', 'step') : l.removeAttribute('aria-current')); $('one').hidden = n > 0; $('two').hidden = n !== 1; if ($('next')) $('next').hidden = n > 0 }
function result(title, r) {
  const box = el('section', '', 'result bad')
  box.append(el('h2', title), list('To fix', r.errors)); if (r.warnings.length) box.append(list('Worth a look', r.warnings))
  out.replaceChildren(box)
}
const named = async b => `apps/i/${[...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40)}.png`
// from: the release on GitHub it was made of, if it was
async function look(file, from) {
  const mine = ++turn, stop = (errors, warnings = []) => { if (mine === turn) result(errors.some(e => e.includes('app.json')) ? 'app.json is not valid' : errors.length === 1 ? 'One thing to fix' : `${errors.length} things to fix`, { errors, warnings }) }
  now = null; out.replaceChildren(el('p', `Checking ${file.name}…`, 'note'))
  const m = await me
  let r, bytes
  try { if (file.size > 300 << 20) return stop(['The zip is too large.']); bytes = new Uint8Array(await file.arrayBuffer()); r = await check(bytes, { trusted: !!m.trusted }) } catch { return stop(['The file could not be read.']) }
  if (!r.ok) return stop(r.errors, r.warnings)
  if (form.dataset.app && r.id !== form.dataset.app) return stop([`This zip is of ${r.id}, not ${form.dataset.app}. A different app goes in My apps, Upload a new app.`])
  const k = await post('known', { id: r.id })
  if (k.error) return stop([k.error])
  if (k.taken) return stop([`There is already an app named ${r.id}, by someone else. Give your folder another name.`])
  if (k.waits) return stop([`Version ${k.waits} is still waiting to be looked at. Take it back in Versions first if you want to send another.`])
  if (from && k.live && !newer(r.app.version, k.live)) { // nothing to send: only its next releases
    const b = el('section', '', 'result good'), p = el('p', '', 'acts'), go = el('button', 'Connect it', 'go'), bad = el('p', '', 'wrong'); bad.hidden = true; go.type = 'button'
    b.append(el('h2', `Version ${k.live} is in the store already`), el('p', `Release ${from.tag} is not newer, so there is nothing to send. Connect ${from.repo} and your next releases come in by themselves.`), bad, p); p.append(go)
    go.onclick = async () => { go.disabled = true; const r = await post('connect', { app: now0, github: from }); if (r.to) return location.assign(r.to); bad.textContent = r.error; bad.hidden = false; go.disabled = false }
    const now0 = r.id; return void (mine === turn && out.replaceChildren(b))
  }
  if (k.live && !newer(r.app.version, k.live)) return stop([`Version ${k.live} is in the store already. Give this one a higher version in app.json.`])
  const files = await readZip(bytes), json = JSON.parse(new TextDecoder().decode(await files.get(`${r.id}/app.json`).read()).replace(/^\ufeff/, '')), pic = async p => { const b = await files.get(`${r.id}/${p}`).read(), n = await named(b); if (!own.has(n)) own.set(n, URL.createObjectURL(new Blob([b], { type: 'image/png' }))); return n }
  // its icon, and what a zip from before had of its page: only to fill in a page that is not there yet
  const said = { icon: await pic('icon.png') }; for (const w of WORDS) if (r.app[w]) said[w] = r.app[w]
  if (r.app.screenshots) { const l = []; for (const s of r.app.screenshots) l.push(await pic(s)); said.shots = JSON.stringify(l) }
  if (mine !== turn) return
  now = { id: r.id, version: r.app.version, bytes, files, json, said, from }
  const page = { developer: '', link: '', kind: 'app', category: '', videos: '', cover: '', shots: '[]', ...said, ...k.app }
  if (k.base?.icon && k.base.icon !== said.icon) page.icon = said.icon // a new one came in this zip
  $('intro').textContent = `${r.app.name} ${r.app.version} is fine${k.live ? `, and follows ${k.live}` : ''}. ${RISK[r.risk]} ${k.app ? 'Its store page stays as it is: change what you like.' : 'Now write its store page.'}`
  fill({ ...page, notes: r.app.whats_new ?? from?.notes ?? '' })
  if (r.warnings.length) { const b = el('section', '', 'result warn'); b.append(list('Worth a look', r.warnings)); out.replaceChildren(b) } else out.replaceChildren()
  wrong.hidden = true; step(1); scrollTo(0, 0)
}
// The zip as it is sent: no page in its app.json, and the icon the page has. All the rest is as it came.
async function matched() {
  const j = { id: now.id, ...now.json, name: val.name.value.trim() }
  for (const w of [...WORDS.slice(1), 'screenshots', 'whats_new', 'updated', 'age', 'size_mb', '_help']) delete j[w]
  const change = new Map([[`${now.id}/app.json`, new TextEncoder().encode(JSON.stringify(j, null, 2) + '\n')]])
  if (val.icon.value !== now.said.icon) {
    const b = await fetch(own.get(val.icon.value) ?? '/' + val.icon.value).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('The icon is not there any more. Choose it again.'))), i = await createImageBitmap(new Blob([b]))
    change.set(`${now.id}/icon.png`, new Uint8Array(b))
    if (now.files.has(`${now.id}/tile.png`)) { // the round one of the home screen
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256; g.imageSmoothingQuality = 'high'; g.arc(128, 128, 128, 0, 7); g.clip(); g.drawImage(i, -20, -20, 296, 296)
      change.set(`${now.id}/tile.png`, new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()))
    }
  }
  return writeZip([...now.files].map(([n, f]) => [n, change.get(n) ?? f]))
}
const say = t => { wrong.textContent = t; wrong.hidden = false }
zip.addEventListener('change', () => { if (zip.files[0]) look(zip.files[0]); zip.value = '' })
for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over') })
for (const t of ['dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over') })
drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) look(e.dataTransfer.files[0]) })
$('another').addEventListener('click', () => { ++turn; now = null; out.replaceChildren(); step(0) })
form.addEventListener('submit', async e => {
  e.preventDefault(); if (!now || form.dataset.busy) return
  const b = form.querySelector('.acts .go')
  if (!$('own').checked) return say('Tick the box first.')
  form.dataset.busy = 1; b.disabled = true; wrong.hidden = true; bar.hidden = false; bar.value = 0
  try {
    const body = new Blob([await matched()], { type: 'application/zip' }), t = await post('ticket', {}); if (t.error) throw new Error(t.error)
    let url
    if (t.token) url = (await put(t.path, body, { access: 'public', token: t.token, contentType: 'application/zip', onUploadProgress: p => bar.value = p.percentage * .95 })).url
    else url = (await fetch(t.put, { method: 'POST', body }).then(r => r.json())).url
    bar.removeAttribute('value')
    const page = Object.fromEntries(PAGE.map(k => [k, val[k].value]))
    const r = await post('submit', { url, notes: val.notes.value, page, base: { icon: now.said.icon }, github: now.from })
    if (r.error) throw new Error(r.error)
    if (!r.ok) throw new Error(r.result.errors.join(' '))
    location.assign(r.to)
  } catch (x) { say(x.message || 'It could not be sent. Try again.') }
  finally { delete form.dataset.busy; b.disabled = false; bar.hidden = true }
})
github({ app: form.dataset.app, look })
