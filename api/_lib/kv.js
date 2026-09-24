/* لایهٔ ذخیره‌سازی.
   روی ورسل: Upstash Redis (همان که از مارکت‌پلیس ورسل وصل می‌شود) با REST و fetch — بدون وابستگی.
   در توسعهٔ محلی (npm run dev): فایل .data/db.json تا بدون هیچ سرویسی همه‌چیز کار کند.

   مدل داده:
     petnode:catalog          رشته — سند عمومی کاتالوگ (محصول، دسته، بنر، پاپ‌آپ، صفحه‌ها، تنظیمات)
     petnode:admins           هش id → ادمین         petnode:adminByName  هش username → id
     petnode:users            هش id → کاربر         petnode:userByPhone  هش phone → id
     petnode:orders           هش id → سفارش
     petnode:coupons          هش code → کوپن
     petnode:notifs           هش id → اعلان
   هر رکورد یک فیلد هش است، پس نوشتن هم‌زمان دو سفارش/کاربر روی هم نمی‌افتد
   و یکتایی شماره/نام کاربری با HSETNX اتمیک تضمین می‌شود. */

import { promises as fs } from 'node:fs'
import path from 'node:path'

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || ''
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || ''

export const hasRedis = Boolean(URL_ && TOKEN)
export const onVercel = Boolean(process.env.VERCEL)

export class NoDatabase extends Error {}

async function redis(cmd) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`redis ${cmd[0]} ${res.status}`)
  return (await res.json()).result
}

/* ---------- حالت فایل (فقط dev) ---------- */
const FILE = path.join(process.cwd(), '.data', 'db.json')
let mem = null
let loading = null
let saving = Promise.resolve()

/* یک بار خوانده می‌شود: چند درخواست هم‌زمان در شروع هر کدام فایل را جدا می‌خواندند
   و mem را با نسخهٔ خودشان عوض می‌کردند، پس نوشتن‌های بقیه گم می‌شد. */
function load() {
  if (mem) return mem
  loading ||= fs
    .readFile(FILE, 'utf8')
    .then((t) => JSON.parse(t))
    .catch(() => ({}))
    .then((d) => (mem ||= d))
  return loading
}
// نوشتن‌ها پشت‌سرهم تا دو writeFile هم‌زمان فایل را نیمه‌کاره نکنند
function save() {
  saving = saving
    .catch(() => {})
    .then(async () => {
      await fs.mkdir(path.dirname(FILE), { recursive: true })
      await fs.writeFile(FILE, JSON.stringify(mem, null, 1))
    })
  return saving
}

function guard() {
  // روی ورسل فایل‌سیستم فقط‌خواندنی است؛ بدون Redis نمی‌شود چیزی نگه داشت
  if (!hasRedis && onVercel) throw new NoDatabase('دیتابیس وصل نیست — KV_REST_API_URL/TOKEN را ست کنید')
}

const parse = (v) => (v == null ? null : typeof v === 'string' ? JSON.parse(v) : v)

export const kv = {
  async get(key) {
    guard()
    if (hasRedis) return parse(await redis(['GET', key]))
    return (await load())[key] ?? null
  },
  async set(key, value) {
    guard()
    if (hasRedis) return redis(['SET', key, JSON.stringify(value)])
    ;(await load())[key] = value
    await save()
  },
  async hget(key, field) {
    guard()
    if (hasRedis) return parse(await redis(['HGET', key, field]))
    return (await load())[key]?.[field] ?? null
  },
  async hset(key, field, value) {
    guard()
    if (hasRedis) return redis(['HSET', key, field, JSON.stringify(value)])
    const db = await load()
    ;(db[key] ||= {})[field] = value
    await save()
  },
  /** فقط اگر فیلد وجود نداشت می‌نویسد؛ true یعنی نوشته شد */
  async hsetnx(key, field, value) {
    guard()
    if (hasRedis) return (await redis(['HSETNX', key, field, JSON.stringify(value)])) === 1
    const db = await load()
    db[key] ||= {}
    if (field in db[key]) return false
    db[key][field] = value
    await save()
    return true
  },
  async hdel(key, field) {
    guard()
    if (hasRedis) return redis(['HDEL', key, field])
    const db = await load()
    if (db[key]) delete db[key][field]
    await save()
  },
  /** همهٔ مقدارها به‌صورت آرایه */
  async hvals(key) {
    guard()
    if (hasRedis) return ((await redis(['HVALS', key])) || []).map(parse)
    return Object.values((await load())[key] || {})
  },
  async hlen(key) {
    guard()
    if (hasRedis) return Number(await redis(['HLEN', key])) || 0
    return Object.keys((await load())[key] || {}).length
  },
  /** افزودن به ابتدای فهرست و بریدن به max عضو (برای گزارش فعالیت) */
  async lpushCapped(key, value, max) {
    guard()
    if (hasRedis) {
      await redis(['LPUSH', key, JSON.stringify(value)])
      return redis(['LTRIM', key, 0, max - 1])
    }
    const db = await load()
    db[key] = [value, ...(Array.isArray(db[key]) ? db[key] : [])].slice(0, max)
    await save()
  },
  async lrange(key, start, stop) {
    guard()
    if (hasRedis) return ((await redis(['LRANGE', key, start, stop])) || []).map(parse)
    const list = (await load())[key]
    return Array.isArray(list) ? list.slice(start, stop < 0 ? undefined : stop + 1) : []
  },
}
