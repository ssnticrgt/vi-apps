const find = document.getElementById('find'), chips = [...document.querySelectorAll('#chips button')], none = document.getElementById('none')
let kind = ''
function show() {
  const q = find.value.trim().toLowerCase()
  let n = 0
  for (const a of document.querySelectorAll('#apps .app')) { a.hidden = !((!kind || a.dataset.kind === kind) && (!q || a.dataset.words.includes(q))); n += !a.hidden }
  for (const h of document.querySelectorAll('#apps .set')) h.hidden = !h.nextElementSibling.querySelector('.app:not([hidden])')
  none.hidden = n > 0
}
find.addEventListener('input', show)
for (const c of chips) c.addEventListener('click', () => { kind = c.dataset.kind; for (const o of chips) o.setAttribute('aria-pressed', String(o === c)); show() })
show()
