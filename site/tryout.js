import { check, RISK } from '../tools/check.mjs'
import { post, me } from '/app.js'
const $ = i => document.getElementById(i), drop = $('drop'), zip = $('zip'), out = $('result'), sent = $('sent')
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n }
const SAID = { sent: 'On its way. Is Receive My Test Apps on in the game?', here: 'On your phone', no: 'You said no in the game', failed: 'It stopped', gone: 'Removed from your phone', old: 'Not picked up in two days' }
let until = 0, timer
async function show() {
  clearTimeout(timer)
  const r = await post('tests', {})
  if (r.tests) sent.replaceChildren(...(r.tests.length ? r.tests.map(t => { const l = el('li'), w = el('span'); w.append(el('b', `${t.name} ${t.version}`)); l.append(w, el('span', SAID[t.status], 'state ' + ({ here: 'live', failed: 'rejected', sent: 'pending' }[t.status] ?? ''))); if (t.why) l.firstChild.append(el('p', t.why, 'wrong'))
    if (t.again && t.status !== 'sent') { const b = el('button', 'Send again', 'go quiet small'); b.onclick = async () => { b.disabled = true; const r = await post('retest', { id: t.id }); if (r.error) { b.disabled = false; b.textContent = r.error } else watch() }; l.append(b) }
    return l }) : [el('li', 'Nothing yet.')]))
  if (Date.now() < until && !document.hidden) timer = setTimeout(show, 4000)
}
const watch = () => { until = Date.now() + 10 * 60000; show() }
async function look(file) {
  out.replaceChildren(el('p', `Checking ${file.name}…`, 'note'))
  const m = await me; let r
  try {
    if (file.size > 4 << 20) r = { errors: ['Larger than 4 MB. Copy the folder into VODKA\\scripts\\app_store_vi\\apps yourself.'], warnings: [] }
    else {
      r = await check(new Uint8Array(await file.arrayBuffer()), { trusted: !!m.trusted, test: true })
      if (r.ok) { const s = await fetch('/api/test', { method: 'POST', headers: { 'content-type': 'application/zip' }, body: file }).then(r => r.json()); if (s.error) r = { errors: [s.error], warnings: [] }; else if (!s.ok) r = s.result }
    }
  } catch { r = { errors: ['It could not be sent. Try again.'], warnings: [] } }
  const good = r.ok && !r.errors.length, box = el('section', '', 'result ' + (good ? 'good' : 'bad'))
  box.append(el('h2', good ? `${r.app.name} ${r.app.version} was sent` : r.errors.some(e => e.includes('app.json')) ? 'app.json is not valid' : 'Not sent'))
  const u = el('ul'); for (const t of [...r.errors, ...r.warnings]) u.append(el('li', t)); if (u.children.length) box.append(u)
  if (good) box.append(el('p', RISK[r.risk]))
  out.replaceChildren(box); if (good) watch()
}
zip.addEventListener('change', () => { if (zip.files[0]) look(zip.files[0]); zip.value = '' })
for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over') })
for (const t of ['dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over') })
drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) look(e.dataTransfer.files[0]) })
// coming back from the game: what happened there shows at once
document.addEventListener('visibilitychange', () => { if (!document.hidden) show() })
show()
