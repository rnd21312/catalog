// منطق مشترک مرورگر و سرور — api/_lib همین فایل را import می‌کند
// تا قیمت نهایی، تخفیف، کوپن و دسترسی‌ها در دو طرف یکسان حساب شوند.
// (سرور به قیمتی که مرورگر می‌فرستد اعتماد نمی‌کند؛ خودش دوباره حساب می‌کند.)

export const ORDER_STATUS = [
  { id: 'new', label: 'جدید', tone: 'new' },
  { id: 'confirmed', label: 'تأیید شده', tone: 'ok' },
  { id: 'sent', label: 'ارسال شده', tone: 'ok' },
  { id: 'done', label: 'تحویل شده', tone: 'done' },
  { id: 'canceled', label: 'لغو شده', tone: 'bad' },
]

/* نقش‌ها — «*» یعنی همه‌چیز، از جمله مدیریت ادمین‌ها */
export const ROLES = {
  owner: { label: 'مالک سایت', perms: ['*'] },
  manager: { label: 'مدیر کل', perms: ['catalog', 'content', 'orders', 'users', 'notify', 'coupons'] },
  editor: { label: 'ویرایشگر کاتالوگ', perms: ['catalog', 'content'] },
  support: { label: 'پشتیبانی سفارش', perms: ['orders', 'users', 'notify'] },
}

export const can = (role, perm) => {
  const p = ROLES[role]?.perms || []
  return p.includes('*') || p.includes(perm)
}

/* ---------------- اعداد و تلفن ---------------- */

/** ارقام فارسی و عربی را به لاتین تبدیل می‌کند */
export const toEn = (s) =>
  String(s ?? '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

/** موبایل ایران: ۱۱ رقم با شروع ۰۹ (۹۸ و +۹۸ هم پذیرفته می‌شود) */
export function normalizePhone(raw) {
  let s = toEn(raw).replace(/[^\d+]/g, '')
  if (s.startsWith('+98')) s = '0' + s.slice(3)
  else if (s.startsWith('0098')) s = '0' + s.slice(4)
  else if (s.startsWith('98') && s.length === 12) s = '0' + s.slice(2)
  else if (s.startsWith('9') && s.length === 10) s = '0' + s
  return s
}
export const phoneValid = (s) => /^09\d{9}$/.test(s)

/* ---------------- موجودی ---------------- */

/** null یعنی موجودی نامحدود (عدد وارد نشده) */
export const stockOf = (p) => (p?.stock === '' || p?.stock == null ? null : Math.max(0, Math.floor(Number(p.stock) || 0)))

export const isAvailable = (p) => p?.inStock !== false && (stockOf(p) === null || stockOf(p) > 0)

/* ---------------- تخفیف محصول ---------------- */
// product.discount = { type: 'percent' | 'fixed', value, from?, until? }  (from/until: timestamp)

export function activeDiscount(p, now = Date.now()) {
  const d = p?.discount
  if (!d || !(Number(d.value) > 0)) return null
  if (d.from && now < d.from) return null
  if (d.until && now > d.until) return null
  return d
}

export function finalPrice(p, now = Date.now()) {
  const base = Math.max(0, Number(p?.price) || 0)
  const d = activeDiscount(p, now)
  if (!d || !base) return base
  const off = d.type === 'fixed' ? Number(d.value) : Math.round((base * Math.min(100, Number(d.value))) / 100)
  return Math.max(0, base - off)
}

export function discountPercent(p, now = Date.now()) {
  const base = Number(p?.price) || 0
  const f = finalPrice(p, now)
  return base > 0 && f < base ? Math.round((1 - f / base) * 100) : 0
}

/* ---------------- کوپن ---------------- */
// coupon = { code, type, value, minTotal, maxDiscount, from, until, maxUses, used, active }

export function couponDiscount(c, subtotal, now = Date.now()) {
  if (!c || c.active === false) return { ok: false, error: 'کد تخفیف معتبر نیست' }
  if (c.from && now < c.from) return { ok: false, error: 'این کد هنوز فعال نشده است' }
  if (c.until && now > c.until) return { ok: false, error: 'مهلت این کد تمام شده است' }
  if (c.maxUses && (c.used || 0) >= c.maxUses) return { ok: false, error: 'ظرفیت این کد تمام شده است' }
  if (c.minTotal && subtotal < c.minTotal) return { ok: false, error: 'مبلغ سفارش به حداقل این کد نمی‌رسد', minTotal: c.minTotal }
  let amount = c.type === 'fixed' ? Number(c.value) || 0 : Math.round((subtotal * Math.min(100, Number(c.value) || 0)) / 100)
  if (c.maxDiscount) amount = Math.min(amount, c.maxDiscount)
  amount = Math.max(0, Math.min(amount, subtotal))
  return { ok: true, amount }
}

/* ---------------- نمایش پاپ‌آپ/بنر در بازهٔ زمانی ---------------- */
export const inWindow = (x, now = Date.now()) =>
  x?.active !== false && (!x.from || now >= x.from) && (!x.until || now <= x.until)

/* ---------------- ورودی تاریخ ---------------- */
/** timestamp → مقدار <input type="datetime-local"> به وقت محلی */
export const toLocalInput = (ts) => {
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fromLocalInput = (v) => (v ? new Date(v).getTime() || null : null)
