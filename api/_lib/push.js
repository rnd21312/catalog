/* Web Push واقعی — اعلان حتی وقتی اپ یا مرورگر بسته است.
   کلیدهای VAPID اگر در env نباشند، بار اول خودکار ساخته و در Redis نگه داشته
   می‌شوند (نیازی به تنظیم دستی نیست). هر دستگاه یک اشتراک دارد که به مشتری
   و/یا مدیرِ واردشده روی همان دستگاه وصل می‌شود؛ پس اعلان به گوشی، تبلت و
   کامپیوتر همان شخص با هم می‌رسد. */

import crypto from 'node:crypto'
import { kv } from './kv.js'

const K = { push: 'petnode:push', config: 'petnode:config' }
export const DEVICES = ['mobile', 'tablet', 'desktop']

/* سرور به آدرسی که مرورگر داده POST می‌زند؛ فقط سرویس‌های Push واقعی مجازند
   تا کسی نتواند سرور را به آدرس دلخواه (SSRF) بفرستد. */
const PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|mozaws\.net|notify\.windows\.com|push\.apple\.com)(:\d+)?\//i

const idOf = (endpoint) => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32)
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)

let lib = null
const webpush = async () => (lib ||= (await import('web-push')).default)

let cached = null
/** کلیدهای VAPID: از env یا ساخته‌شده و ذخیره در Redis */
export async function vapid(origin) {
  const env = process.env
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)
    return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || subjectOf(origin) }
  if (cached) return cached
  let v = await kv.hget(K.config, 'vapid')
  if (!v) {
    const keys = (await webpush()).generateVAPIDKeys()
    // دو درخواست هم‌زمان نباید دو جفت کلید متفاوت بسازند
    await kv.hsetnx(K.config, 'vapid', { ...keys, subject: subjectOf(origin), createdAt: Date.now() })
    v = await kv.hget(K.config, 'vapid')
  }
  return (cached = { ...v, subject: env.VAPID_SUBJECT || v.subject })
}

// اپل subject محلی را رد می‌کند؛ آدرس https خود سایت بهترین گزینه است
const subjectOf = (origin) =>
  /^https:\/\//.test(origin || '') && !/localhost|127\.0\.0\.1/.test(origin) ? origin : 'mailto:push@petnode.app'

export const originOf = (req) => {
  const h = req?.headers || {}
  const host = h['x-forwarded-host'] || h.host
  return host ? `${h['x-forwarded-proto'] || 'https'}://${host}` : ''
}

/** ثبت یا به‌روزرسانی اشتراک این دستگاه و اتصالش به مشتری/مدیر واردشده */
export async function subscribe({ body, user, admin, req }) {
  const s = body?.subscription
  if (!s?.endpoint || !PUSH_HOST.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) return { error: 'اشتراک اعلان معتبر نیست' }
  const id = idOf(s.endpoint)
  let prev = (await kv.hget(K.push, id)) || {}
  // سرویس Push اشتراک را چرخانده (pushsubscriptionchange): حساب‌های وصل منتقل می‌شوند
  if (!prev.id && body.oldEndpoint) {
    const oldId = idOf(String(body.oldEndpoint))
    const old = await kv.hget(K.push, oldId)
    if (old) {
      prev = { ...old, id }
      await kv.hdel(K.push, oldId)
    }
  }
  const unlink = [].concat(body.unlink || [])
  const now = Date.now()
  const rec = {
    id,
    endpoint: s.endpoint,
    keys: { p256dh: str(s.keys.p256dh, 200), auth: str(s.keys.auth, 100) },
    device: DEVICES.includes(body.device) ? body.device : prev.device || 'desktop',
    ua: str(req?.headers?.['user-agent'], 180),
    userId: user ? user.id : unlink.includes('user') ? null : prev.userId || null,
    adminId: admin ? admin.id : unlink.includes('admin') ? null : prev.adminId || null,
    createdAt: prev.createdAt || now,
    seenAt: now,
    // مدیر این دستگاه را غیرفعال کرده باشد، ثبت دوباره از طرف اپ آن را فعال نمی‌کند
    blocked: Boolean(prev.blocked),
    label: prev.label || '',
    lastPushAt: prev.lastPushAt || 0,
    lastOkAt: prev.lastOkAt || 0,
    lastError: prev.lastError || '',
    fails: prev.fails || 0,
    sent: prev.sent || 0,
  }
  await kv.hset(K.push, id, rec)
  return { ok: true, device: rec.device }
}

export async function unsubscribe(endpoint) {
  if (endpoint) await kv.hdel(K.push, idOf(String(endpoint)))
}

export async function unlinkAccount(kind, id) {
  const field = kind === 'admin' ? 'adminId' : 'userId'
  for (const sub of await kv.hvals(K.push)) {
    if (sub[field] === id) await kv.hset(K.push, sub.id, { ...sub, [field]: null })
  }
}

const matches = (s, aud) =>
  aud === 'all' ||
  (aud === 'users' && Boolean(s.userId)) ||
  (aud === 'admins' && Boolean(s.adminId)) ||
  (aud.startsWith('user:') && s.userId === aud.slice(5)) ||
  (aud.startsWith('admin:') && s.adminId === aud.slice(6))

