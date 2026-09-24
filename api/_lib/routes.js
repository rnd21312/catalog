/* همهٔ مسیرهای API در یک فایل — یک تابع سرورلس روی ورسل (سقف ۱۲ تابع پلن رایگان).
   اصل امنیتی: مرورگر فقط «چه می‌خواهم» را می‌فرستد؛ قیمت، تخفیف، موجودی
   و دسترسی همه این‌جا دوباره حساب می‌شوند. */

import crypto from 'node:crypto'
import { kv, NoDatabase, onVercel } from './kv.js'
import * as push from './push.js'
import { audit, auditStats, catalogDiff, deviceOf, ipOf, readAudit } from './audit.js'
import {
  burnTime,
  hashPassword,
  LOCK_MS,
  MAX_FAILS,
  newId,
  safeEqual,
  signToken,
  verifyPassword,
  verifyToken,
} from './security.js'
import { DEFAULT_CATEGORIES, DEFAULT_PAGES, DEFAULT_SETTINGS, SEED_PRODUCTS } from '../../src/data/seed.js'
import {
  can,
  couponDiscount,
  finalPrice,
  inWindow,
  isAvailable,
  normalizePhone,
  ORDER_STATUS,
  phoneValid,
  ROLES,
  stockOf,
  toEn,
} from '../../src/lib/shared.js'

const K = {
  catalog: 'petnode:catalog',
  images: 'petnode:images',
  admins: 'petnode:admins',
  adminByName: 'petnode:adminByName',
  adminByPhone: 'petnode:adminByPhone',
  users: 'petnode:users',
  userByPhone: 'petnode:userByPhone',
  orders: 'petnode:orders',
  coupons: 'petnode:coupons',
  notifs: 'petnode:notifs',
}

/* نشست‌ها طولانی و «لغزان»اند: هر بار باز شدن اپ توکن تازه می‌گیرد، پس کاربر فعال
   هیچ‌وقت خودبه‌خود بیرون نمی‌افتد. ابطال فوری همچنان با tv (تغییر رمز/نقش/مسدودی) است. */
const ADMIN_TTL = 30 * 24 * 3600
const USER_TTL = 180 * 24 * 3600

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message)
    this.status = status
    this.extra = extra
  }
}
const fail = (status, message, extra) => {
  throw new HttpError(status, message, extra)
}

const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)
const int = (v, dflt = 0) => {
  const n = Math.floor(Number(toEn(v).replace(/[^\d.-]/g, '')))
  return Number.isFinite(n) ? n : dflt
}
const arr = (v) => (Array.isArray(v) ? v : [])
const pub = ({ hash, fails, lockUntil, ...rest }) => rest

/* ================================================================ کاتالوگ */

const blankCatalog = () => ({
  rev: 0,
  updatedAt: Date.now(),
  products: SEED_PRODUCTS,
  categories: DEFAULT_CATEGORIES,
  settings: DEFAULT_SETTINGS,
  banners: [],
  popups: [],
  pages: DEFAULT_PAGES,
})

const normalizeCatalog = (doc) => ({
  ...blankCatalog(),
  ...doc,
  settings: { ...DEFAULT_SETTINGS, ...doc.settings },
  categories: arr(doc.categories).length ? doc.categories : DEFAULT_CATEGORIES,
  pages: { ...DEFAULT_PAGES, ...doc.pages },
  banners: arr(doc.banners),
  popups: arr(doc.popups),
  purgeAt: Number(doc.purgeAt) || 0,
})

/* تصویرهای data-URL داخل سند (محصول، بنر، پاپ‌آپ، لوگو، …) به هش تصویرها
   منتقل و با /api/img/<hash> جایگزین می‌شوند. شناسه از محتوا ساخته می‌شود، پس
   تصویر تکراری دوباره ذخیره نمی‌شود.
   چرا: سند با ۴۲ تصویر داخلی به ۱٫۹ مگابایت رسیده بود و سقف ۹۵۰ کیلوبایتی PUT
   هر ذخیره‌ای (از جمله بنر و پاپ‌آپ) را رد می‌کرد؛ مشتری‌ها هم نسخهٔ سرور را
   می‌گرفتند و تغییرها «یک لحظه دیده و بعد حذف» می‌شدند. */
const DATA_IMG = /^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/

function extractImages(value, found) {
  if (typeof value === 'string') {
    if (value.length > 1_400_000 || !value.startsWith('data:image/') || !DATA_IMG.test(value)) return value
    const id = 'h' + crypto.createHash('sha256').update(value).digest('hex').slice(0, 24)
    found.set(id, value)
    return `/api/img/${id}`
  }
  if (Array.isArray(value)) return value.map((v) => extractImages(v, found))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = extractImages(v, found)
    return out
  }
  return value
}

/** { doc, changed } — تصویرهای داخلی ذخیره و از سند بیرون کشیده می‌شوند */
async function externalizeImages(doc) {
  if (!JSON.stringify(doc).includes('"data:image/')) return { doc, changed: false }
  const found = new Map()
  const out = extractImages(doc, found)
  const list = [...found]
  for (let i = 0; i < list.length; i += 8) await Promise.all(list.slice(i, i + 8).map(([id, data]) => kv.hsetnx(K.images, id, data)))
  return { doc: out, changed: found.size > 0 }
}

async function readCatalog() {
  let doc = await kv.get(K.catalog)
  if (!doc) return blankCatalog()

  // مهاجرت از نسخهٔ قبلی: سفارش‌ها و رمز ادمین داخل همین سند عمومی بودند
  // و هر کسی با GET /api/catalog می‌دیدشان. یک‌بار منتقل و پاک می‌شوند.
  if (Array.isArray(doc.orders) || (doc.settings && 'adminPassword' in doc.settings)) {
    for (const o of doc.orders || []) await kv.hsetnx(K.orders, o.id, { userId: null, ...o })
    const { orders, ...rest } = doc
    const { adminPassword, ...settings } = rest.settings || {}
    doc = { ...rest, settings }
    await kv.set(K.catalog, doc)
  }

  // مهاجرت یک‌باره: سند چاق‌شده با تصویر داخلی سبک می‌شود و rev بالا می‌رود
  // تا همهٔ دستگاه‌ها (از جمله پنل مدیر) نسخهٔ سبک را بگیرند.
  const ext = await externalizeImages(doc)
  if (ext.changed) {
    doc = { ...ext.doc, rev: Number(doc.rev || 0) + 1, updatedAt: Date.now() }
    await kv.set(K.catalog, doc)
  }
  return normalizeCatalog(doc)
}

async function getCatalog(ctx) {
  const doc = await readCatalog()
  // pull دوره‌ای: اگر نسخه عوض نشده، سند کامل دوباره فرستاده نمی‌شود
  if (ctx.query.rev != null && Number(ctx.query.rev) === Number(doc.rev)) return { same: true, rev: doc.rev }
  return doc
}

async function putCatalog(ctx) {
  const a = needAdmin(ctx)
  const canCat = can(a.role, 'catalog')
  const canContent = can(a.role, 'content')
  if (!canCat && !canContent) fail(403, 'اجازهٔ ویرایش کاتالوگ را ندارید')

  const b = ctx.body
  if (!b || !Array.isArray(b.products)) fail(400, 'سند معتبر نیست')

  const cur = await readCatalog()
  // نسخهٔ قدیمی‌تر یا هم‌نسخه روی سرور نمی‌نویسد (دو ادمین هم‌زمان، یا سفارشی که موجودی را کم کرده)
  if (Number(cur.rev) >= Number(b.rev)) fail(409, 'نسخهٔ جدیدتری روی سرور هست', { rev: cur.rev })

  const { adminPassword, ...settings } = b.settings || {}
  const draft = {
    rev: Number(b.rev),
    updatedAt: Date.now(),
    // فیلدهایی که نقش اجازهٔ تغییرشان را ندارد از نسخهٔ سرور می‌آیند
    products: canCat ? b.products : cur.products,
    categories: canCat && arr(b.categories).length ? b.categories : cur.categories,
    settings: canContent ? { ...DEFAULT_SETTINGS, ...settings } : cur.settings,
    banners: canContent ? arr(b.banners) : cur.banners,
    popups: canContent ? arr(b.popups) : cur.popups,
    pages: canContent && b.pages ? b.pages : cur.pages,
    // فقط مسیر purge این را عوض می‌کند، نه نسخهٔ مرورگر مدیر
    purgeAt: cur.purgeAt || 0,
  }
  const { doc: next, changed } = await externalizeImages(draft)
  // سقف درخواست Upstash رایگان ۱ مگابایت است
  if (JSON.stringify(next).length > 950_000) fail(413, 'حجم کاتالوگ زیاد شده؛ تعداد محصولات یا متن‌ها را کم کنید')
  await kv.set(K.catalog, next)
  const diff = catalogDiff(cur, next)
  if (diff.changed) ctx.audit = { action: 'catalog.update', target: 'کاتالوگ', summary: diff.summary, meta: diff.meta }
  // اگر سرور سند را عوض کرد (تصویرها بیرون کشیده شدند) نسخهٔ نهایی را برمی‌گرداند
  return changed ? { ok: true, rev: next.rev, doc: next } : { ok: true, rev: next.rev }
}

