import { check, RISK } from './check.mjs'
const drop = document.getElementById('drop'), zip = document.getElementById('zip'), out = document.getElementById('result'), open = document.getElementById('open')
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n }
const list = (title, v) => { const s = el('div'); s.append(el('h3', title)); const u = el('ul'); for (const t of v) u.append(el('li', t)); s.append(u); return s }
let turn = 0
async function look(file) {
  const mine = ++turn
  out.replaceChildren(el('p', `Checking ${file.name}…`, 'note'))
  let r
  try { r = file.size > 420 << 20 ? { ok: false, errors: ['The zip is too large.'], warnings: [] } : await check(new Uint8Array(await file.arrayBuffer())) }
  catch { r = { ok: false, errors: ['The file could not be read.'], warnings: [] } }
  if (mine !== turn) return
  const box = el('section', '', 'result ' + (r.ok ? 'good' : 'bad'))
  box.append(el('h2', r.ok ? `${r.app.name} ${r.app.version} is ready` : `${r.errors.length} ${r.errors.length === 1 ? 'thing' : 'things'} to fix`))
  if (r.errors.length) box.append(list('To fix', r.errors))
  if (r.warnings.length) box.append(list('Worth a look', r.warnings))
  if (r.ok) box.append(el('p', RISK[r.risk]))
  out.replaceChildren(box)
  if (open && r.ok) { const u = new URL(open.href); u.searchParams.set('title', `App: ${r.app.name} ${r.app.version}`); open.href = u }
}
zip.addEventListener('change', () => { if (zip.files[0]) look(zip.files[0]); zip.value = '' })
for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over') })
for (const t of ['dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over') })
drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) look(e.dataTransfer.files[0]) })
