// Notifications in this browser, for who runs the site.
import { post } from '/app.js'
const box = document.getElementById('notify'), say = box.querySelector('p'), on = box.querySelector('[data-on]'), off = box.querySelector('[data-off]'), again = box.querySelector('[data-test]')
const key = Uint8Array.from(atob(box.dataset.key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const show = (text, sub) => { say.textContent = text; on.hidden = sub !== null; off.hidden = again.hidden = !sub }
const ON = 'On. This browser tells you when somebody sends an app.', OFF = 'Get one on this phone or PC when somebody sends an app.'
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const same = s => { const k = new Uint8Array(s.options.applicationServerKey ?? []); return k.length === key.length && k.every((b, i) => b === key[i]) }
const reg = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? await navigator.serviceWorker.register('/sw.js').catch(() => null) : null
if (!key.length) show('They are not set up.', undefined)
else if (!reg) show(apple ? 'On an iPhone: press Share, then Add to Home Screen. Open VI Apps from there, sign in and come back to Review.' : 'This browser cannot get them. Try Chrome, Edge or Firefox, not in a private window.', undefined)
else {
  let sub = await reg.pushManager.getSubscription()
  if (sub && !same(sub)) { await sub.unsubscribe(); sub = null }
  const blocked = () => show('They are blocked for this site. Allow them in the site settings of your browser, then load this page again.', undefined)
  // said again each time: the site may have forgotten it
  if (sub && (await post('push', { ...sub.toJSON(), quiet: true })).error) show('The site could not be reached. Load this page again.', sub)
  else if (Notification.permission === 'denied') blocked()
  else show(sub ? ON : OFF, sub)
  const wait = () => show('Lock your phone or go to its home screen now. The test comes in 5 seconds.', sub)
  navigator.serviceWorker.addEventListener('message', e => show(e.data === 'shown' ? `On. The last one arrived here at ${new Date().toLocaleTimeString()}.` : `It arrived, but this browser did not show it: ${e.data}`, sub))
  const busy = f => async e => { const b = e.currentTarget; b.disabled = true; try { await f() } catch (x) { show(x.message || 'It did not work. Try again.', sub) } finally { b.disabled = false } }
  const tested = r => { if (r.error) throw new Error(r.error); show(r.how === 'sent' ? `On. The test was sent at ${new Date().toLocaleTimeString()}. ${apple ? 'Nothing came? On the iPhone, look in Settings, Notifications, VI Apps: Allow Notifications, Lock Screen, Banners and Sounds. A Focus such as Do Not Disturb holds them back too.' : 'Nothing came? Allow notifications for your browser in the settings of this phone or PC.'}` : 'It is on, but the test did not go through. Turn it off and on again.', sub) }
  on.onclick = busy(async () => {
    if (await Notification.requestPermission() !== 'granted') return Notification.permission === 'denied' ? blocked() : show(OFF, null)
    await navigator.serviceWorker.ready
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    wait(); const r = await post('push', { ...sub.toJSON(), later: true }); if (r.error) { await sub.unsubscribe(); sub = null }
    tested(r)
  })
  off.onclick = busy(async () => { await post('unpush', { endpoint: sub.endpoint }); await sub.unsubscribe(); sub = null; show('Off in this browser.', null) })
  again.onclick = busy(async () => { wait(); tested(await post('push', { ...sub.toJSON(), later: true })) })
}