/* «پاک‌کردن کش همهٔ کاربران»: هر دستگاهی که purgeAt تازه را ببیند، کش سرویس‌ورکر
   و نسخهٔ محلی کاتالوگ را دور می‌ریزد و با آخرین نسخهٔ سایت دوباره باز می‌شود. */
async function purgeClients(ctx) {
  const a = needAdmin(ctx)
  if (!can(a.role, 'content') && !can(a.role, 'catalog')) fail(403, 'دسترسی ندارید')
  const cur = await readCatalog()
  const now = Date.now()
  const next = { ...cur, purgeAt: now, rev: Number(cur.rev) + 1, updatedAt: now }
  await kv.set(K.catalog, next)
  ctx.audit = { action: 'system.purge', target: 'کش همهٔ کاربران', summary: 'پاک‌کردن کش مرورگر همهٔ کاربران' }
  return { ok: true, purgeAt: now, rev: next.rev }
}

/* تصویرها جدا از سند کاتالوگ نگه داشته می‌شوند تا pull پنج‌ثانیه‌ای سبک بماند.
   ponytail: تصویر حذف‌شده از محصول در هش می‌ماند؛ اگر حجم مهم شد، یک پاک‌سازی
   بنویسید که آدرس‌های /api/img استفاده‌نشده در کاتالوگ را HDEL کند. */
async function postImage(ctx) {
  const a = needAdmin(ctx)
  if (!can(a.role, 'catalog') && !can(a.role, 'content')) fail(403, 'دسترسی ندارید')
  const data = String(ctx.body?.data || '')
  if (!/^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(data)) fail(400, 'تصویر معتبر نیست')
  if (data.length > 1_400_000) fail(413, 'تصویر خیلی بزرگ است')
  const id = newId('i')
  await kv.hset(K.images, id, data)
  return { url: `/api/img/${id}` }
}

async function getImage(ctx, res) {
  const data = await kv.hget(K.images, ctx.params.id)
  if (!data) fail(404, 'تصویر پیدا نشد')
  const [, mime, b64] = /^data:([^;]+);base64,(.*)$/.exec(data) || []
  res.statusCode = 200
  res.setHeader('Content-Type', mime)
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  res.end(Buffer.from(b64, 'base64'))
  return RAW
}
const RAW = Symbol('raw')

/* ================================================================ نشست‌ها */

async function who(req) {
  const t = verifyToken(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''))
  if (!t) return {}
  if (t.k === 'a') {
    const a = await kv.hget(K.admins, t.id)
    if (a && a.active !== false && (a.tv || 0) === t.tv) return { admin: await touch(K.admins, a, req) }
  }
  if (t.k === 'u') {
    const u = await kv.hget(K.users, t.id)
    if (u && !u.blocked && (u.tv || 0) === t.tv) return { user: await touch(K.users, u, req) }
  }
  return {}
}

/** «آخرین بازدید»، IP و دستگاه — حداکثر هر ۵ دقیقه یک بار روی رکورد نوشته می‌شود */
async function touch(key, rec, req) {
  const now = Date.now()
  if (now - (rec.lastSeenAt || 0) < 5 * 60 * 1000) return rec
  const next = { ...rec, lastSeenAt: now, lastIp: ipOf(req), lastDevice: deviceOf(req.headers?.['user-agent']) }
  try {
    await kv.hset(key, rec.id, next)
  } catch {}
  return next
}

function needAdmin(ctx, perm) {
  if (!ctx.admin) fail(401, 'ابتدا به‌عنوان مدیر وارد شوید')
  if (perm && !can(ctx.admin.role, perm)) fail(403, 'این بخش در دسترسی نقش شما نیست')
  return ctx.admin
}
function needUser(ctx) {
  if (!ctx.user) fail(401, 'ابتدا وارد حساب کاربری شوید')
  return ctx.user
}

function strongEnough(pw, admin) {
  const s = String(pw || '')
  if (admin) {
    if (s.length < 8 || !/[A-Za-z]/.test(s) || !/\d/.test(s))
      fail(400, 'رمز مدیر: حداقل ۸ نویسه، شامل حرف انگلیسی و عدد')
  } else if (s.length < 6) fail(400, 'رمز عبور حداقل ۶ نویسه باشد')
  if (s.length > 128) fail(400, 'رمز عبور خیلی بلند است')
  return s
}

/** بررسی رمز با قفل موقت پس از چند تلاش ناموفق */
async function checkPassword(key, rec, pw) {
  if (rec.lockUntil && rec.lockUntil > Date.now()) {
    const min = Math.ceil((rec.lockUntil - Date.now()) / 60000)
    fail(429, `به‌خاطر تلاش‌های ناموفق، حساب ${min} دقیقه قفل است`)
  }
  if (!(await verifyPassword(pw, rec.hash))) {
    const fails = (rec.fails || 0) + 1
    await kv.hset(key, rec.id, { ...rec, fails, lockUntil: fails >= MAX_FAILS ? Date.now() + LOCK_MS : 0 })
    fail(401, 'اطلاعات ورود اشتباه است')
  }
  const next = { ...rec, fails: 0, lockUntil: 0, lastLoginAt: Date.now() }
  await kv.hset(key, rec.id, next)
  return next
}

/* پشتیبان نشست در کوکی HttpOnly.
   توکن اصلی در localStorage است، ولی سافاری/iOS و «پاک‌سازی داده» مرورگر آن را
   پاک می‌کنند و کاربر بیرون می‌افتد. کوکی سمت سرور از این محدودیت‌ها مستثناست؛
   اپ در شروع با auth/restore نشست را از آن بازمی‌سازد. کوکی فقط برای /api/auth
   فرستاده می‌شود و هیچ مسیر تغییردهنده‌ای با آن احراز نمی‌شود (پس CSRF ندارد). */
const COOKIE = { u: 'pn_u', a: 'pn_a' }

function parseCookies(req) {
  const out = {}
  String(req?.headers?.cookie || '')
    .split(';')
    .forEach((p) => {
      const i = p.indexOf('=')
      if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim())
    })
  return out
}

function setCookie(ctx, name, value, maxAge) {
  if (!ctx?.cookies) return
  const h = ctx.req?.headers || {}
  const secure = onVercel || h['x-forwarded-proto'] === 'https'
  ctx.cookies.push(`${name}=${encodeURIComponent(value)}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`)
}

const adminSession = (a, ctx) => {
  const token = signToken({ k: 'a', id: a.id, tv: a.tv || 0 }, ADMIN_TTL)
  setCookie(ctx, COOKIE.a, token, ADMIN_TTL)
  return { token, admin: pub(a) }
}
const userSession = (u, ctx) => {
  const token = signToken({ k: 'u', id: u.id, tv: u.tv || 0 }, USER_TTL)
  setCookie(ctx, COOKIE.u, token, USER_TTL)
  return { token, user: pub(u) }
}

/** بازسازی نشست‌ها از کوکی — وقتی حافظهٔ محلی مرورگر پاک شده باشد */
async function restore(ctx) {
  const c = parseCookies(ctx.req)
  const out = {}
  const tu = verifyToken(c[COOKIE.u])
  if (tu?.k === 'u') {
    const u = await kv.hget(K.users, tu.id)
    if (u && !u.blocked && (u.tv || 0) === tu.tv) out.user = userSession(u, ctx)
  }
  if (!out.user && c[COOKIE.u]) setCookie(ctx, COOKIE.u, '', 0)
  const ta = verifyToken(c[COOKIE.a])
  if (ta?.k === 'a') {
    const a = await kv.hget(K.admins, ta.id)
    if (a && a.active !== false && (a.tv || 0) === ta.tv) out.admin = adminSession(a, ctx)
  }
  if (!out.admin && c[COOKIE.a]) setCookie(ctx, COOKIE.a, '', 0)
  return out
}

