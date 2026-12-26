// Only shows notifications and opens the site when one is pressed. It keeps nothing and is not asked for pages.
addEventListener('install', () => skipWaiting())
addEventListener('activate', e => e.waitUntil(clients.claim()))
const tell = async text => { for (const c of await clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage(text) }
addEventListener('push', e => {
  let n = {}; try { n = e.data.json().notification ?? {} } catch {}
  e.waitUntil(registration.showNotification(n.title ?? 'VI Apps', { body: n.body ?? '', tag: n.tag, icon: '/img/app192.png', data: n.navigate ?? '/dashboard/review' }).then(() => tell('shown'), x => tell(String(x))))
})
addEventListener('notificationclick', e => {
  e.notification.close()
  const at = new URL(e.notification.data, location.origin), to = new URL(at.pathname, location.origin)
  e.waitUntil(clients.matchAll({ type: 'window' }).then(async l => { const w = l.find(c => new URL(c.url).pathname === to.pathname); if (w) { await w.navigate(to.href).catch(() => {}); return w.focus() } return clients.openWindow(to.href) }))
})
