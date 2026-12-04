// Consultório Dra. Dalila Soares: service worker mínimo (permite instalar no celular).
// Não guarda nada em cache: sempre busca a versão mais recente do sistema.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

// lembretes da agenda: notificação enviada pelo servidor
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Agenda', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Lembrete da agenda', { body: d.body || '', tag: d.tag || 'agenda', renotify: true, requireInteraction: true, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) { if ('focus' in c) { c.focus(); return; } } return self.clients.openWindow(url); }));
});