function logout(ctx) {
  const kind = ctx.body?.kind
  if (kind !== 'admin') setCookie(ctx, COOKIE.u, '', 0)
  if (kind !== 'user') setCookie(ctx, COOKIE.a, '', 0)
  if (ctx.admin && kind !== 'user') ctx.audit = { action: 'auth.logout', summary: 'خروج از حساب مدیریت' }
  return { ok: true }
}

/* ================================================================ ادمین‌ها */

async function adminStatus() {
  return { needsSetup: (await kv.hlen(K.admins)) === 0, keyRequired: onVercel }
}

/** شمارهٔ موبایل اختیاری مدیر — با آن از همان فرم ورود اپ هم وارد می‌شود */
function adminPhone(raw) {
  if (raw == null || String(raw).trim() === '') return ''
  const phone = normalizePhone(raw)
  if (!phoneValid(phone)) fail(400, 'شماره موبایل مدیر معتبر نیست (مثل ۰۹۱۲۱۲۳۴۵۶۷)')
  return phone
}

async function makeAdmin(b) {
  const username = str(b.username, 32).toLowerCase()
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) fail(400, 'نام کاربری: ۳ تا ۳۲ نویسهٔ انگلیسی، عدد یا . _ -')
  const password = strongEnough(b.password, true)
  const phone = adminPhone(b.phone)
  const role = ROLES[b.role] ? b.role : 'editor'
  const id = newId('a')
  if (!(await kv.hsetnx(K.adminByName, username, id))) fail(409, 'این نام کاربری قبلاً استفاده شده')
  if (phone && !(await kv.hsetnx(K.adminByPhone, phone, id))) {
    await kv.hdel(K.adminByName, username)
    fail(409, 'این شماره برای مدیر دیگری ثبت شده است')
  }
  const admin = {
    id,
    username,
    phone,
    name: str(b.name, 60) || username,
    role,
    active: true,
    tv: 0,
    hash: await hashPassword(password),
    createdAt: Date.now(),
    notifSeen: Date.now(),
  }
  await kv.hset(K.admins, id, admin)
  return admin
}

async function adminSetup(ctx) {
  if (await kv.hlen(K.admins)) fail(403, 'حساب مالک قبلاً ساخته شده است')
  // روی سرور واقعی فقط کسی که ADMIN_KEY ورسل را دارد می‌تواند مالک شود
  if (onVercel) {
    if (!process.env.ADMIN_KEY) fail(501, 'متغیر ADMIN_KEY را در تنظیمات ورسل بگذارید')
    if (!safeEqual(ctx.body?.setupKey || '', process.env.ADMIN_KEY)) fail(401, 'کلید راه‌اندازی اشتباه است')
  }
  const owner = await makeAdmin({ ...ctx.body, role: 'owner' })
  ctx.auditActor = owner
  ctx.audit = { action: 'auth.setup', target: owner.username, summary: 'راه‌اندازی پنل و ساخت حساب مالک' }
  return adminSession(owner, ctx)
}

/** مدیر با نام کاربری یا شمارهٔ موبایل */
async function findAdmin(ident) {
  const raw = str(ident, 64)
  const phone = normalizePhone(raw)
  let id = phoneValid(phone) ? await kv.hget(K.adminByPhone, phone) : null
  if (!id && raw) id = await kv.hget(K.adminByName, raw.toLowerCase())
  return id ? kv.hget(K.admins, id) : null
}

async function adminLogin(ctx) {
  const pw = String(ctx.body?.password || '')
  const a = await findAdmin(ctx.body?.username)
  if (!a) {
    await burnTime(pw)
    await audit(ctx.req, null, { action: 'auth.fail', username: str(ctx.body?.username, 40), summary: 'ورود ناموفق — حساب ناموجود', ok: false })
    fail(401, 'اطلاعات ورود اشتباه است')
  }
  return adminEnter(ctx, a, pw, 'پنل مدیریت')
}

/** رمز مدیر را بررسی می‌کند و ورود موفق/ناموفق را در گزارش ثبت می‌کند */
async function adminEnter(ctx, a, pw, via) {
  let next
  try {
    next = await checkPassword(K.admins, a, pw)
  } catch (e) {
    await audit(ctx.req, a, { action: 'auth.fail', summary: `ورود ناموفق (${via}) — ${e.message}`, ok: false })
    throw e
  }
  if (next.active === false) {
    await audit(ctx.req, a, { action: 'auth.fail', summary: 'تلاش ورود با حساب غیرفعال', ok: false })
    fail(403, 'این حساب مدیر غیرفعال شده است')
  }
  next = { ...next, lastIp: ipOf(ctx.req), lastDevice: deviceOf(ctx.req.headers?.['user-agent']), lastSeenAt: Date.now(), logins: (next.logins || 0) + 1 }
  await kv.hset(K.admins, next.id, next)
  ctx.auditActor = next
  ctx.audit = { action: 'auth.login', summary: `ورود به پنل از ${via}` }
  return adminSession(next, ctx)
}

// با هر بار باز شدن پنل توکن تازه می‌شود (نشست لغزان)
const adminMe = (ctx) => adminSession(needAdmin(ctx), ctx)

async function adminPassword(ctx) {
  const a = needAdmin(ctx)
  if (!(await verifyPassword(ctx.body?.current || '', a.hash))) fail(401, 'رمز فعلی اشتباه است')
  const next = { ...a, hash: await hashPassword(strongEnough(ctx.body?.next, true)), tv: (a.tv || 0) + 1 }
  await kv.hset(K.admins, a.id, next)
  ctx.auditActor = next
  ctx.audit = { action: 'auth.password', summary: 'تغییر رمز خود (همهٔ نشست‌های دیگر بسته شد)' }
  return adminSession(next, ctx)
}

async function listAdmins(ctx) {
  needAdmin(ctx, 'admins')
  const [list, stats, devices] = await Promise.all([kv.hvals(K.admins), auditStats(), push.listDevices()])
  return {
    items: list
      .map((a) => ({
        ...pub(a),
        ...(stats[a.id] || { actions: 0, lastActionAt: 0, failedLogins: 0 }),
        devices: devices.filter((d) => d.adminId === a.id).length,
      }))
      .sort((x, y) => x.createdAt - y.createdAt),
  }
}

async function createAdmin(ctx) {
  needAdmin(ctx, 'admins')
  const created = await makeAdmin(ctx.body || {})
  ctx.audit = { action: 'admin.create', target: created.username, summary: `ساخت مدیر «${created.name}» با نقش ${ROLES[created.role]?.label}` }
  return { admin: pub(created) }
}

async function activeOwners() {
  return (await kv.hvals(K.admins)).filter((a) => a.role === 'owner' && a.active !== false)
}

