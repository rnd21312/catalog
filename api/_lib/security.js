/* رمزنگاری و نشست — فقط ماژول crypto خود Node.
   - رمز عبور: scrypt با نمک تصادفی ۱۶ بایتی؛ مقایسه با timingSafeEqual
   - نشست: توکن بدون‌حالت امضاشده با HMAC-SHA256 (شبیه JWT، بدون کتابخانه)
     داخلش نسخهٔ توکن (tv) هست؛ با تغییر رمز/نقش/مسدودسازی، tv حساب بالا می‌رود
     و همهٔ توکن‌های قبلی همان لحظه باطل می‌شوند. */

import crypto from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(crypto.scrypt)
const N = 16384

const base = process.env.AUTH_SECRET || process.env.ADMIN_KEY || (process.env.VERCEL ? '' : 'petnode-dev-only-secret')
const SECRET = base ? crypto.createHash('sha256').update('petnode-auth:' + base).digest() : null

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16)
  const key = await scrypt(String(pw), salt, 64, { N, r: 8, p: 1 })
  return `scrypt$${N}$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(pw, stored) {
  const [alg, n, saltB64, hashB64] = String(stored || '').split('$')
  if (alg !== 'scrypt' || !saltB64 || !hashB64) return false
  const expected = Buffer.from(hashB64, 'base64')
  const key = await scrypt(String(pw), Buffer.from(saltB64, 'base64'), expected.length, { N: Number(n), r: 8, p: 1 })
  return crypto.timingSafeEqual(key, expected)
}

// هش ساختگی تا ورود با نام کاربری ناموجود هم همان‌قدر طول بکشد (نشت وجود حساب از روی زمان)
let dummy = null
export async function burnTime(pw) {
  dummy ||= await hashPassword('dummy-password')
  await verifyPassword(pw, dummy)
}

const b64u = (buf) => Buffer.from(buf).toString('base64url')

export function signToken(payload, ttlSec) {
  if (!SECRET) throw new Error('AUTH_SECRET یا ADMIN_KEY روی سرور ست نشده است')
  const body = b64u(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }))
  const sig = b64u(crypto.createHmac('sha256', SECRET).update(body).digest())
  return `${body}.${sig}`
}

export function verifyToken(token) {
  if (!SECRET || typeof token !== 'string') return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest()
  const got = Buffer.from(sig, 'base64url')
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return null
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString())
    return data.exp > Date.now() / 1000 ? data : null
  } catch {
    return null
  }
}

export const newId = (prefix) => prefix + Date.now().toString(36) + crypto.randomBytes(4).toString('hex')

export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

/* قفل حساب بعد از تلاش‌های ناموفق — روی خود رکورد حساب ذخیره می‌شود
   تا بین نمونه‌های سرورلس مشترک باشد. */
export const MAX_FAILS = 5
export const LOCK_MS = 15 * 60 * 1000
