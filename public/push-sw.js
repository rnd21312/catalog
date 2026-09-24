/* بخش Push سرویس‌ورکر — workbox با importScripts این فایل را داخل sw.js می‌آورد.
   اعلان حتی وقتی هیچ تبی از سایت باز نیست (اپ یا مرورگر بسته) نشان داده می‌شود. */

self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = { body: event.data ? event.data.text() : '' }
  }
  const title = d.title || 'PETNODE'
  const options = {
    body: d.body || '',
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    image: d.image || undefined,
    tag: d.id || undefined,
    dir: 'rtl',
    lang: 'fa',
    data: { url: d.url || '/', actions: (d.actions || []).map((a) => a.url) },
    actions: (d.actions || []).slice(0, 2).map((a) => ({ action: a.action, title: a.title })),
    vibrate: [90, 40, 90],
    // اعلان سفارش تا وقتی مدیر نبیندش روی صفحه می‌ماند
    requireInteraction: d.type === 'order',
    timestamp: Date.now(),
  }
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options)
      // اپ باز است؟ مرکز اعلان و کاتالوگش همین حالا تازه شود
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      list.forEach((c) => c.postMessage({ type: 'push', payload: d }))
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // دکمهٔ روی اعلان (a0 / a1) → لینک همان دکمه؛ وگرنه لینک اصلی اعلان
  const data = event.notification.data || {}
  const pick = /^a(\d)$/.exec(event.action || '')
  const url = new URL((pick && data.actions?.[pick[1]]) || data.url || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = list.find((c) => new URL(c.url).origin === self.location.origin)
      if (open) {
        await open.focus()
        open.postMessage({ type: 'navigate', url })
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})

// سرویس Push اشتراک را عوض کرد (انقضا/چرخش کلید): بی‌صدا دوباره ثبت می‌شود
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const { key } = await (await fetch('/api/push/key')).json()
      const raw = atob((key + '='.repeat((4 - (key.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
      const sub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)),
      })
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON(), oldEndpoint: event.oldSubscription?.endpoint }),
      })
    })(),
  )
})
