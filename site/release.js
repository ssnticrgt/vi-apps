// A new version of App Store VI: looked at here, then uploaded.
import { put } from '@vercel/blob/client'
import { checkStore } from '../tools/storezip.mjs'
import { post } from '/app.js'
const $ = i => document.getElementById(i), drop = $('drop'), zip = $('zip'), out = $('result'), form = $('publish'), wrong = $('wrong'), bar = $('bar')
let now = null, turn = 0
const tell = (cls, title, more = []) => { const s = document.createElement('section'); s.className = 'result ' + cls; const h = document.createElement('h2'); h.textContent = title; s.append(h); for (const t of more) { const p = document.createElement('p'); p.textContent = t; s.append(p) } out.replaceChildren(s) }
async function look(file) {
  const mine = ++turn; now = null; form.hidden = true; tell('', `Checking ${file.name}…`)
  let r; try { r = file.size > 60 << 20 ? { errors: ['The zip is too large.'] } : await checkStore(new Uint8Array(await file.arrayBuffer())) } catch { r = { errors: ['The file could not be read.'] } }
  if (mine !== turn) return
  if (!r.ok) return tell('bad', 'It cannot be published', r.errors)
  now = file; tell('good', `App Store VI ${r.version}`, ['The signature is right.']); form.hidden = false; form.dataset.version = r.version; wrong.hidden = true
}
zip.addEventListener('change', () => { if (zip.files[0]) look(zip.files[0]); zip.value = '' })
for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over') })
for (const t of ['dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over') })
drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) look(e.dataTransfer.files[0]) })
form.addEventListener('submit', async e => {
  e.preventDefault(); if (!now || form.dataset.busy || !confirm(`Publish App Store VI ${form.dataset.version}? Everyone who has it gets it the next time they play.`)) return
  const b = form.querySelector('.go'); form.dataset.busy = 1; b.disabled = true; wrong.hidden = true; bar.hidden = false; bar.value = 0
  try {
    const t = await post('ticket', {}); if (t.error) throw new Error(t.error)
    const url = t.token ? (await put(t.path, now, { access: 'public', token: t.token, contentType: 'application/zip', onUploadProgress: p => bar.value = p.percentage * .95 })).url : (await fetch(t.put, { method: 'POST', body: now }).then(r => r.json())).url
    bar.removeAttribute('value')
    const r = await post('release', { url, notes: form.elements.notes.value }); if (r.error) throw new Error(r.error)
    location.reload()
  } catch (x) { wrong.textContent = x.message || 'It could not be sent. Try again.'; wrong.hidden = false }
  finally { delete form.dataset.busy; b.disabled = false; bar.hidden = true }
})
