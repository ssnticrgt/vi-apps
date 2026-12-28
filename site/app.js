// Who you are, forms, ratings and comments, on pages that are the same for everyone until this runs.
const $ = (s, at = document) => at.querySelector(s), $$ = (s, at = document) => [...at.querySelectorAll(s)]
export const post = async (what, data) => {
  try {
    const r = await fetch('/api/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
    return await r.json()
  } catch { return { error: 'The site cannot be reached. Try again.' } }
}
// a page as it is now, not as Vercel kept it
const again = at => { const u = new URL(location); u.searchParams.set('now', Date.now()); u.hash = at ?? ''; location.replace(u) }
{ const u = new URL(location); if (u.searchParams.has('now')) { u.searchParams.delete('now'); history.replaceState(null, '', u) } }
const tell = text => { let t = $('#toast'); if (!t) { t = document.createElement('p'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t) } t.textContent = text; t.hidden = false; clearTimeout(tell.t); tell.t = setTimeout(() => t.hidden = true, 5000) }
export function recovery(form, r) {
  const box = document.createElement('div'); box.className = 'note code'
  box.innerHTML = '<h2>Your recovery code</h2><p>Write it down or take a picture. It is the only way back in if you forget your password, and it is not shown again.</p><p><output></output></p><p class="acts"><button type="button" class="go quiet">Copy</button><a class="go">I have it</a></p>'
  $('output', box).textContent = r.code; $('a', box).href = r.to
  $('button', box).onclick = async e => { try { await navigator.clipboard.writeText(r.code); e.target.textContent = 'Copied' } catch { getSelection().selectAllChildren($('output', box)) } }
  form.replaceWith(box); $("a", box).href = r.to; box.tabIndex = -1; box.focus()
}
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-do]'); if (!f) return
  e.preventDefault()
  if (f.dataset.busy || (f.dataset.ask && !confirm(f.dataset.ask))) return
  const wrong = $('.wrong[role=alert]', f), b = $('button.go:not([type=button])', f), was = b.textContent
  const data = Object.fromEntries([...new FormData(f)].filter(([, v]) => typeof v === 'string'))
  if (f.dataset.do === 'login') data.next = new URLSearchParams(location.search).get('next') ?? ''
  f.dataset.busy = 1; b.disabled = true; b.textContent = 'One moment…'; wrong.hidden = true
  const r = await post(f.dataset.do, data)
  delete f.dataset.busy; b.disabled = false; b.textContent = was
  if (r.error) { wrong.textContent = r.error; wrong.hidden = false; return }
  if (r.code) return recovery(f, r)
  if (r.said) { tell(r.said); $$('input[type=password]', f).forEach(i => i.value = ''); return }
  if (r.again) return again(r.at)
  if (r.to) location.assign(r.to)
})
// ---- the list of apps
const find = $('#find')
if (find) {
  const chips = $$('#chips button'), none = $('#none'), sort = $('#sort'), first = $('ul.apps'), order = [...first.children]; let kind = ''
  const show = () => {
    const q = find.value.trim().toLowerCase(); let n = 0
    for (const a of $$('#apps .app')) { a.hidden = !((!kind || a.dataset.kind.split('|').includes(kind)) && (!q || a.dataset.words.includes(q))); n += !a.hidden }
    none.hidden = n > 0
  }
  find.addEventListener('input', show)
  for (const c of chips) c.addEventListener('click', () => { kind = c.dataset.kind; for (const o of chips) o.setAttribute('aria-pressed', String(o === c)); show() })
  sort.addEventListener('change', () => { const k = sort.value; first.append(...(k ? [...order].sort((a, b) => b.dataset[k] - a.dataset[k]) : order)) })
  show()
}
for (const v of $$('[data-video]')) v.addEventListener('click', () => { const i = document.createElement('iframe'); i.src = `https://www.youtube-nocookie.com/embed/${v.dataset.video}?autoplay=1`; i.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; i.title = 'Video'; v.replaceWith(i) })
// ---- who you are
const here = document.body.dataset.app
export const me = /(^|; )vi_in=1/.test(document.cookie) ? fetch('/api/me' + (here ? '?app=' + here : '')).then(r => r.json()).catch(() => ({})) : Promise.resolve({})
me.then(m => {
  if (!m.name) return
  const at = $('#me'); at.innerHTML = '<details class="menu"><summary><img class="face" alt="" width="34" height="34"><span></span></summary><div><a href="/dashboard">Creator dashboard</a><a>My page</a><a href="/account">Account</a><form data-do="logout"><p class="wrong" role="alert" hidden></p><button class="go">Sign out</button></form></div></details>'
  $('img', at).src = `/img/a/${m.face}.svg`; $('span', at).textContent = m.shown; $$('a', at)[1].href = '/u/' + m.name
  if (m.waiting) { const a = document.createElement('a'); a.href = '/dashboard/review'; a.textContent = `Review (${m.waiting})`; $('div', at).prepend(a); $('summary', at).classList.add('new') }
  const menu = $('.menu', at); document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false }); document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus() } })
  if (!here) return
  for (const o of $$('.out')) o.hidden = true
  $('#say').hidden = false
  if (m.may) $('#mine').hidden = false
  if (!m.own) {
    $('#give').hidden = false
    const paint = n => $$('#give button').forEach(b => { b.setAttribute('aria-pressed', String(+b.dataset.n === m.star)); b.classList.toggle('on', +b.dataset.n <= n) })
    paint(m.star)
    for (const b of $$('#give button')) {
      b.onmouseenter = () => paint(+b.dataset.n); b.onmouseleave = () => paint(m.star)
      b.onclick = async () => { const n = +b.dataset.n === m.star ? 0 : +b.dataset.n, r = await post('star', { app: here, n }); r.error ? tell(r.error) : again('ratings') }
    }
  }
  for (const c of $$('.comments li')) {
    const own = c.dataset.by === m.name, does = $(':scope > .does', c); does.hidden = false
    for (const b of $$('button', does)) {
      const k = b.dataset.act
      b.hidden = k === 'uncomment' ? !(own || m.admin) : k === 'report' ? own : !k
      b.onclick = async () => {
        if (k === 'reply') {
          let f = $(':scope > form', c); if (f) return f.remove()
          f = $('#say form').cloneNode(true); f.elements.body.value = ''; $('.field span', f).textContent = 'Your reply'; $('.wrong', f).hidden = true
          const p = document.createElement('input'); p.type = 'hidden'; p.name = 'parent'; p.value = c.dataset.id; f.append(p); does.after(f); return f.elements.body.focus()
        }
        if (k === 'uncomment' && !confirm('Delete this comment?')) return
        const r = await post(k, { id: c.dataset.id }); r.error ? tell(r.error) : r.said ? tell(r.said) : again('comments')
      }
    }
  }
})
// ---- pictures: cut to the size the phone needs, here, then sent
const SIZES = { icon: [256, 256], cover: [880, 496], shot: [384, 768], wide: [768, 432] }, WIDE = /w\.png$/
const raw = new Map() // name: { i, kind, at }, the whole picture and what of it shows, to choose again
function cut(c, { i, kind, at }) {
  const [w, h] = SIZES[kind], g = c.getContext('2d'), k = Math.max(w / i.width, h / i.height) * at.z, W = i.width * k, H = i.height * k
  const put = (n, all, p) => Math.min(0, Math.max(n - all, n / 2 - p * all)), x = put(w, W, at.x), y = put(h, H, at.y)
  at.x = (w / 2 - x) / W; at.y = (h / 2 - y) / H
  c.width = w; c.height = h; g.imageSmoothingQuality = 'high'
  if (kind === 'icon') { g.beginPath(); g.roundRect(0, 0, w, h, w * .23); g.clip() }
  g.drawImage(i, x, y, W, H); return k
}
async function send(p) {
  const c = document.createElement('canvas'); cut(c, p)
  const b = await new Promise(r => c.toBlob(r, 'image/png')), r = await fetch('/api/image', { method: 'POST', headers: { 'content-type': 'image/png' }, body: b }).then(r => r.json()).catch(() => ({ error: 'The picture could not be sent.' }))
  if (r.error) throw new Error(r.error)
  raw.set(r.name, p); return r.name
}
async function picture(file, kind) {
  let i; try { i = await createImageBitmap(file) } catch { throw new Error(`${file.name} is not a picture this browser can read.`) }
  return send({ i, kind: kind === 'shot' && i.width > i.height ? 'wide' : kind, at: { x: .5, y: .5, z: 1 } })
}
// What of a picture shows: moved by dragging or with the arrows. The new name, or null.
function adjust(name) {
  const was = raw.get(name), p = { ...was, at: { ...was.at } }, d = document.createElement('dialog'); d.className = 'crop'
  d.innerHTML = `<h2>Choose what shows</h2><p class="dim">Drag the picture to move it.</p>${/shot|wide/.test(p.kind) ? '<div class="pick"><button type="button" data-k="shot">Upright</button><button type="button" data-k="wide">Wide</button></div>' : ''}<canvas tabindex="0" aria-label="The picture. The arrow keys move it"></canvas><label class="field"><span>Zoom</span><input type="range" min="1" max="4" step=".01"></label><p class="wrong" role="alert" hidden></p><p class="acts"><button type="button" class="go">Use it</button><button type="button" class="link">Cancel</button></p>`
  const c = $('canvas', d), z = $('input', d), wrong = $('.wrong', d); let k = 1, from = null
  const draw = () => { k = cut(c, p); for (const b of $$('[data-k]', d)) b.setAttribute('aria-pressed', String(b.dataset.k === p.kind)) }
  const move = (x, y) => { p.at.x -= x / (p.i.width * k); p.at.y -= y / (p.i.height * k); draw() }
  z.value = p.at.z; z.oninput = () => { p.at.z = +z.value; draw() }
  for (const b of $$('[data-k]', d)) b.onclick = () => { p.kind = b.dataset.k; draw() }
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); from = [e.clientX, e.clientY] }
  c.onpointermove = e => { if (!from) return; const s = c.width / c.getBoundingClientRect().width; move((e.clientX - from[0]) * s, (e.clientY - from[1]) * s); from = [e.clientX, e.clientY] }
  c.onpointerup = c.onpointercancel = () => { from = null }
  c.onkeydown = e => { const m = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key]; if (m) { e.preventDefault(); move(...m) } }
  document.body.append(d); draw(); d.showModal()
  return new Promise(done => {
    let r = null
    $('.go', d).onclick = async e => { e.target.disabled = true; wrong.hidden = true; try { r = await send(p); d.close() } catch (x) { wrong.textContent = x.message; wrong.hidden = false; e.target.disabled = false } }
    $('.link', d).onclick = () => d.close(); d.onclose = () => { d.remove(); done(r) }
  })
}
// ---- the page of an app being changed, and how it will look on the phone
export const own = new Map() // pictures that are only in the zip so far: name, address
const src = n => own.get(n) ?? '/' + n, editor = $('.editor form'), shots = $('#shotlist'), saved = () => { if (editor.dataset.do && editor.dataset.do !== 'announce') tell('Press Save to keep it.') }
const list = () => JSON.parse(editor.elements.shots.value || '[]')
// Whatever has a data-v shows that field of the form.
function paint() {
  const by = $('.screen')?.dataset.by, no = { name: 'Name', developer: by }
  for (const t of $$('.look [data-v]')) {
    const n = t.dataset.v, v = editor.elements[n]?.value?.trim() ?? ''
    if (t.localName === 'img') { t.hidden = !v; if (v) t.src = src(v) }
    else if (n === 'shots') t.replaceChildren(...list().map(n => { const i = new Image(); i.src = src(n); i.alt = ''; if (WIDE.test(n)) i.className = 'wide'; return i }))
    else if (editor.elements[n]) t.textContent = v || t.dataset.no || no[n] || ''
  }
}
function shotList() {
  shots.replaceChildren(...list().map(n => {
    const l = document.createElement('li'); l.dataset.name = n; if (WIDE.test(n)) l.className = 'wide'
    l.innerHTML = `<img alt="Screenshot">${raw.has(n) ? '<button type="button" class="link" data-adjust>Adjust</button>' : ''}<div><button type="button" class="link" data-move="-1" aria-label="Move left">←</button><button type="button" class="link" data-move="1" aria-label="Move right">→</button><button type="button" class="link" data-off>Remove</button></div>`
    $('img', l).src = src(n); return l
  })); paint()
}
export function fill(page) {
  for (const [k, v] of Object.entries(page)) if (editor.elements[k]) editor.elements[k].value = v
  for (const p of $$('[data-pic]')) { const v = $('input[type=hidden]', p).value, i = $('img', p), off = $('[data-clear]', p); i.hidden = !v; if (v) i.src = src(v); if (off) off.hidden = !v; $('[data-adjust]', p).hidden = !raw.has(v) }
  shotList()
}
if (editor) {
  editor.addEventListener('input', paint)
  for (const p of $$('[data-pic]')) {
    const v = $('input[type=hidden]', p)
    $('input[type=file]', p).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return
      p.classList.add('busy')
      try { v.value = await picture(f, p.dataset.pic); fill({}); saved() } catch (x) { tell(x.message) }
      p.classList.remove('busy'); e.target.value = ''
    })
    $('[data-adjust]', p).addEventListener('click', async () => { const n = await adjust(v.value); if (n) { v.value = n; fill({}); saved() } })
    $('[data-clear]', p)?.addEventListener('click', () => { v.value = ''; fill({}) })
  }
  const keep = l => { editor.elements.shots.value = JSON.stringify(l); shotList() }
  shots.addEventListener('click', async e => {
    const b = e.target.closest('button'), l = b?.closest('li'); if (!l) return
    const all = list(), i = [...shots.children].indexOf(l)
    if ('adjust' in b.dataset) { const n = await adjust(l.dataset.name); if (n) { keep(list().map(o => o === l.dataset.name ? n : o)); saved() } return }
    const [n] = all.splice(i, 1)
    if (!('off' in b.dataset)) all.splice(Math.max(0, i + Number(b.dataset.move)), 0, n)
    keep(all)
  })
  $('#addshots').addEventListener('change', async e => {
    for (const f of [...e.target.files]) {
      if (list().length >= 8) { tell('Up to 8 screenshots.'); break }
      try { keep([...list(), await picture(f, 'shot')]); saved() } catch (x) { tell(x.message) }
    }
    e.target.value = ''
  })
  shotList()
}
