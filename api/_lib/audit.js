/* گزارش فعالیت مدیران — فقط مالک می‌بیند.
   هر کار تغییردهندهٔ مدیر (و هر ورود موفق/ناموفق به پنل) یک رکورد می‌شود:
   چه کسی، کی، از کجا (IP و دستگاه)، چه کاری، روی چه چیزی، و خلاصهٔ تغییر.
   فهرست Redis با سقف ۵۰۰۰ رکورد (LPUSH + LTRIM)؛ رکوردها قابل ویرایش یا حذف نیستند. */

import { kv } from './kv.js'

const KEY = 'petnode:audit'
export const AUDIT_MAX = 5000
const s = (v, max = 200) => String(v ?? '').trim().slice(0, max)

export const ipOf = (req) => {
  const h = req?.headers || {}
  return s(String(h['x-forwarded-for'] || h['x-real-ip'] || req?.socket?.remoteAddress || '').split(',')[0], 64)
}

/** خلاصهٔ مرورگر و سیستم‌عامل از user-agent — برای گزارش و فهرست دستگاه‌ها */
export function deviceOf(ua = '') {
  const u = String(ua)
  const os = /iPhone|iPad|iPod/.test(u)
    ? 'iOS'
    : /Android/.test(u)
      ? 'Android'
      : /Windows/.test(u)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(u)
          ? 'macOS'
          : /Linux/.test(u)
            ? 'Linux'
            : ''
  const browser = /SamsungBrowser/.test(u)
    ? 'Samsung Internet'
    : /Edg\//.test(u)
      ? 'Edge'
      : /OPR\/|Opera/.test(u)
        ? 'Opera'
        : /Firefox\//.test(u)
          ? 'Firefox'
          : /Chrome\//.test(u)
            ? 'Chrome'
            : /Safari\//.test(u)
              ? 'Safari'
              : ''
  return [browser, os].filter(Boolean).join(' · ') || 'نامشخص'
}

let seq = 0
/** ثبت یک رکورد. actor: مدیر انجام‌دهنده (یا null برای ورود ناموفق) */
export async function audit(req, actor, e) {
  const now = Date.now()
  const entry = {
    id: `${now.toString(36)}${(seq++ % 1296).toString(36).padStart(2, '0')}`,
    at: now,
    adminId: actor?.id || null,
    admin: actor ? s(actor.name || actor.username, 60) : null,
    username: s(actor?.username || e.username, 40),
    role: actor?.role || null,
    action: s(e.action, 40),
    target: s(e.target, 120),
    summary: s(e.summary, 400),
    meta: e.meta || undefined,
    ok: e.ok !== false,
    ip: ipOf(req),
    device: deviceOf(req?.headers?.['user-agent']),
  }
  try {
    await kv.lpushCapped(KEY, entry, AUDIT_MAX)
  } catch (err) {
    // گزارش نباید خود کار را خراب کند
    console.warn('audit', err?.message)
  }
  return entry
}

export async function readAudit({ admin, action, q, from, until, limit = 50, offset = 0 }) {
  const all = await kv.lrange(KEY, 0, AUDIT_MAX - 1)
  const term = s(q, 80).toLowerCase()
  const list = all.filter(
    (e) =>
      e &&
      (!admin || e.adminId === admin || (admin === 'unknown' && !e.adminId)) &&
      (!action || e.action === action || e.action.startsWith(`${action}.`)) &&
      (!from || e.at >= Number(from)) &&
      (!until || e.at <= Number(until)) &&
      (!term || `${e.summary} ${e.target} ${e.admin} ${e.username} ${e.ip}`.toLowerCase().includes(term)),
  )
  const n = Math.min(500, Math.max(1, Number(limit) || 50))
  const start = Math.max(0, Number(offset) || 0)
  return { items: list.slice(start, start + n), total: list.length, scanned: all.length }
}

/** آمار هر مدیر در ۳۰ روز اخیر (برای فهرست مدیران) */
export async function auditStats() {
  const since = Date.now() - 30 * 86400000
  const all = await kv.lrange(KEY, 0, AUDIT_MAX - 1)
  const by = {}
  for (const e of all) {
    if (!e?.adminId || e.at < since) continue
    const x = (by[e.adminId] ||= { actions: 0, lastActionAt: 0, failedLogins: 0 })
    if (e.action === 'auth.fail') x.failedLogins++
    else x.actions++
    x.lastActionAt = Math.max(x.lastActionAt, e.at)
  }
  return by
}

