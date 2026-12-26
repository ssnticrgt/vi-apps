// Only shows notifications and opens the site when one is pressed. It keeps nothing and is not asked for pages.
addEventListener('push', e => { let d = {}; try { d = e.data.json() } catch {} e.waitUntil(registration.showNotification(d.title ?? 'VI Apps', { body: d.body ?? '', tag: d.tag, icon: '/img/app192.png', data: d.to ?? '/dashboard/review' })) })
addEventListener('notificationclick', e => {
  e.notification.close()
  const to = new URL(e.notification.data, location.origin); if (to.origin !== location.origin) return
  e.waitUntil(clients.matchAll({ type: 'window' }).then(async l => { const w = l.find(c => new URL(c.url).pathname === to.pathname); if (w) { await w.navigate(to.href).catch(() => {}); return w.focus() } return clients.openWindow(to.href) }))
})
