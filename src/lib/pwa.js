// سرویس‌ورکر، به‌روزرسانی، پاک‌کردن کش از راه دور، و Web Push.
//
// به‌روزرسانی: سرویس‌ورکر autoUpdate است؛ اینجا هر ۵ دقیقه و هر بار برگشتن به اپ
// نسخهٔ تازه بررسی می‌شود و با فعال شدنش صفحه خودکار دوباره بار می‌شود.
// «پاک‌کردن کش همه» (پنل مدیر): purgeAt در سند کاتالوگ بالا می‌رود؛ هر دستگاه که ببیند،
// کش‌ها را پاک و صفحه را دوباره بار می‌کند. سرویس‌ورکر unregister نمی‌شود چون
// اشتراک اعلان (Push) به همان ثبت وصل است و با آن از بین می‌رفت.

import { registerSW } from 'virtual:pwa-register'
import { api, getSession, onLogout } from './api.js'
import { go } from './nav.js'

/* ---------------- دستگاه ---------------- */
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  // آیپدهای جدید خودشان را مک معرفی می‌کنند
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** 'mobile' | 'tablet' | 'desktop' — برای ارسال هدفمند اعلان */
export function device() {
  const ua = navigator.userAgent
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet'
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'tablet'
  if (navigator.userAgentData?.mobile || /Mobi|iPhone|iPod|Android/i.test(ua)) return 'mobile'
  return 'desktop'
}

const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v)
      return true
    } catch {
      return false
    }
  },
}

/* ---------------- سرویس‌ورکر ---------------- */
let started = false
export function startPwa() {
  if (started || !('serviceWorker' in navigator)) return
  started = true
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return
      const check = () => !document.hidden && navigator.onLine && reg.update().catch(() => {})
      setInterval(check, 5 * 60 * 1000)
      document.addEventListener('visibilitychange', check)
    },
  })
  // پیام‌های push-sw.js: اعلان تازه رسید / روی اعلان کلیک شد
  navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data || {}
    if (d.type === 'push') window.dispatchEvent(new CustomEvent('petnode:push', { detail: d.payload }))
    if (d.type === 'navigate' && d.url) openUrl(d.url)
  })
}

/** مسیر داخلی (از کلیک روی اعلان) بدون بارگذاری دوباره */
export function openUrl(url) {
  try {
    const u = new URL(url, location.origin)
    if (u.origin !== location.origin) return window.open(u.href, '_blank', 'noopener')
    go(u.pathname + u.search)
  } catch {}
}

/* ---------------- پاک‌کردن کش ---------------- */
const PURGE_KEY = 'petnode.purgeSeen'

/** کش‌ها پاک و صفحه با آخرین نسخه دوباره بار می‌شود (سبد و نشست‌ها دست نمی‌خورند) */
export async function hardRefresh() {
  try {
    const keys = await caches.keys()
    await Promise.all(keys.map((k) => caches.delete(k)))
  } catch {}
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    await reg?.update()
  } catch {}
  try {
    localStorage.removeItem('petnode.catalog.v1')
  } catch {}
  location.reload()
}

/** با هر نسخهٔ تازهٔ کاتالوگ صدا زده می‌شود */
export function checkPurge(at, { silent = false } = {}) {
  at = Number(at) || 0
  if (!at) return
  const seen = Number(store.get(PURGE_KEY)) || 0
  if (at <= seen) return
  // اگر نشود ثبت کرد، بارگذاری دوباره را هم نمی‌زنیم تا حلقهٔ بی‌پایان نشود
  if (!store.set(PURGE_KEY, String(at))) return
  // اولین اجرای این دستگاه با کد جدید: چیز کهنه‌ای برای پاک‌کردن نیست
  if (!seen || silent) return
  hardRefresh()
}

/* ---------------- Web Push ---------------- */
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const notifPermission = () => ('Notification' in window ? Notification.permission : 'unsupported')
/** آیفون/آیپد فقط وقتی اپ به صفحهٔ اصلی اضافه شده باشد اعلان می‌گیرد (iOS ۱۶٫۴+) */
export const needsInstallForPush = () => isIOS() && !isStandalone()