async function updateAdmin(ctx) {
  const me = needAdmin(ctx, 'admins')
  const a = (await kv.hget(K.admins, ctx.params.id)) || fail(404, 'مدیر پیدا نشد')
  const b = ctx.body || {}
  const next = { ...a }
  let revoke = false

  if (b.username !== undefined) {
    next.username = str(b.username, 32).toLowerCase()
    if (!/^[a-z0-9_.-]{3,32}$/.test(next.username)) fail(400, 'نام کاربری باید ۳ تا ۳۲ حرف انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد')
    if (next.username !== a.username) revoke = true
  }

  if (b.name !== undefined) next.name = str(b.name, 60) || a.username
  if (b.phone !== undefined) {
    const phone = adminPhone(b.phone)
    next.phone = phone
    if (phone !== (a.phone || '')) revoke = true
  }
  if (b.role !== undefined && b.role !== a.role) {
    if (!ROLES[b.role]) fail(400, 'نقش نامعتبر است')
    next.role = b.role
    revoke = true
  }
  if (b.active !== undefined && Boolean(b.active) !== (a.active !== false)) {
    next.active = Boolean(b.active)
    revoke = true
  }
  if (b.password) {
    next.hash = await hashPassword(strongEnough(b.password, true))
    next.fails = 0
    next.lockUntil = 0
    revoke = true
  }
  // سایت هیچ‌وقت نباید بی‌مالک بماند
  const losesOwner = a.role === 'owner' && (next.role !== 'owner' || next.active === false)
  if (losesOwner && (await activeOwners()).length <= 1) fail(400, 'حداقل یک مالک فعال باید بماند')
  if (a.id === me.id && next.active === false) fail(400, 'نمی‌توانید حساب خودتان را غیرفعال کنید')

  // اعتبارسنجی کامل پیش از تغییر ایندکس‌های ورود؛ تعارض شماره نباید نام را رزرو نگه دارد.
  const renamed = next.username !== a.username
  const rephoned = next.phone !== a.phone
  if (renamed && !(await kv.hsetnx(K.adminByName, next.username, a.id))) fail(409, 'نام کاربری قبلاً ثبت شده است')
  if (rephoned && next.phone && !(await kv.hsetnx(K.adminByPhone, next.phone, a.id))) {
    if (renamed) await kv.hdel(K.adminByName, next.username)
    fail(409, 'این شماره برای مدیر دیگری ثبت شده است')
  }
  // خروج اجباری از همهٔ دستگاه‌ها
  if (b.revoke) revoke = true
  if (revoke) next.tv = (a.tv || 0) + 1
  await kv.hset(K.admins, a.id, next)
  const what = [
    renamed && `نام کاربری ${a.username} ← ${next.username}`,
    next.name !== a.name && 'نام نمایشی',
    rephoned && 'شمارهٔ موبایل',
    next.role !== a.role && `نقش ${ROLES[a.role]?.label} ← ${ROLES[next.role]?.label}`,
    (next.active !== false) !== (a.active !== false) && (next.active === false ? 'غیرفعال‌سازی' : 'فعال‌سازی'),
    b.password && 'تنظیم رمز تازه',
    b.revoke && 'خروج اجباری از همهٔ دستگاه‌ها',
  ].filter(Boolean)
  if (what.length) ctx.audit = { action: b.revoke && what.length === 1 ? 'admin.revoke' : 'admin.update', target: next.username, summary: what.join('، ') }
  if (renamed) await kv.hdel(K.adminByName, a.username)
  if (rephoned && a.phone) await kv.hdel(K.adminByPhone, a.phone)
  return a.id === me.id ? adminSession(next, ctx) : { admin: pub(next) }
}

async function deleteAdmin(ctx) {
  const me = needAdmin(ctx, 'admins')
  const a = (await kv.hget(K.admins, ctx.params.id)) || fail(404, 'مدیر پیدا نشد')
  if (a.id === me.id) fail(400, 'نمی‌توانید حساب خودتان را حذف کنید')
  if (a.role === 'owner' && a.active !== false && (await activeOwners()).length <= 1)
    fail(400, 'حداقل یک مالک فعال باید بماند')
  await kv.hdel(K.admins, a.id)
  await kv.hdel(K.adminByName, a.username)
  if (a.phone) await kv.hdel(K.adminByPhone, a.phone)
  ctx.audit = { action: 'admin.delete', target: a.username, summary: `حذف مدیر «${a.name}» (${ROLES[a.role]?.label})` }
  await removeAccountNotifications('admin', a.id)
  await push.unlinkAccount('admin', a.id)
  return { ok: true }
}

/* ================================================================ کاربران */

const cleanAddress = (x) => ({
  id: str(x?.id, 40) || newId('ad'),
  label: str(x?.label, 40) || 'نشانی',
  text: str(x?.text, 400),
  plate: str(x?.plate, 20),
  floor: str(x?.floor, 20),
  unit: str(x?.unit, 20),
  note: str(x?.note, 200),
  lat: Number(x?.lat) || null,
  lng: Number(x?.lng) || null,
})

async function register(ctx) {
  const b = ctx.body || {}
  const phone = normalizePhone(b.phone)
  if (!phoneValid(phone)) fail(400, 'شماره موبایل معتبر نیست (مثل ۰۹۱۲۱۲۳۴۵۶۷)')
  const firstName = str(b.firstName, 40)
  const lastName = str(b.lastName, 40)
  if (!firstName || !lastName) fail(400, 'نام و نام خانوادگی را وارد کنید')
  const password = strongEnough(b.password, false)

  const id = newId('u')
  if (!(await kv.hsetnx(K.userByPhone, phone, id))) fail(409, 'این شماره قبلاً ثبت‌نام کرده است؛ وارد شوید')
  const user = {
    id,
    phone,
    firstName,
    lastName,
    email: '',
    company: str(b.company, 80),
    city: '',
    addresses: [],
    defaultAddressId: null,
    tv: 0,
    hash: await hashPassword(password),
    createdAt: Date.now(),
    notifSeen: 0,
  }
  await kv.hset(K.users, id, user)
  await notify({ audience: 'admins', type: 'info', title: 'مشتری تازه ثبت‌نام کرد', body: `${firstName} ${lastName} — ${phone}` })
  return userSession(user, ctx)
}

const locked = (rec) => rec.lockUntil && rec.lockUntil > Date.now()

/* ورود یکپارچهٔ فرم «حساب من»: شماره موبایل یا نام کاربری + رمز.
   - نام کاربری (غیر شماره) → فقط مدیر
   - شماره‌ای که مدیر است → اگر رمز مدیر درست بود نشست مدیر هم برمی‌گردد
   - شماره‌ای که هم مدیر است هم مشتری → هر کدام رمزش درست بود وارد می‌شود
   خروجی: { token, user }  و/یا  { adminSession: { token, admin } } */
async function userLogin(ctx) {
  const raw = str(ctx.body?.phone ?? ctx.body?.id, 64)
  const pw = String(ctx.body?.password || '')
  const phone = normalizePhone(raw)

  if (!phoneValid(phone)) {
    const a = raw && (await findAdmin(raw))
    if (!a) {
      await burnTime(pw)
      fail(401, 'شماره یا رمز عبور اشتباه است')
    }
    return { adminSession: await adminEnter(ctx, a, pw, 'فرم ورود اپ') }
  }

  const [uid, aid] = await Promise.all([kv.hget(K.userByPhone, phone), kv.hget(K.adminByPhone, phone)])
  const [u, a] = await Promise.all([uid ? kv.hget(K.users, uid) : null, aid ? kv.hget(K.admins, aid) : null])
  if (!u && !a) {
    await burnTime(pw)
    fail(401, 'شماره یا رمز عبور اشتباه است')
  }

  let admin = null
  if (a && u) {
    // رمز اشتباهِ مشتری نباید حساب مدیر را قفل کند؛ فقط بررسی بی‌صدا
    if (a.active !== false && !locked(a) && (await verifyPassword(pw, a.hash))) {
      const next = { ...a, fails: 0, lockUntil: 0, lastLoginAt: Date.now(), lastIp: ipOf(ctx.req), lastDevice: deviceOf(ctx.req.headers?.['user-agent']), logins: (a.logins || 0) + 1 }
      await kv.hset(K.admins, a.id, next)
      ctx.auditActor = next
      ctx.audit = { action: 'auth.login', summary: 'ورود به پنل از فرم ورود اپ' }
      admin = adminSession(next, ctx)
    }
  } else if (a) {
    return { adminSession: await adminEnter(ctx, a, pw, 'فرم ورود اپ') }
  }

  let user = null
  if (admin) {
    if (!u.blocked && !locked(u) && (await verifyPassword(pw, u.hash))) user = userSession({ ...u, lastLoginAt: Date.now() }, ctx)
  } else {
    const next = await checkPassword(K.users, u, pw)
    if (next.blocked) fail(403, 'حساب شما مسدود شده است؛ با فروشگاه تماس بگیرید')
    user = userSession(next, ctx)
  }
  return { ...(user || {}), ...(admin ? { adminSession: admin } : {}) }
}

// با هر بار باز شدن اپ توکن تازه می‌شود (نشست لغزان)
const me = (ctx) => userSession(needUser(ctx), ctx)

async function updateMe(ctx) {
  const u = needUser(ctx)
  const b = ctx.body || {}
  const next = { ...u }
  for (const k of ['firstName', 'lastName', 'company', 'city']) if (b[k] !== undefined) next[k] = str(b[k], 80)
  if (b.email !== undefined) {
    const email = str(b.email, 120)
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'ایمیل معتبر نیست')
    next.email = email
  }
  if (!next.firstName || !next.lastName) fail(400, 'نام و نام خانوادگی خالی نباشد')
  if (b.addresses !== undefined) next.addresses = arr(b.addresses).slice(0, 10).map(cleanAddress)
  if (b.defaultAddressId !== undefined)
    next.defaultAddressId = next.addresses.some((x) => x.id === b.defaultAddressId) ? b.defaultAddressId : null
  await kv.hset(K.users, u.id, next)
  return { user: pub(next) }
}

