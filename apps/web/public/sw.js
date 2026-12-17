self.addEventListener('push', (event) => {
  const { id, title } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body: 'Nota · 提醒时间到了',
      tag: id,
      icon: '/nota.svg',
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/?page=reminders'));
});
