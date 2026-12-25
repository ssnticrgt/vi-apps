import { put } from '@vercel/blob/client'
import { check, RISK } from '../tools/check.mjs'
import { post, me } from '/app.js'
const $ = i => document.getElementById(i), drop = $('drop'), zip = $('zip'), out = $('result'), send = $('sendit'), wrong = $('wrong'), bar = $('bar')
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n }
const list = (title, v) => { const s = el('div'); s.append(el('h3', title)); const u = el('ul'); for (const t of v) u.append(el('li', t)); s.append(u); return s }
let turn = 0, ready = null
function result(r, title) {
  const box = el('section', '', 'result ' + (r.ok ? 'good' : 'bad'))
  box.append(el('h2', title)); if (r.errors.length) box.append(list('To fix', r.errors)); if (r.warnings.length) box.append(list('Worth a look', r.warnings)); if (r.ok) box.append(el('p', RISK[r.risk]))
  out.replaceChildren(box)
}
async function look(file) {
  const mine = ++turn; ready = null; send.hidden = true
  out.replaceChildren(el('p', `Checking ${file.name}…`, 'note'))
  const m = await me; let r
  try { r = file.size > 300 << 20 ? { ok: false, errors: ['The zip is too large.'], warnings: [] } : await check(new Uint8Array(await file.arrayBuffer()), { trusted: !!m.trusted }) }
  catch { r = { ok: false, errors: ['The file could not be read.'], warnings: [] } }
  if (mine !== turn) return
  result(r, r.ok ? `${r.app.name} ${r.app.version} is ready` : `${r.errors.length} ${r.errors.length === 1 ? 'thing' : 'things'} to fix`)
  if (!r.ok) return
  ready = file; $('notes').value = r.app.whats_new ?? ''; send.hidden = !m.name; $('signin').hidden = !!m.name
}
zip.addEventListener('change', () => { if (zip.files[0]) look(zip.files[0]); zip.value = '' })
for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over') })
for (const t of ['dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over') })
drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) look(e.dataTransfer.files[0]) })
send.addEventListener('submit', async e => {
  e.preventDefault(); if (!ready || send.dataset.busy) return
  const b = send.querySelector('button'), say = t => { wrong.textContent = t; wrong.hidden = false }
  if (!$('own').checked) return say('Tick the box first.')
  send.dataset.busy = 1; b.disabled = true; wrong.hidden = true; bar.hidden = false; bar.value = 0
  try {
    const t = await post('ticket', {}); if (t.error) throw new Error(t.error)
    let url
    if (t.token) url = (await put(t.path, new Blob([ready], { type: 'application/zip' }), { access: 'public', token: t.token, contentType: 'application/zip', onUploadProgress: p => bar.value = p.percentage * .95 })).url
    else url = (await fetch(t.put, { method: 'POST', body: ready }).then(r => r.json())).url
    bar.removeAttribute('value')
    const r = await post('submit', { url, notes: $('notes').value })
    if (r.error) throw new Error(r.error)
    if (!r.ok) { result({ ok: false, ...r.result }, 'Not ready yet'); send.hidden = true; return }
    location.assign(r.to)
  } catch (x) { say(x.message || 'It could not be sent. Try again.') }
  finally { delete send.dataset.busy; b.disabled = false; bar.hidden = true }
})