/** مقصد کلیک روی اعلان — لینک‌های داخلی سایت به مسیر واقعی تبدیل می‌شوند */
function urlFor(link, toAdmin) {
  const l = String(link || '')
  if (l.startsWith('order:')) return toAdmin ? `/admin?order=${encodeURIComponent(l.slice(6))}` : `/account?order=${encodeURIComponent(l.slice(6))}`
  if (l.startsWith('cat:')) return `/?cat=${encodeURIComponent(l.slice(4))}`
  if (l.startsWith('product:')) return `/?p=${encodeURIComponent(l.slice(8))}`
  if (l.startsWith('/') || /^https:\/\//.test(l)) return l
  return toAdmin ? '/admin' : '/'
}

/** ارسال Push برای یک اعلان؛ اشتراک‌های منقضی (404/410) پاک می‌شوند */
export async function pushTo(n, { devices } = {}) {
  const all = await kv.hvals(K.push)
  const only = [].concat(devices || []).filter((d) => DEVICES.includes(d))
  const targets = all.filter((s) => s && !s.blocked && (n.only ? s.id === n.only : matches(s, n.audience)) && (!only.length || only.includes(s.device)))
  if (!targets.length) return { sent: 0, failed: 0, targets: 0 }

  const keys = await vapid()
  const wp = await webpush()
  const toAdmin = n.audience === 'admins' || n.audience.startsWith('admin:')
  let sent = 0
  let failed = 0

  const one = async (s) => {
    // اعلان مدیر روی دستگاهی که هم مشتری است، باید پنل را باز کند
    const asAdmin = toAdmin || (!s.userId && s.adminId && n.type === 'order')
    const actions = (n.actions || []).slice(0, 2)
    const payload = JSON.stringify({
      id: n.id,
      title: n.title,
      body: n.body,
      type: n.type,
      image: n.image || undefined,
      url: urlFor(n.link || actions[0]?.link, asAdmin),
      // دکمه‌های روی خود اعلان (اندروید، کروم و اج دسکتاپ)
      actions: actions.map((a, i) => ({ action: `a${i}`, title: a.label, url: urlFor(a.link, asAdmin) })),
    })
    try {
      await wp.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, {
        vapidDetails: keys,
        TTL: 3 * 24 * 3600,
        urgency: n.type === 'order' || n.type === 'alert' ? 'high' : 'normal',
        timeout: 8000,
      })
      sent++
      await kv.hset(K.push, s.id, { ...s, lastPushAt: Date.now(), lastOkAt: Date.now(), lastError: '', fails: 0, sent: (s.sent || 0) + 1 })
    } catch (e) {
      failed++
      // اشتراک منقضی (دستگاه اپ را حذف کرده یا اجازه را پس گرفته) پاک می‌شود
      if (e?.statusCode === 404 || e?.statusCode === 410) await kv.hdel(K.push, s.id)
      else {
        console.warn('push failed', e?.statusCode, e?.body || e?.message)
        await kv.hset(K.push, s.id, { ...s, lastPushAt: Date.now(), lastError: String(e?.statusCode || e?.message || 'خطا').slice(0, 80), fails: (s.fails || 0) + 1 })
      }
    }
  }

  for (let i = 0; i < targets.length; i += 40) await Promise.all(targets.slice(i, i + 40).map(one))
  return { sent, failed, targets: targets.length }
}

/** آمار دستگاه‌های مشترک برای پنل */
export async function stats() {
  const all = (await kv.hvals(K.push)).filter(Boolean)
  const by = { mobile: 0, tablet: 0, desktop: 0 }
  all.forEach((s) => (by[s.device] = (by[s.device] || 0) + 1))
  return {
    total: all.length,
    devices: by,
    users: all.filter((s) => s.userId).length,
    admins: all.filter((s) => s.adminId).length,
    guests: all.filter((s) => !s.userId && !s.adminId).length,
    blocked: all.filter((s) => s.blocked).length,
  }
}

/* ---------------- مدیریت دستگاه‌ها (پنل) ---------------- */
export const listDevices = async () => (await kv.hvals(K.push)).filter(Boolean).map(({ keys, endpoint, ...d }) => ({ ...d, service: serviceOf(endpoint) }))

/** سرویس Push از روی آدرس — فقط برای نمایش */
function serviceOf(endpoint = '') {
  if (/googleapis\.com/.test(endpoint)) return 'Google (کروم/اندروید)'
  if (/mozilla|mozaws/.test(endpoint)) return 'Mozilla (فایرفاکس)'
  if (/windows\.com/.test(endpoint)) return 'Microsoft (اج)'
  if (/apple\.com/.test(endpoint)) return 'Apple (سافاری/آیفون)'
  return 'نامشخص'
}

export async function updateDevice(id, patch) {
  const d = await kv.hget(K.push, id)
  if (!d) return null
  const next = { ...d }
  if (patch.blocked !== undefined) next.blocked = Boolean(patch.blocked)
  if (patch.label !== undefined) next.label = str(patch.label, 40)
  await kv.hset(K.push, id, next)
  return next
}

export async function removeDevice(id) {
  const d = await kv.hget(K.push, id)
  if (d) await kv.hdel(K.push, id)
  return d
}

/** اعلان آزمایشی فقط به یک دستگاه (حتی اگر در فهرست گیرنده‌ها نباشد) */
export async function testDevice(id, n) {
  const d = await kv.hget(K.push, id)
  if (!d) return null
  if (d.blocked) return { sent: 0, failed: 0, targets: 0, blocked: true }
  return pushTo({ ...n, audience: 'all', only: id })
}
