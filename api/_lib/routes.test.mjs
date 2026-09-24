// بررسی سریع API روی دیتابیس فایلی موقت:  node api/_lib/routes.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

process.chdir(mkdtempSync(path.join(tmpdir(), 'petnode-')))
delete process.env.KV_REST_API_URL
delete process.env.VERCEL
const { handle } = await import('./routes.js')

async function call(method, url, body, token) {
  const payload = body ? Buffer.from(JSON.stringify(body)) : null
  const req = {
    method,
    url: '/api/' + url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    async *[Symbol.asyncIterator]() {
      if (payload) yield payload
    },
  }
  let out = ''
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(b) { out = b } }
  await handle(req, res)
  const isJson = String(res.headers['Content-Type']).includes('json')
  return { status: res.statusCode, data: isJson ? JSON.parse(out) : out }
}

/* --- راه‌اندازی مالک و ورود --- */
assert.equal((await call('GET', 'auth/admin/status')).data.needsSetup, true)
assert.equal((await call('POST', 'auth/admin/setup', { username: 'boss', password: 'short' })).status, 400)
const setup = await call('POST', 'auth/admin/setup', { username: 'Boss', password: 'secret123', name: 'مالک' })
assert.equal(setup.status, 200)
assert.equal(setup.data.admin.role, 'owner')
assert.equal(setup.data.admin.hash, undefined, 'هش رمز نباید بیرون برود')
assert.equal((await call('POST', 'auth/admin/setup', { username: 'x2', password: 'secret123' })).status, 403)

assert.equal((await call('POST', 'auth/admin/login', { username: 'boss', password: 'wrong999' })).status, 401)
const owner = (await call('POST', 'auth/admin/login', { username: 'boss', password: 'secret123' })).data.token
assert.ok(owner)

/* --- نقش‌ها --- */
const ed = await call('POST', 'admins', { username: 'edi', password: 'editor123', role: 'editor' }, owner)
assert.equal(ed.status, 200)
const edTok = (await call('POST', 'auth/admin/login', { username: 'edi', password: 'editor123' })).data.token
assert.equal((await call('GET', 'admins', null, edTok)).status, 403, 'ویرایشگر به مدیران دسترسی ندارد')
assert.equal((await call('GET', 'orders', null, edTok)).status, 403, 'ویرایشگر به سفارش‌ها دسترسی ندارد')
// غیرفعال‌کردن، توکن قبلی را همان لحظه باطل می‌کند
await call('PATCH', `admins/${ed.data.admin.id}`, { active: false }, owner)
assert.equal((await call('GET', 'auth/admin/me', null, edTok)).status, 401)
// آخرین مالک را نمی‌شود حذف یا تنزل داد
assert.equal((await call('PATCH', `admins/${setup.data.admin.id}`, { role: 'editor' }, owner)).status, 400)

/* --- کاتالوگ عمومی بدون اطلاعات خصوصی --- */
const cat = (await call('GET', 'catalog')).data
assert.ok(cat.products.length > 0 && cat.categories.length > 0)
assert.equal(cat.orders, undefined)
assert.equal(cat.settings.adminPassword, undefined)
assert.equal((await call('GET', `catalog?rev=${cat.rev}`)).data.same, true)

// موجودی و تخفیف یک محصول را مدیر تنظیم می‌کند
const pid = cat.products[0].id
const products = cat.products.map((p) => (p.id === pid ? { ...p, stock: 3, discount: { type: 'percent', value: 10 } } : p))
assert.equal((await call('PUT', 'catalog', { ...cat, products, rev: cat.rev + 1 })).status, 401)
assert.equal((await call('PUT', 'catalog', { ...cat, products, rev: cat.rev + 1 }, owner)).status, 200)
assert.equal((await call('PUT', 'catalog', { ...cat, products, rev: cat.rev + 1 }, owner)).status, 409, 'نسخهٔ قدیمی رد می‌شود')