async function mePassword(ctx) {
  const u = needUser(ctx)
  if (!(await verifyPassword(ctx.body?.current || '', u.hash))) fail(401, 'رمز فعلی اشتباه است')
  const next = { ...u, hash: await hashPassword(strongEnough(ctx.body?.next, false)), tv: (u.tv || 0) + 1 }
  await kv.hset(K.users, u.id, next)
  return userSession(next, ctx)
}

async function listUsers(ctx) {
  needAdmin(ctx, 'users')
  const [users, orders] = await Promise.all([kv.hvals(K.users), kv.hvals(K.orders)])
  const stats = {}
  for (const o of orders) {
    if (!o.userId) continue
    const s = (stats[o.userId] ||= { orders: 0, spent: 0 })
    s.orders++
    if (o.status !== 'canceled') s.spent += o.total
  }
  return {
    items: users
      .map((u) => ({ ...pub(u), ...(stats[u.id] || { orders: 0, spent: 0 }) }))
      .sort((x, y) => y.createdAt - x.createdAt),
  }
}

async function updateUser(ctx) {
  needAdmin(ctx, 'users')
  const u = (await kv.hget(K.users, ctx.params.id)) || fail(404, 'کاربر پیدا نشد')
  const b = ctx.body || {}
  const next = { ...u }
  for (const k of ['firstName', 'lastName', 'company', 'city']) if (b[k] !== undefined) next[k] = str(b[k], 80)
  if (!next.firstName || !next.lastName) fail(400, 'نام و نام خانوادگی خالی نباشد')
  if (b.email !== undefined) {
    next.email = str(b.email, 120)
    if (next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email)) fail(400, 'ایمیل معتبر نیست')
  }
  if (b.phone !== undefined) {
    next.phone = normalizePhone(b.phone)
    if (!phoneValid(next.phone)) fail(400, 'شماره موبایل معتبر نیست')
  }
  if (b.addresses !== undefined) next.addresses = arr(b.addresses).slice(0, 10).map(cleanAddress)
  if (b.defaultAddressId !== undefined) next.defaultAddressId = b.defaultAddressId
  if (!next.addresses.some((a) => a.id === next.defaultAddressId)) next.defaultAddressId = null
  if (b.blocked !== undefined) next.blocked = Boolean(b.blocked)
  if (b.password) {
    next.hash = await hashPassword(strongEnough(b.password, false))
    next.fails = 0
    next.lockUntil = 0
  }
  if (b.blocked !== undefined || b.password || next.phone !== u.phone) next.tv = (u.tv || 0) + 1
  if (next.phone !== u.phone && !(await kv.hsetnx(K.userByPhone, next.phone, u.id))) fail(409, 'این شماره برای مشتری دیگری ثبت شده است')
  await kv.hset(K.users, u.id, next)
  if (next.phone !== u.phone) await kv.hdel(K.userByPhone, u.phone)
  const changedFields = ['firstName', 'lastName', 'company', 'city', 'email'].filter((k) => (next[k] || '') !== (u[k] || ''))
  const what = [
    changedFields.length && 'مشخصات',
    next.phone !== u.phone && `شماره ${u.phone} ← ${next.phone}`,
    JSON.stringify(next.addresses) !== JSON.stringify(u.addresses) && 'نشانی‌ها',
    b.blocked !== undefined && Boolean(b.blocked) !== Boolean(u.blocked) && (b.blocked ? 'مسدودسازی حساب' : 'رفع مسدودی'),
    b.password && 'تنظیم رمز تازه',
  ].filter(Boolean)
  if (what.length) ctx.audit = { action: 'user.update', target: `${next.firstName} ${next.lastName} (${next.phone})`, summary: what.join('، ') }
  return { user: pub(next) }
}

async function deleteUser(ctx) {
  needAdmin(ctx, 'users')
  const u = (await kv.hget(K.users, ctx.params.id)) || fail(404, 'مشتری پیدا نشد')
  await kv.hdel(K.users, u.id)
  await kv.hdel(K.userByPhone, u.phone)
  ctx.audit = { action: 'user.delete', target: `${u.firstName} ${u.lastName} (${u.phone})`, summary: 'حذف حساب مشتری' }
  await removeAccountNotifications('user', u.id)
  await push.unlinkAccount('user', u.id)
  // سفارش‌ها و مشخصات ثبت‌شده روی فاکتور برای سوابق فروش حفظ می‌شوند.
  return { ok: true }
}

/* ================================================================ سفارش‌ها */

/** موجودی را برای اقلام یک سفارش کم (sign=-1) یا برمی‌گرداند (sign=+1).
    ponytail: خواندن-تغییر-نوشتن روی یک کلید؛ دو سفارش در یک میلی‌ثانیه ممکن است
    یکی از کاهش‌ها را بپوشاند. برای این حجم کافی است؛ در غیر این صورت stock را
    در هش جدا با HINCRBY نگه دارید. */
async function adjustStock(items, sign) {
  const cat = await readCatalog()
  const qty = new Map(items.map((i) => [i.id, i.qty]))
  const low = []
  let changed = false
  const products = cat.products.map((p) => {
    if (!qty.has(p.id) || stockOf(p) === null) return p
    changed = true
    const stock = Math.max(0, stockOf(p) + sign * qty.get(p.id))
    if (sign < 0 && stock <= (Number(cat.settings.lowStock) || 0)) low.push(`${p.name}: ${stock}`)
    return { ...p, stock }
  })
  if (changed) {
    const { orders, ...doc } = cat
    await kv.set(K.catalog, { ...doc, products, rev: cat.rev + 1, updatedAt: Date.now() })
  }
  return low
}

async function createOrder(ctx) {
  const b = ctx.body || {}
  const items = arr(b.items)
  if (!items.length || items.length > 200) fail(400, 'سبد سفارش خالی است')
  if (!b.acceptTerms) fail(400, 'برای ثبت سفارش، پذیرش شرایط لازم است')

  const cat = await readCatalog()
  const byId = new Map(cat.products.map((p) => [p.id, p]))
  const errors = []
  const lines = []
  for (const it of items) {
    const p = byId.get(String(it?.id))
    const qty = Math.floor(Number(it?.qty))
    if (!p || !(qty > 0) || qty > 100000) {
      errors.push('یکی از اقلام سبد دیگر در کاتالوگ نیست')
      continue
    }
    const stock = stockOf(p)
    if (!isAvailable(p)) errors.push(`«${p.name}» ناموجود است`)
    else if (stock !== null && qty > stock) errors.push(`از «${p.name}» فقط ${stock} بسته موجود است`)
    lines.push({ id: p.id, name: p.name, pack: p.pack, priceUnit: p.priceUnit || '', listPrice: p.price, price: finalPrice(p), qty })
  }
  if (errors.length) fail(409, errors[0], { errors })

  const c = b.customer || {}
  const phone = normalizePhone(ctx.user?.phone || c.phone)
  const customer = {
    firstName: str(c.firstName || ctx.user?.firstName, 40),
    lastName: str(c.lastName || ctx.user?.lastName, 40),
    company: str(ctx.user?.company || c.company, 80),
    phone,
  }
  if (!customer.firstName || !customer.lastName) fail(400, 'نام و نام خانوادگی را وارد کنید')
  if (!phoneValid(phone)) fail(400, 'شماره موبایل معتبر نیست')

  const address = cleanAddress(b.address)
  if (!address.text) fail(400, 'نشانی را بنویسید')
  if (!address.lat || !address.lng) fail(400, 'موقعیت روی نقشه انتخاب نشده است')

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0)
  let discount = 0
  let coupon = null
  if (b.coupon) {
    const code = str(b.coupon, 24).toUpperCase()
    const cp = await kv.hget(K.coupons, code)
    const r = couponDiscount(cp, subtotal)
    if (!r.ok) fail(400, r.error)
    discount = r.amount
    coupon = code
    await kv.hset(K.coupons, code, { ...cp, used: (cp.used || 0) + 1 })
  }

  const now = Date.now()
  const order = {
    id: newId('o'),
    code: String(now).slice(-6),
    createdAt: now,
    status: 'new',
    userId: ctx.user?.id || null,
    customer,
    address,
    items: lines,
    subtotal,
    discount,
    coupon,
    total: subtotal - discount,
    currency: cat.settings.currency,
    seller: { storeName: cat.settings.storeName, phone: cat.settings.phone, logo: cat.settings.logo, tagline: cat.settings.tagline },
    note: str(b.note, 500),
    history: [{ status: 'new', at: now, by: 'customer' }],
  }
  await kv.hset(K.orders, order.id, order)

  const low = await adjustStock(lines, -1)
  await notify({
    audience: 'admins',
    type: 'order',
    title: `سفارش تازه ${order.code}`,
    body: `${customer.firstName} ${customer.lastName} — ${lines.length} قلم`,
    link: `order:${order.id}`,
  })
  if (low.length)
    await notify({ audience: 'admins', type: 'alert', title: 'موجودی رو به اتمام', body: low.join('، ') })

  // ذخیرهٔ نشانی تازه در پروفایل برای سفارش بعدی
  if (ctx.user && b.saveAddress) {
    const u = await kv.hget(K.users, ctx.user.id)
    const addresses = [{ ...address, label: str(b.address?.label, 40) || 'نشانی' }, ...arr(u.addresses)].slice(0, 10)
    await kv.hset(K.users, u.id, { ...u, addresses, defaultAddressId: u.defaultAddressId || address.id })
  }
  return { order }
}

