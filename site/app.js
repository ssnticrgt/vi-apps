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
const SIZES = { icon: [256, 256], cover: [880, 496], shot: [384, 768] }
async function picture(file, kind) {
  const [w, h] = SIZES[kind]; let i
  try { i = await createImageBitmap(file) } catch { throw new Error(`${file.name} is not a picture this browser can read.`) }
  const c = document.createElement('canvas'), g = c.getContext('2d'), k = Math.max(w / i.width, h / i.height)
  c.width = w; c.height = h; g.imageSmoothingQuality = 'high'
  if (kind === 'icon') { g.beginPath(); g.roundRect(0, 0, w, h, w * .23); g.clip() }
  g.drawImage(i, (w - i.width * k) / 2, (h - i.height * k) / 2, i.width * k, i.height * k)
  const b = await new Promise(r => c.toBlob(r, 'image/png')), r = await fetch('/api/image', { method: 'POST', headers: { 'content-type': 'image/png' }, body: b }).then(r => r.json()).catch(() => ({ error: 'The picture could not be sent.' }))
  if (r.error) throw new Error(r.error)
  return r.name
}
// ---- the page of an app being changed, and how it will look on the phone
export const own = new Map() // pictures that are only in the zip so far: name, address
const src = n => own.get(n) ?? '/' + n, editor = $('.editor form'), shots = $('#shotlist'), saved = () => { if (editor.dataset.do) tell('Press Save to keep it.') }
const list = () => JSON.parse(editor.elements.shots.value || '[]')
function paint() {
  const s = $('.screen'), v = n => editor.elements[n].value.trim(), put = (n, t) => $(`[data-v=${n}]`, s).textContent = t
  for (const n of ['icon', 'cover']) { const i = $(`[data-v=${n}]`, s); i.hidden = !v(n); if (v(n)) i.src = src(v(n)) }
  put('name', v('name') || 'Name'); put('subtitle', v('subtitle')); put('description', v('description')); put('developer', v('developer') || s.dataset.by); put('category', v('category'))
  $('[data-v=shots]', s).replaceChildren(...list().map(n => { const i = new Image(); i.src = src(n); i.alt = ''; return i }))
}
function shotList() {
  shots.replaceChildren(...list().map(n => {
    const l = document.createElement('li'); l.dataset.name = n
    l.innerHTML = '<img alt="Screenshot" width="96" height="192"><div><button type="button" class="link" data-move="-1" aria-label="Move left">←</button><button type="button" class="link" data-move="1" aria-label="Move right">→</button><button type="button" class="link" data-off>Remove</button></div>'
    $('img', l).src = src(n); return l
  })); paint()
}
export function fill(page) {
  for (const [k, v] of Object.entries(page)) if (editor.elements[k]) editor.elements[k].value = v
  for (const p of $$('[data-pic]')) { const v = $('input[type=hidden]', p).value, i = $('img', p), off = $('[data-clear]', p); i.hidden = !v; if (v) i.src = src(v); if (off) off.hidden = !v }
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
    $('[data-clear]', p)?.addEventListener('click', () => { v.value = ''; fill({}) })
  }
  const keep = l => { editor.elements.shots.value = JSON.stringify(l); shotList() }
  shots.addEventListener('click', e => {
    const b = e.target.closest('button'), l = b?.closest('li'); if (!l) return
    const all = list(), i = [...shots.children].indexOf(l), [n] = all.splice(i, 1)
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
