import { post } from '/app.js'
const f = document.getElementById('link'), wrong = f.querySelector('.wrong'), b = f.querySelector('button'), name = document.getElementById('newname'), wait = document.getElementById('wait')
// from the picture that Leonida Link shows: the code is in it
const given = new URLSearchParams(location.search), to = given.get('to') === 'leonida' ? '/leonida' : null
if (given.get('code')) { f.elements.code.value = given.get('code').slice(0, 12); b.focus(); f.querySelector('a[href^="/login"]').href = '/login?next=' + encodeURIComponent('/link' + location.search) }
const say = t => { wrong.textContent = t; wrong.hidden = !t }
f.addEventListener('submit', async e => {
  e.preventDefault(); say(''); b.disabled = true
  const r = await post('link', { code: f.elements.code.value, name: name.hidden ? '' : f.elements.name.value })
  b.disabled = false
  if (r.error) return say(r.error)
  if (r.ask) { say(r.wrong ?? ''); name.hidden = false; f.elements.name.required = true; return f.elements.name.focus() }
  f.hidden = true; wait.hidden = false
  for (;;) {
    await new Promise(r => setTimeout(r, 2500))
    const s = await post('linked', { key: r.key })
    if (s.wait) continue
    if (s.error) { f.hidden = false; wait.hidden = true; f.elements.code.value = ''; return say(s.error) }
    if (to) s.to = to
    if (!s.code) return location.assign(s.to)
    wait.replaceChildren(); const { recovery } = await import('/app.js'); return recovery(wait, s)
  }
})