async function listOrders(ctx) {
  let list
  if (ctx.admin) {
    needAdmin(ctx, 'orders')
    list = await kv.hvals(K.orders)
  } else {
    const u = needUser(ctx)
    list = (await kv.hvals(K.orders)).filter((o) => o.userId === u.id)
  }
  return { items: list.sort((x, y) => y.createdAt - x.createdAt) }
}

const statusLabel = (id) => ORDER_STATUS.find((s) => s.id === id)?.label || id

async function moveStatus(o, status, by) {
  const next = { ...o, status, history: [...arr(o.history), { status, at: Date.now(), by }] }
  if (status === 'canceled' && o.status !== 'canceled') await adjustStock(o.items, +1)
  if (o.status === 'canceled' && status !== 'canceled') await adjustStock(o.items, -1)
  return next
}

async function updateOrder(ctx) {
  const o = (await kv.hget(K.orders, ctx.params.id)) || fail(404, 'سفارش پیدا نشد')
  const b = ctx.body || {}
  let next

  if (ctx.admin) {
    const a = needAdmin(ctx, 'orders')
    next = { ...o }
    if (b.adminNote !== undefined) next.adminNote = str(b.adminNote, 1000)
    if (b.status && b.status !== o.status) {
      if (!ORDER_STATUS.some((s) => s.id === b.status)) fail(400, 'وضعیت نامعتبر است')
      next = { ...(await moveStatus(o, b.status, a.username)), adminNote: next.adminNote }
      ctx.audit = { action: 'order.status', target: `سفارش ${o.code}`, summary: `${statusLabel(o.status)} ← ${statusLabel(b.status)}` }
      if (o.userId)
        await notify({
          audience: `user:${o.userId}`,
          type: 'order',
          title: `سفارش ${o.code}: ${statusLabel(b.status)}`,
          body: b.status === 'sent' ? 'سفارش شما ارسال شد.' : 'وضعیت سفارش شما تغییر کرد.',
          link: `order:${o.id}`,
        })
    }
  } else {
    const u = needUser(ctx)
    if (o.userId !== u.id) fail(404, 'سفارش پیدا نشد')
    if (b.status !== 'canceled' || o.status !== 'new') fail(400, 'فقط سفارشی که هنوز تأیید نشده قابل لغو است')
    next = await moveStatus(o, 'canceled', 'customer')
    await notify({ audience: 'admins', type: 'alert', title: `سفارش ${o.code} لغو شد`, body: 'مشتری سفارش را لغو کرد.', link: `order:${o.id}` })
  }
  await kv.hset(K.orders, o.id, next)
  return { order: next }
}

async function deleteOrder(ctx) {
  needAdmin(ctx, 'orders')
  const o = (await kv.hget(K.orders, ctx.params.id)) || fail(404, 'سفارش پیدا نشد')
  // سفارشی که هنوز ارسال نشده، موجودی‌اش را پس می‌دهد
  if (o.status === 'new' || o.status === 'confirmed') await adjustStock(o.items, +1)
  await kv.hdel(K.orders, o.id)
  ctx.audit = { action: 'order.delete', target: `سفارش ${o.code}`, summary: `حذف سفارش ${o.customer.firstName} ${o.customer.lastName} — ${o.total}` }
  return { ok: true }
}

/* ================================================================ کوپن‌ها */

async function listCoupons(ctx) {
  needAdmin(ctx, 'coupons')
  return { items: (await kv.hvals(K.coupons)).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)) }
}

async function putCoupon(ctx) {
  needAdmin(ctx, 'coupons')
  const code = str(ctx.params.code, 24).toUpperCase()
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) fail(400, 'کد: ۳ تا ۲۴ حرف انگلیسی یا عدد')
  const b = ctx.body || {}
  const prev = await kv.hget(K.coupons, code)
  const coupon = {
    code,
    title: str(b.title, 80),
    type: b.type === 'fixed' ? 'fixed' : 'percent',
    value: Math.max(0, int(b.value)),
    minTotal: Math.max(0, int(b.minTotal)),
    maxDiscount: Math.max(0, int(b.maxDiscount)),
    maxUses: Math.max(0, int(b.maxUses)),
    from: Number(b.from) || null,
    until: Number(b.until) || null,
    active: b.active !== false,
    used: prev?.used || 0,
    createdAt: prev?.createdAt || Date.now(),
  }
  if (!coupon.value) fail(400, 'مقدار تخفیف را وارد کنید')
  if (coupon.type === 'percent' && coupon.value > 100) fail(400, 'درصد تخفیف حداکثر ۱۰۰ است')
  await kv.hset(K.coupons, code, coupon)
  ctx.audit = { action: 'coupon.save', target: code, summary: `${prev ? 'ویرایش' : 'ساخت'} کد تخفیف — ${coupon.type === 'percent' ? coupon.value + '٪' : coupon.value}${coupon.active ? '' : ' (غیرفعال)'}` }
  return { coupon }
}

async function deleteCoupon(ctx) {
  needAdmin(ctx, 'coupons')
  await kv.hdel(K.coupons, str(ctx.params.code, 24).toUpperCase())
  ctx.audit = { action: 'coupon.delete', target: str(ctx.params.code, 24).toUpperCase(), summary: 'حذف کد تخفیف' }
  return { ok: true }
}

/* پیش‌نمایش کد تخفیف برای سبد. مبلغ نهایی موقع ثبت سفارش دوباره روی سرور حساب می‌شود. */
async function checkCoupon(ctx) {
  const code = str(ctx.body?.code, 24).toUpperCase()
  const r = couponDiscount(code && (await kv.hget(K.coupons, code)), Math.max(0, int(ctx.body?.subtotal)))
  if (!r.ok) fail(400, r.error)
  return { code, amount: r.amount }
}

/* ================================================================ اعلان‌ها */
// audience: all | users | admins | user:<id> | admin:<id>
const TYPES = ['news', 'promo', 'alert', 'info', 'order']

/* هر اعلان هم در مرکز اعلان ذخیره می‌شود و هم (مگر push:false) به‌صورت Web Push
   به دستگاه‌های گیرنده می‌رود — حتی اگر اپ یا مرورگر بسته باشد.
   خطای Push هرگز جلوی ثبت سفارش یا اعلان را نمی‌گیرد. */
async function notify(n, { push: doPush = true, devices } = {}) {
  const item = {
    id: newId('n'),
    createdAt: Date.now(),
    type: TYPES.includes(n.type) ? n.type : 'info',
    audience: n.audience || 'all',
    title: str(n.title, 120),
    body: str(n.body, 1000),
    link: str(n.link, 300),
    image: str(n.image, 400),
    media: str(n.media, 400),
    actions: arr(n.actions).slice(0, 2),
    until: Number(n.until) || null,
  }
  await kv.hset(K.notifs, item.id, item)
  await pruneNotifications()
  if (doPush) {
    try {
      item.pushed = await push.pushTo(item, { devices })
      if (item.pushed.targets) await kv.hset(K.notifs, item.id, item)
    } catch (e) {
      console.warn('push', e?.message)
    }
  }
  return item
}

const audiencesOf = (ctx) => {
  const a = ['all']
  if (ctx.user) a.push('users', `user:${ctx.user.id}`)
  if (ctx.admin) a.push('admins', `admin:${ctx.admin.id}`)
  return a
}