/* --- کوپن --- */
assert.equal((await call('PUT', 'coupons/off5', { type: 'fixed', value: 5000, minTotal: 1000 }, owner)).status, 200)
assert.equal((await call('POST', 'coupons/check', { code: 'OFF5', subtotal: 10 })).status, 400)
assert.equal((await call('POST', 'coupons/check', { code: 'off5', subtotal: 100000 })).data.amount, 5000)

/* --- کاربر --- */
const reg = await call('POST', 'auth/register', { phone: '۰۹۱۲۱۲۳۴۵۶۷', password: '123456', firstName: 'علی', lastName: 'رضایی' })
assert.equal(reg.status, 200)
assert.equal((await call('POST', 'auth/register', { phone: '09121234567', password: '123456', firstName: 'x', lastName: 'y' })).status, 409)
const user = (await call('POST', 'auth/login', { phone: '+989121234567', password: '123456' })).data.token
assert.ok(user)

const address = { text: 'تهران، خیابان آزادی', lat: 35.7, lng: 51.4 }
const tooMany = await call('POST', 'orders', { items: [{ id: pid, qty: 5 }], address, acceptTerms: true }, user)
assert.equal(tooMany.status, 409, 'بیشتر از موجودی نمی‌شود سفارش داد')

const placed = await call('POST', 'orders', { items: [{ id: pid, qty: 2, price: 1 }], address, coupon: 'OFF5', acceptTerms: true, saveAddress: true }, user)
assert.equal(placed.status, 200)
const o = placed.data.order
const unit = Math.round(cat.products[0].price * 0.9)
assert.equal(o.items[0].price, unit, 'قیمت از سرور می‌آید، نه از مرورگر')
assert.equal(o.total, unit * 2 - 5000)
assert.equal(o.customer.firstName, 'علی')
assert.equal((await call('GET', 'catalog')).data.products.find((p) => p.id === pid).stock, 1)
assert.equal((await call('GET', 'me', null, user)).data.user.addresses.length, 1)

// کاربر فقط سفارش‌های خودش را می‌بیند
assert.equal((await call('GET', 'orders', null, user)).data.items.length, 1)
const guest = await call('POST', 'orders', { items: [{ id: cat.products[1].id, qty: 1 }], customer: { firstName: 'م', lastName: 'ن', phone: '09350000000' }, address, acceptTerms: true })
assert.equal(guest.status, 200)
assert.equal((await call('GET', 'orders', null, user)).data.items.length, 1)
assert.equal((await call('GET', 'orders', null, owner)).data.items.length, 2)
assert.equal((await call('GET', 'orders')).status, 401)

// لغو توسط مشتری موجودی را برمی‌گرداند و به مدیر اعلان می‌دهد
assert.equal((await call('PATCH', `orders/${o.id}`, { status: 'canceled' }, user)).status, 200)
assert.equal((await call('GET', 'catalog')).data.products.find((p) => p.id === pid).stock, 3)
assert.equal((await call('PATCH', `orders/${o.id}`, { status: 'new' }, user)).status, 400)

/* --- اعلان‌ها --- */
await call('POST', 'notifications', { title: 'حراج', audience: 'users', type: 'promo' }, owner)
assert.equal((await call('GET', 'notifications')).data.items.length, 0, 'مهمان اعلان کاربران را نمی‌بیند')
assert.ok((await call('GET', 'notifications', null, user)).data.items.some((n) => n.title === 'حراج'))
assert.ok((await call('GET', 'notifications', null, owner)).data.items.some((n) => n.type === 'order'))

/* --- قفل پس از تلاش ناموفق --- */
for (let i = 0; i < 5; i++) await call('POST', 'auth/login', { phone: '09121234567', password: 'bad-pass' })
assert.equal((await call('POST', 'auth/login', { phone: '09121234567', password: '123456' })).status, 429)

/* --- تصویر --- */
const img = await call('POST', 'images', { data: 'data:image/png;base64,iVBORw0KGgo=' }, owner)
assert.equal(img.status, 200)
const got = await call('GET', img.data.url.replace('/api/', ''))
assert.equal(got.status, 200)

console.log('api: همه بررسی‌ها گذشت ✓')