/* ---------------- خلاصهٔ تغییر کاتالوگ ----------------
   PUT کاتالوگ کل سند را می‌فرستد؛ اینجا معلوم می‌شود واقعاً چه عوض شده
   تا گزارش بگوید «قیمت ۳ محصول» نه «کاتالوگ ذخیره شد». */
const FIELD = {
  name: 'نام',
  price: 'قیمت',
  stock: 'موجودی',
  inStock: 'وضعیت موجودی',
  discount: 'تخفیف',
  image: 'تصویر',
  description: 'توضیح',
  category: 'دسته',
  pack: 'بسته‌بندی',
  priceUnit: 'قیمت برای',
  featured: 'ویژه',
}
const SETTING = {
  storeName: 'نام فروشگاه',
  logo: 'لوگو',
  tagline: 'توضیح فروشگاه',
  phone: 'تلفن',
  whatsapp: 'واتساپ',
  telegram: 'تلگرام',
  instagram: 'اینستاگرام',
  currency: 'واحد پول',
  note: 'یادداشت کاتالوگ',
  lowStock: 'آستانهٔ موجودی',
  pdfIntro: 'متن PDF',
  mapTiles: 'نقشه',
  font: 'فونت',
  accent: 'رنگ برند',
  ink: 'رنگ متن',
  bg: 'پس‌زمینه',
  pattern: 'پترن',
  cats: 'استیکرها',
}
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function diffList(before = [], after = [], label = (x) => x.title || x.name || x.label || x.id) {
  const old = new Map(before.map((x) => [x.id, x]))
  const now = new Map(after.map((x) => [x.id, x]))
  const added = after.filter((x) => !old.has(x.id)).map(label)
  const removed = before.filter((x) => !now.has(x.id)).map(label)
  const changed = after.filter((x) => old.has(x.id) && !same(old.get(x.id), x))
  return { added, removed, changed, old }
}

export function catalogDiff(cur, next) {
  const parts = []
  const meta = {}

  const p = diffList(cur.products, next.products, (x) => x.name)
  if (p.added.length) parts.push(`${p.added.length} محصول تازه`), (meta.productsAdded = p.added.slice(0, 20))
  if (p.removed.length) parts.push(`${p.removed.length} محصول حذف شد`), (meta.productsRemoved = p.removed.slice(0, 20))
  if (p.changed.length) {
    const fields = {}
    meta.productsChanged = p.changed.slice(0, 25).map((x) => {
      const o = p.old.get(x.id)
      const f = Object.keys({ ...o, ...x }).filter((k) => !same(o[k], x[k]))
      f.forEach((k) => (fields[k] = (fields[k] || 0) + 1))
      const change = { name: x.name, fields: f.map((k) => FIELD[k] || k) }
      if (f.includes('price')) change.price = [o.price, x.price]
      if (f.includes('stock')) change.stock = [o.stock ?? null, x.stock ?? null]
      return change
    })
    const top = Object.entries(fields)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => FIELD[k] || k)
      .join('، ')
    parts.push(`ویرایش ${p.changed.length} محصول (${top})`)
  }
  if (!p.added.length && !p.removed.length && !p.changed.length && !same(cur.products.map((x) => x.id), next.products.map((x) => x.id)))
    parts.push('تغییر ترتیب محصولات')

  for (const [key, label] of [
    ['categories', 'دسته'],
    ['banners', 'بنر'],
    ['popups', 'پاپ‌آپ'],
  ]) {
    if (same(cur[key], next[key])) continue
    const d = diffList(cur[key], next[key])
    const bits = []
    if (d.added.length) bits.push(`${d.added.length} تازه`)
    if (d.removed.length) bits.push(`${d.removed.length} حذف`)
    if (d.changed.length) bits.push(`${d.changed.length} ویرایش`)
    parts.push(`${label}: ${bits.join('، ') || 'ترتیب'}`)
    meta[key] = { added: d.added.slice(0, 10), removed: d.removed.slice(0, 10), changed: d.changed.slice(0, 10).map((x) => x.title || x.label || x.alt || x.id) }
  }

  const settings = Object.keys({ ...cur.settings, ...next.settings }).filter((k) => !same(cur.settings?.[k], next.settings?.[k]))
  if (settings.length) parts.push(`تنظیمات (${settings.slice(0, 4).map((k) => SETTING[k] || k).join('، ')})`), (meta.settings = settings.map((k) => SETTING[k] || k))
  if (!same(cur.pages, next.pages)) parts.push('صفحهٔ شرایط')

  return { summary: parts.join(' · '), meta, changed: parts.length > 0 }
}