const NOTIF_LIFETIME = 30 * 24 * 60 * 60 * 1000
const expiresAt = (n) => Math.min(n.createdAt + NOTIF_LIFETIME, n.until || Infinity)
const dismissalKey = (kind, id) => `${K.notifs}:dismissed:${kind}:${id}`
const personalKey = (ctx) => {
  if (ctx.user) return dismissalKey('user', ctx.user.id)
  if (ctx.admin) return dismissalKey('admin', ctx.admin.id)
  fail(401, 'برای مدیریت اعلان‌ها وارد شوید')
}

async function pruneNotifications() {
  const all = (await kv.hvals(K.notifs)).sort((a, b) => b.createdAt - a.createdAt)
  const active = all.filter((n) => expiresAt(n) > Date.now()).slice(0, 400)
  const keep = new Set(active.map((n) => n.id))
  for (const n of all) if (!keep.has(n.id)) await kv.hdel(K.notifs, n.id)
  return active
}

async function removeAccountNotifications(kind, id) {
  for (const n of await kv.hvals(K.notifs)) if (n.audience === `${kind}:${id}`) await kv.hdel(K.notifs, n.id)
  const key = dismissalKey(kind, id)
  for (const n of await kv.hvals(key)) await kv.hdel(key, n.id)
}

async function dismissedIds(ctx) {
  if (!ctx.user && !ctx.admin) return new Set()
  const key = personalKey(ctx)
  const ids = new Set()
  for (const n of await kv.hvals(key)) {
    if (n.until <= Date.now()) await kv.hdel(key, n.id)
    else ids.add(n.id)
  }
  return ids
}

async function listNotifs(ctx) {
  if (ctx.query.manage) needAdmin(ctx, 'notify')
  const all = await pruneNotifications()
  if (ctx.query.manage) {
    return { items: all }
  }
  const aud = audiencesOf(ctx)
  const now = Date.now()
  const dismissed = await dismissedIds(ctx)
  const items = all
    .filter((n) => aud.includes(n.audience) && expiresAt(n) > now && !dismissed.has(n.id))
    .sort((x, y) => y.createdAt - x.createdAt)
    .slice(0, 60)
  return { items, seen: (ctx.user || ctx.admin)?.notifSeen || 0 }
}

async function validateNotif(b) {
  if (!str(b.title)) fail(400, 'عنوان اعلان را بنویسید')
  if (!TYPES.includes(b.type || 'info')) fail(400, 'نوع اعلان معتبر نیست')
  const audience = b.audience || 'all'
  if (!['all', 'users', 'admins'].includes(audience)) {
    const m = /^(user|admin):([\w]+)$/.exec(audience)
    if (!m || !(await kv.hget(m[1] === 'user' ? K.users : K.admins, m[2]))) fail(400, 'گیرنده اعلان پیدا نشد')
  }
  if (b.until != null && (!Number.isFinite(Number(b.until)) || Number(b.until) <= Date.now())) fail(400, 'زمان انقضا باید در آینده باشد')
  const link = notifLink(b.link, 'لینک اعلان معتبر نیست')
  // تصویر: آپلودشده روی همین سایت یا آدرس https (برای اعلان گوشی هم «تصویر بزرگ» می‌شود)
  const image = str(b.image, 400)
  if (image && !/^(\/api\/img\/[\w-]+|https:\/\/\S+)$/.test(image)) fail(400, 'آدرس تصویر اعلان معتبر نیست')
  // چندرسانه‌ای: فایل ویدیو/صدا با https، یا لینک یوتیوب/آپارات (فقط این دو برای قاب جاسازی)
  const media = str(b.media, 400)
  if (media && mediaKind(media) === null) fail(400, 'رسانه باید لینک ویدیو/صدای mp4، webm، mp3 یا لینک یوتیوب/آپارات باشد')
  // حداکثر دو دکمه — اعلان‌های Push اندروید و کروم هم دقیقاً دو دکمه نشان می‌دهند
  const actions = arr(b.actions)
    .slice(0, 2)
    .map((a) => ({ label: str(a?.label, 24), link: notifLink(a?.link, 'لینک دکمهٔ اعلان معتبر نیست') }))
    .filter((a) => a.label && a.link)
  return { title: str(b.title, 120), body: str(b.body, 1000), type: b.type || 'info', audience, link, image, media, actions, until: Number(b.until) || null }
}

function notifLink(v, msg) {
  const link = str(v, 300)
  if (link && !/^(https?:\/\/\S+|\/(?!\/)\S*|order:[\w-]+|cat:[\w-]+|product:[\w-]+)$/.test(link)) fail(400, msg)
  return link
}

/** 'video' | 'audio' | 'youtube' | 'aparat' | null — همان منطق در Notifications.jsx */
function mediaKind(url) {
  if (!/^https:\/\/\S+$/.test(url)) return null
  if (/^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{6,}/.test(url)) return 'youtube'
  if (/^https:\/\/(www\.)?aparat\.com\/(v\/|video\/video\/embed\/videohash\/)[\w-]+/.test(url)) return 'aparat'
  if (/\.(mp4|webm|mov|m4v)(\?\S*)?$/i.test(url)) return 'video'
  if (/\.(mp3|m4a|ogg|oga|wav|aac)(\?\S*)?$/i.test(url)) return 'audio'
  return null
}

async function createNotif(ctx) {
  needAdmin(ctx, 'notify')
  const b = ctx.body || {}
  const item = await notify(await validateNotif(b), { push: b.push !== false, devices: b.devices })
  ctx.audit = {
    action: 'notify.send',
    target: item.title,
    summary: `اعلان به «${{ all: 'همه', users: 'همهٔ مشتریان', admins: 'مدیران' }[item.audience] || (item.audience.startsWith('user:') ? 'یک مشتری' : 'یک مدیر')}»${item.pushed?.targets ? ` — Push به ${item.pushed.sent} از ${item.pushed.targets} دستگاه` : ''}`,
  }
  return { item }
}

async function updateNotif(ctx) {
  needAdmin(ctx, 'notify')
  const old = (await kv.hget(K.notifs, ctx.params.id)) || fail(404, 'اعلان پیدا نشد')
  if (expiresAt(old) <= Date.now()) fail(400, 'اعلان منقضی شده است؛ اعلان تازه بسازید')
  if (ctx.body?.audience !== undefined && ctx.body.audience !== old.audience) fail(400, 'گیرنده اعلان ارسال‌شده قابل تغییر نیست')
  const item = { ...old, ...(await validateNotif({ ...old, ...ctx.body })), updatedAt: Date.now() }
  await kv.hset(K.notifs, item.id, item)
  ctx.audit = { action: 'notify.edit', target: item.title, summary: old.title !== item.title ? `عنوان «${old.title}» ← «${item.title}»` : 'ویرایش متن/رسانه/دکمه‌ها' }
  return { item }
}

async function dismissNotif(ctx) {
  const key = personalKey(ctx)
  const n = await kv.hget(K.notifs, ctx.params.id)
  if (!n || !audiencesOf(ctx).includes(n.audience)) fail(404, 'اعلان پیدا نشد')
  // تمدید انقضا توسط مدیر نباید اعلان حذف‌شده را به فهرست شخص برگرداند.
  await kv.hset(key, n.id, { id: n.id, until: n.createdAt + NOTIF_LIFETIME })
  return { ok: true }
}

async function restoreNotif(ctx) {
  await kv.hdel(personalKey(ctx), ctx.params.id)
  return { ok: true }
}

async function deleteNotif(ctx) {
  needAdmin(ctx, 'notify')
  const old = await kv.hget(K.notifs, ctx.params.id)
  await kv.hdel(K.notifs, ctx.params.id)
  if (old) ctx.audit = { action: 'notify.delete', target: old.title, summary: 'حذف اعلان از مرکز اعلان همه' }
  return { ok: true }
}

async function seenNotifs(ctx) {
  const now = Date.now()
  if (ctx.user) await kv.hset(K.users, ctx.user.id, { ...ctx.user, notifSeen: now })
  else if (ctx.admin) await kv.hset(K.admins, ctx.admin.id, { ...ctx.admin, notifSeen: now })
  else fail(401, 'وارد نشده‌اید')
  return { seen: now }
}

/* ================================================================ Web Push */

const pushKey = async (ctx) => ({ key: (await push.vapid(push.originOf(ctx.req))).publicKey })

async function pushSubscribe(ctx) {
  // کلید را پیش از اولین اشتراک با آدرس واقعی سایت می‌سازد (برای subject اپل)
  await push.vapid(push.originOf(ctx.req))
  const r = await push.subscribe(ctx)
  if (r.error) fail(400, r.error)
  return r
}

