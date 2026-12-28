// "Check now" on an app that is on GitHub: this browser asks GitHub, the site takes what is new.
import { releases } from './github.js'
import { post } from '/app.js'
const at = document.getElementById('repo'), b = document.getElementById('recheck'), no = document.getElementById('norecheck')
b.addEventListener('click', async () => {
  b.disabled = true; b.textContent = 'One moment…'; no.hidden = true
  try { const now = await releases(at.dataset.repo) ?? { gone: true }, r = await post('recheck', { app: at.dataset.app, now }); if (r.error) throw new Error(r.error); location.reload() }
  catch (e) { no.textContent = e.message; no.hidden = false; b.disabled = false; b.textContent = 'Check now' }
})