const PUSH_KEY = 'petnode.push'
export const pushActive = () => store.get(PUSH_KEY) === '1' && notifPermission() === 'granted'

const b64 = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
const fromB64 = (s) => {
  const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

const ready = () =>
  Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 8000))])

async function currentSubscription() {
  if (!pushSupported() || notifPermission() !== 'granted') return null
  const reg = await ready()
  return reg ? reg.pushManager.getSubscription() : null
}

/** اشتراک این دستگاه را به مشتری و مدیرِ واردشده وصل می‌کند */
async function link(sub, unlink = []) {
  const body = { subscription: sub.toJSON(), device: device() }
  const user = getSession('user')
  const admin = getSession('admin')
  const drop = [...unlink, !user && 'user', !admin && 'admin'].filter(Boolean)
  await api('push/subscribe', { method: 'POST', body: { ...body, unlink: drop }, as: user ? 'user' : undefined })
  if (admin) await api('push/subscribe', { method: 'POST', body, as: 'admin' })
}

/**
 * فعال‌سازی اعلان: اجازه (اگر ask) → اشتراک → ثبت روی سرور.
 * خروجی { ok, reason } — reason: 'denied' | 'default' | 'unsupported' | 'ios-install' | 'no-sw' | 'error'
 */
export async function enablePush({ ask = true } = {}) {
  if (needsInstallForPush()) return { ok: false, reason: 'ios-install' }
  if (!pushSupported()) return { ok: false, reason: 'unsupported' }
  let perm = Notification.permission
  if (perm === 'default' && ask) perm = await Notification.requestPermission()
  if (perm !== 'granted') return { ok: false, reason: perm }
  try {
    const reg = await ready()
    if (!reg) return { ok: false, reason: 'no-sw' }
    const { key } = await api('push/key')
    let sub = await reg.pushManager.getSubscription()
    // اگر کلید سرور عوض شده باشد، اشتراک قدیمی دیگر کار نمی‌کند
    if (sub && sub.options?.applicationServerKey && b64(sub.options.applicationServerKey) !== key) {
      await sub.unsubscribe().catch(() => {})
      sub = null
    }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64(key) })
    await link(sub)
    store.set(PUSH_KEY, '1')
    return { ok: true }
  } catch (e) {
    console.warn('push', e)
    return { ok: false, reason: 'error', message: e.message }
  }
}

/** بعد از ورود/خروج: اشتراک موجود به حساب درست وصل بماند (بدون پرسیدن اجازه) */
export async function syncPushIdentity() {
  try {
    const sub = await currentSubscription()
    if (sub) await link(sub)
    else if (notifPermission() === 'granted') await enablePush({ ask: false })
  } catch {}
}

export async function disablePush() {
  try {
    const sub = await currentSubscription()
    if (sub) {
      await api('push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {})
      await sub.unsubscribe()
    }
  } catch {}
  store.set(PUSH_KEY, '0')
}

// خروج از حساب: این دستگاه دیگر اعلان‌های شخصی آن حساب را نگیرد
onLogout(async (kind) => {
  try {
    const sub = await currentSubscription()
    if (sub) await api('push/subscribe', { method: 'POST', body: { subscription: sub.toJSON(), device: device(), unlink: [kind] } })
  } catch {}
})

/* ---------------- موقعیت مکانی ---------------- */
const POS_KEY = 'petnode.lastPos'
export const lastPosition = () => {
  try {
    return JSON.parse(store.get(POS_KEY)) || null
  } catch {
    return null
  }
}

/** اجازهٔ موقعیت؛ نتیجه برای مرکز اولیهٔ نقشهٔ ثبت سفارش نگه داشته می‌شود */
export function askLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ ok: false, reason: 'unsupported' })
    navigator.geolocation.getCurrentPosition(
      (p) => {
        store.set(POS_KEY, JSON.stringify({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), at: Date.now() }))
        resolve({ ok: true })
      },
      (e) => resolve({ ok: false, reason: e.code === 1 ? 'denied' : 'error' }),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 },
    )
  })
}

export async function locationPermission() {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state // granted | denied | prompt
  } catch {
    return lastPosition() ? 'granted' : 'prompt'
  }
}