async function pushUnsubscribe(ctx) {
  await push.unsubscribe(ctx.body?.endpoint)
  return { ok: true }
}

/* دستگاه‌های متصل (اشتراک‌های Push) — نام صاحب هر دستگاه از هش مشتریان/مدیران */
async function listDevices(ctx) {
  needAdmin(ctx, 'notify')
  const [devices, users, admins] = await Promise.all([push.listDevices(), kv.hvals(K.users), kv.hvals(K.admins)])
  const u = new Map(users.map((x) => [x.id, x]))
  const a = new Map(admins.map((x) => [x.id, x]))
  return {
    items: devices
      .map((d) => ({
        ...d,
        browser: deviceOf(d.ua),
        user: d.userId && u.get(d.userId) ? { id: d.userId, name: `${u.get(d.userId).firstName} ${u.get(d.userId).lastName}`, phone: u.get(d.userId).phone } : null,
        admin: d.adminId && a.get(d.adminId) ? { id: d.adminId, name: a.get(d.adminId).name, username: a.get(d.adminId).username } : null,
      }))
      .sort((x, y) => (y.seenAt || 0) - (x.seenAt || 0)),
  }
}

const deviceName = (d) => `${d.label || deviceOf(d.ua)} (${d.device})`

async function patchDevice(ctx) {
  needAdmin(ctx, 'notify')
  const d = (await push.updateDevice(ctx.params.id, ctx.body || {})) || fail(404, 'دستگاه پیدا نشد')
  if (ctx.body?.blocked !== undefined)
    ctx.audit = { action: d.blocked ? 'device.block' : 'device.unblock', target: deviceName(d), summary: d.blocked ? 'قطع ارسال اعلان به این دستگاه' : 'فعال‌سازی دوبارهٔ اعلان این دستگاه' }
  else if (ctx.body?.label !== undefined) ctx.audit = { action: 'device.rename', target: deviceName(d), summary: 'نام‌گذاری دستگاه' }
  return { ok: true }
}

async function deleteDevice(ctx) {
  needAdmin(ctx, 'notify')
  const d = (await push.removeDevice(ctx.params.id)) || fail(404, 'دستگاه پیدا نشد')
  ctx.audit = { action: 'device.delete', target: deviceName(d), summary: 'حذف اشتراک اعلان (با باز کردن دوبارهٔ اپ و اجازهٔ اعلان، دوباره ثبت می‌شود)' }
  return { ok: true }
}

async function testDevice(ctx) {
  const me = needAdmin(ctx, 'notify')
  const r = await push.testDevice(ctx.params.id, {
    id: newId('t'),
    type: 'info',
    title: str(ctx.body?.title, 120) || 'اعلان آزمایشی',
    body: str(ctx.body?.body, 400) || `این دستگاه اعلان‌ها را درست دریافت می‌کند. (ارسال از ${me.name})`,
    link: '/',
  })
  if (!r) fail(404, 'دستگاه پیدا نشد')
  if (r.blocked) fail(400, 'این دستگاه غیرفعال است؛ اول فعالش کنید')
  ctx.audit = { action: 'device.test', target: ctx.params.id.slice(0, 8), summary: r.sent ? 'اعلان آزمایشی رسید' : 'اعلان آزمایشی نرسید' }
  if (!r.sent) fail(502, 'ارسال به این دستگاه ناموفق بود؛ احتمالاً اجازهٔ اعلان در مرورگر آن برداشته شده است')
  return { ok: true }
}

/* گزارش فعالیت — فقط مالک (نقش admins) */
async function getAudit(ctx) {
  needAdmin(ctx, 'admins')
  return readAudit(ctx.query)
}

async function pushStats(ctx) {
  needAdmin(ctx, 'notify')
  return push.stats()
}

/* ================================================================ مسیریاب */

const ROUTES = [
  ['GET', 'catalog', getCatalog],
  ['PUT', 'catalog', putCatalog],
  ['POST', 'system/purge', purgeClients],
  ['POST', 'images', postImage],
  ['GET', 'img/:id', getImage],

  ['POST', 'auth/restore', restore],
  ['POST', 'auth/logout', logout],
  ['GET', 'push/key', pushKey],
  ['POST', 'push/subscribe', pushSubscribe],
  ['POST', 'push/unsubscribe', pushUnsubscribe],
  ['GET', 'push/stats', pushStats],
  ['GET', 'push/devices', listDevices],
  ['PATCH', 'push/devices/:id', patchDevice],
  ['DELETE', 'push/devices/:id', deleteDevice],
  ['POST', 'push/devices/:id/test', testDevice],
  ['GET', 'audit', getAudit],

  ['GET', 'auth/admin/status', adminStatus],
  ['POST', 'auth/admin/setup', adminSetup],
  ['POST', 'auth/admin/login', adminLogin],
  ['GET', 'auth/admin/me', adminMe],
  ['POST', 'auth/admin/password', adminPassword],
  ['GET', 'admins', listAdmins],
  ['POST', 'admins', createAdmin],
  ['PATCH', 'admins/:id', updateAdmin],
  ['DELETE', 'admins/:id', deleteAdmin],

  ['POST', 'auth/register', register],
  ['POST', 'auth/login', userLogin],
  ['GET', 'me', me],
  ['PATCH', 'me', updateMe],
  ['POST', 'me/password', mePassword],
  ['GET', 'users', listUsers],
  ['PATCH', 'users/:id', updateUser],
  ['DELETE', 'users/:id', deleteUser],

  ['GET', 'orders', listOrders],
  ['POST', 'orders', createOrder],
  ['PATCH', 'orders/:id', updateOrder],
  ['DELETE', 'orders/:id', deleteOrder],

  ['GET', 'coupons', listCoupons],
  ['POST', 'coupons/check', checkCoupon],
  ['PUT', 'coupons/:code', putCoupon],
  ['DELETE', 'coupons/:code', deleteCoupon],

  ['GET', 'notifications', listNotifs],
  ['POST', 'notifications', createNotif],
  ['POST', 'notifications/seen', seenNotifs],
  ['PATCH', 'notifications/:id', updateNotif],
  ['POST', 'notifications/:id/dismiss', dismissNotif],
  ['POST', 'notifications/:id/restore', restoreNotif],
  ['DELETE', 'notifications/:id', deleteNotif],
]

function match(method, path) {
  const segs = path.split('/').filter(Boolean)
  for (const [m, pattern, fn] of ROUTES) {
    if (m !== method) continue
    const ps = pattern.split('/')
    if (ps.length !== segs.length) continue
    const params = {}
    if (ps.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = decodeURIComponent(segs[i])), true) : p === segs[i])))
      return { fn, params }
  }
  return null
}

async function readBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return null
  // ورسل بدنهٔ JSON را خودش پارس می‌کند؛ سرور dev نه
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || 'null') : req.body
  let size = 0
  const chunks = []
  for await (const c of req) {
    size += c.length
    if (size > 5_000_000) fail(413, 'درخواست خیلی بزرگ است')
    chunks.push(c)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : null
}

const send = (res, status, data, cookies) => {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  if (cookies?.length) res.setHeader('Set-Cookie', cookies)
  res.end(JSON.stringify(data))
}

export async function handle(req, res) {
  const url = new URL(req.url, 'http://local')
  // روی ورسل vercel.json مسیر را در __p می‌گذارد؛ در dev از خود آدرس خوانده می‌شود
  const path = (url.searchParams.get('__p') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+|\/+$/g, '')
  const route = match(req.method, path)
  if (!route) return send(res, 404, { error: 'مسیر API پیدا نشد' })

  try {
    let body
    try {
      body = await readBody(req)
    } catch (e) {
      if (e instanceof HttpError) throw e
      fail(400, 'بدنهٔ درخواست JSON معتبر نیست')
    }
    const ctx = { req, body, params: route.params, query: Object.fromEntries(url.searchParams), cookies: [], ...(await who(req)) }
    const out = await route.fn(ctx, res)
    // هر کار موفقی که مدیر انجام داده و هندلرش ctx.audit گذاشته، در گزارش می‌نشیند
    const actor = ctx.auditActor || ctx.admin
    if (ctx.audit && actor) await audit(req, actor, ctx.audit)
    if (out !== RAW) send(res, 200, out, ctx.cookies)
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, ...e.extra })
    if (e instanceof NoDatabase) return send(res, 501, { error: e.message })
    console.error(e)
    send(res, 500, { error: 'خطای سرور' })
  }
}
