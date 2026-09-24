// بررسی سریع API روی دیتابیس فایلی موقت:  node api/_lib/routes.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

process.chdir(mkdtempSync(path.join(tmpdir(), 'petnode-')))
delete process.env.KV_REST_API_URL
delete process.env.UPSTASH_REDIS_REST_URL
delete process.env.VERCEL
const { handle } = await import('./routes.js')

async function call(method, url, body, token, headers = {}) {
  const payload = body ? Buffer.from(JSON.stringify(body)) : null
  const req = {
    method,
    url: '/api/' + url,
    headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    async *[Symbol.asyncIterator]() {
      if (payload) yield payload
    },
  }
  let out = ''
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(b) { out = b } }
  await handle(req, res)
  const isJson = String(res.headers['Content-Type']).includes('json')
  return { status: res.statusCode, data: isJson ? JSON.parse(out) : out, headers: res.headers }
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

/* --- تصویر داخلی در سند کاتالوگ بیرون کشیده می‌شود (علت حذف‌شدن بنرها) --- */
{
  const big = 'data:image/webp;base64,' + 'A'.repeat(120_000)
  const c0 = (await call('GET', 'catalog')).data
  const withImgs = {
    ...c0,
    rev: c0.rev + 1,
    products: c0.products.map((p, i) => (i < 12 ? { ...p, image: big.slice(0, -i - 1) + '=' } : p)),
    banners: [{ id: 'b1', title: 'حراج', image: big, size: 'strip', placement: 'grid' }],
    popups: [{ id: 'p1', image: big, active: true }],
  }
  assert.ok(JSON.stringify(withImgs).length > 950_000, 'سند آزمایشی باید از سقف بزرگ‌تر باشد')
  const put = await call('PUT', 'catalog', withImgs, owner)
  assert.equal(put.status, 200, 'سند چاق دیگر با ۴۱۳ رد نمی‌شود')
  assert.ok(put.data.doc, 'سند نهایی برای هم‌گام‌سازی مرورگر مدیر برمی‌گردد')
  const c1 = (await call('GET', 'catalog')).data
  assert.equal(c1.banners[0].title, 'حراج', 'بنر ذخیره می‌ماند')
  assert.match(c1.banners[0].image, /^\/api\/img\/h/)
  assert.equal(c1.popups[0].image, c1.banners[0].image, 'تصویر یکسان یک بار ذخیره می‌شود')
  assert.ok(!JSON.stringify(c1).includes('data:image/'))
  assert.equal((await call('GET', c1.banners[0].image.replace('/api/', ''))).status, 200)

  // purge: rev بالا می‌رود و purgeAt ست می‌شود؛ PUT مدیر آن را پاک نمی‌کند
  assert.equal((await call('POST', 'system/purge', {})).status, 401)
  const pg = await call('POST', 'system/purge', {}, owner)
  assert.equal(pg.status, 200)
  const c2 = (await call('GET', 'catalog')).data
  assert.equal(c2.purgeAt, pg.data.purgeAt)
  await call('PUT', 'catalog', { ...c2, purgeAt: 0, rev: c2.rev + 1 }, owner)
  assert.equal((await call('GET', 'catalog')).data.purgeAt, pg.data.purgeAt)
}

/* --- ورود مدیر از فرم «حساب من» با شماره یا نام کاربری --- */
{
  const sup = await call('POST', 'admins', { username: 'sup1', password: 'support123', role: 'support', phone: '۰۹۱۲۷۷۷۶۶۵۵' }, owner)
  assert.equal(sup.status, 200)
  assert.equal(sup.data.admin.phone, '09127776655')
  assert.equal((await call('POST', 'admins', { username: 'sup2', password: 'support123', phone: '09127776655' }, owner)).status, 409)

  const byPhone = await call('POST', 'auth/login', { phone: '09127776655', password: 'support123' })
  assert.equal(byPhone.status, 200)
  assert.equal(byPhone.data.adminSession.admin.username, 'sup1')
  assert.equal(byPhone.data.token, undefined, 'مشتری نیست، پس نشست مشتری ندارد')
  assert.ok(String(byPhone.data.adminSession.token))

  const byName = await call('POST', 'auth/login', { phone: 'SUP1', password: 'support123' })
  assert.equal(byName.data.adminSession.admin.id, sup.data.admin.id)
  assert.equal((await call('POST', 'auth/login', { phone: 'sup1', password: 'wrong999' })).status, 401)
  // پنل مدیریت هم با شماره وارد می‌شود
  assert.equal((await call('POST', 'auth/admin/login', { username: '09127776655', password: 'support123' })).status, 200)

  // شماره‌ای که هم مشتری است هم مدیر: رمز مشتری فقط نشست مشتری می‌دهد و مدیر را قفل نمی‌کند
  await call('POST', 'auth/register', { phone: '09127776655', password: 'cust123', firstName: 'ر', lastName: 'م' })
  for (let i = 0; i < 6; i++) await call('POST', 'auth/login', { phone: '09127776655', password: 'cust123' })
  const both = await call('POST', 'auth/login', { phone: '09127776655', password: 'support123' })
  assert.equal(both.status, 200, 'مدیر با تلاش‌های مشتری قفل نشده است')
  assert.ok(both.data.adminSession && !both.data.token)
  const asCust = await call('POST', 'auth/login', { phone: '09127776655', password: 'cust123' })
  assert.ok(asCust.data.token && !asCust.data.adminSession)
}

/* --- کوکی پشتیبان نشست و بازیابی --- */
{
  const login = await call('POST', 'auth/login', { phone: '09127776655', password: 'support123' })
  const cookies = [].concat(login.headers['Set-Cookie'] || [])
  assert.ok(cookies.some((c) => c.startsWith('pn_a=') && /HttpOnly/.test(c) && /Path=\/api\/auth/.test(c)))
  const jar = cookies.map((c) => c.split(';')[0]).join('; ')
  const r = await call('POST', 'auth/restore', {}, null, { cookie: jar })
  assert.equal(r.data.admin.admin.username, 'sup1', 'نشست از کوکی بازسازی می‌شود')
  assert.equal((await call('POST', 'auth/restore', {}, null, { cookie: 'pn_a=forged.token' })).data.admin, undefined)
  const me2 = await call('GET', 'me', null, (await call('POST', 'auth/login', { phone: '09127776655', password: 'cust123' })).data.token)
  assert.ok(me2.data.token && me2.data.user, 'me توکن تازه می‌دهد (نشست لغزان)')
}

/* --- Push --- */
{
  assert.match((await call('GET', 'push/key')).data.key, /^[A-Za-z0-9_-]{80,}$/)
  const bad = await call('POST', 'push/subscribe', { subscription: { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } } })
  assert.equal(bad.status, 400, 'فقط سرویس‌های Push واقعی (جلوگیری از SSRF)')
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'k'.repeat(20), auth: 'a'.repeat(10) } }
  assert.equal((await call('POST', 'push/subscribe', { subscription: sub, device: 'tablet' })).status, 200)
  const st = (await call('GET', 'push/stats', null, owner)).data
  assert.equal(st.total, 1)
  assert.equal(st.devices.tablet, 1)
  assert.equal((await call('GET', 'push/stats', null, null)).status, 401)
  await call('POST', 'push/unsubscribe', { endpoint: sub.endpoint })
  assert.equal((await call('GET', 'push/stats', null, owner)).data.total, 0)
}

/* --- ویرایش / حذف مشتری و مدیر، حفظ سوابق و ابطال نشست --- */
{
  const a = (await call('POST', 'auth/register', { phone: '09361111111', password: 'customer123', firstName: 'مینا', lastName: 'احمدی' })).data
  const b = (await call('POST', 'auth/register', { phone: '09362222222', password: 'customer123', firstName: 'رضا', lastName: 'کریمی' })).data
  const uid = a.user.id
  const endpoint = `users/${uid}`
  assert.equal((await call('PATCH', endpoint, { firstName: 'هک' }, b.token)).status, 401)
  assert.equal((await call('DELETE', endpoint, null, b.token)).status, 401)
  assert.equal((await call('PATCH', endpoint, { firstName: '' }, owner)).status, 400)
  assert.equal((await call('PATCH', endpoint, { email: 'invalid' }, owner)).status, 400)
  assert.equal((await call('PATCH', endpoint, { phone: b.user.phone }, owner)).status, 409)
  const edited = await call('PATCH', endpoint, { firstName: 'مریم', company: 'پت شاپ', city: 'تهران', email: 'test@example.com', addresses: [{ id: 'addr1', text: 'خیابان یک', ...address }], defaultAddressId: 'addr1' }, owner)
  assert.equal(edited.data.user.firstName, 'مریم')
  assert.equal(edited.data.user.hash, undefined)
  assert.equal(edited.data.user.defaultAddressId, 'addr1')
  const sale = await call('POST', 'orders', { items: [{ id: cat.products[1].id, qty: 1 }], address, acceptTerms: true }, a.token)
  assert.equal(sale.status, 200)
  assert.equal(sale.data.order.currency, cat.settings.currency)
  assert.equal(sale.data.order.seller.storeName, cat.settings.storeName)
  await call('PATCH', endpoint, { phone: '۰۹۳۶۳۳۳۳۳۳۳' }, owner)
  assert.equal((await call('GET', 'me', null, a.token)).status, 401)
  assert.equal((await call('POST', 'auth/login', { phone: '09361111111', password: 'customer123' })).status, 401)
  const login = await call('POST', 'auth/login', { phone: '09363333333', password: 'customer123' })
  assert.equal(login.status, 200)
  const direct = await call('POST', 'notifications', { title: 'اختصاصی حذف', audience: `user:${uid}`, push: false }, owner)
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/deleted-account', keys: { p256dh: 'k'.repeat(20), auth: 'a'.repeat(10) } }
  await call('POST', 'push/subscribe', { subscription }, login.data.token)
  assert.equal((await call('DELETE', endpoint, null, owner)).status, 200)
  assert.equal((await call('GET', 'push/stats', null, owner)).data.users, 0, 'اشتراک دستگاه به حساب حذف‌شده متصل نماند')
  await call('POST', 'push/unsubscribe', { endpoint: subscription.endpoint })
  assert.equal((await call('GET', 'me', null, login.data.token)).status, 401)
  assert.equal((await call('GET', 'orders', null, owner)).data.items.find((o) => o.id === sale.data.order.id).customer.firstName, 'مریم')
  assert.ok(!(await call('GET', 'notifications?manage=1', null, owner)).data.items.some((n) => n.id === direct.data.item.id))
  assert.equal((await call('POST', 'auth/register', { phone: '09363333333', password: 'customer123', firstName: 'حساب', lastName: 'جدید' })).status, 200)

  const manager = (await call('POST', 'admins', { username: 'change_me', password: 'secret123', phone: '09364444444', role: 'manager' }, owner)).data.admin
  const token = (await call('POST', 'auth/admin/login', { username: manager.username, password: 'secret123' })).data.token
  assert.equal((await call('DELETE', `admins/${manager.id}`, null, token)).status, 403)
  // شکست اعتبارسنجی نباید ایندکس شماره را تغییر دهد.
  assert.equal((await call('PATCH', `admins/${manager.id}`, { phone: '09365555555', role: 'invalid' }, owner)).status, 400)
  assert.equal((await call('POST', 'auth/admin/login', { username: '09364444444', password: 'secret123' })).status, 200)
  assert.equal((await call('PATCH', `admins/${manager.id}`, { username: 'renamed', phone: '09365555555' }, owner)).status, 200)
  assert.equal((await call('GET', 'auth/admin/me', null, token)).status, 401)
  assert.equal((await call('POST', 'auth/admin/login', { username: 'change_me', password: 'secret123' })).status, 401)
  const renamed = await call('POST', 'auth/admin/login', { username: 'renamed', password: 'secret123' })
  assert.equal(renamed.status, 200)
  assert.equal((await call('DELETE', `admins/${manager.id}`, null, owner)).status, 200)
  assert.equal((await call('GET', 'auth/admin/me', null, renamed.data.token)).status, 401)
  assert.equal((await call('DELETE', `admins/${setup.data.admin.id}`, null, owner)).status, 400)
}

/* --- اعلان اختصاصی، اصلاح بدون ارسال تکراری، حذف شخصی و انقضا --- */
{
  const a = (await call('POST', 'auth/register', { phone: '09366666666', password: 'customer123', firstName: 'یک', lastName: 'کاربر' })).data
  const b = (await call('POST', 'auth/register', { phone: '09367777777', password: 'customer123', firstName: 'دو', lastName: 'کاربر' })).data
  const direct = (await call('POST', 'notifications', { title: 'عنوان اشتباه', body: 'متن اولیه', audience: `user:${a.user.id}`, push: false }, owner)).data.item
  assert.ok((await call('GET', 'notifications?manage=1', null, owner)).data.items.some((n) => n.id === direct.id))
  assert.equal((await call('GET', 'notifications?manage=1', null, a.token)).status, 401)
  assert.ok(!(await call('GET', 'notifications', null, b.token)).data.items.some((n) => n.id === direct.id))
  assert.equal((await call('PATCH', `notifications/${direct.id}`, { title: 'غیرمجاز' }, a.token)).status, 401)
  assert.equal((await call('POST', `notifications/${direct.id}/dismiss`, {}, b.token)).status, 404)
  assert.equal((await call('POST', `notifications/${direct.id}/dismiss`, {})).status, 401)
  assert.equal((await call('PATCH', `notifications/${direct.id}`, { title: '' }, owner)).status, 400)
  assert.equal((await call('PATCH', `notifications/${direct.id}`, { audience: 'all' }, owner)).status, 400)
  assert.equal((await call('PATCH', `notifications/${direct.id}`, { link: 'javascript:alert(1)' }, owner)).status, 400)
  const changed = (await call('PATCH', `notifications/${direct.id}`, { title: 'عنوان صحیح', body: 'متن اصلاح‌شده' }, owner)).data.item
  assert.equal(changed.id, direct.id)
  assert.equal(changed.createdAt, direct.createdAt)
  assert.ok(changed.updatedAt)
  assert.equal((await call('GET', 'notifications', null, a.token)).data.items.find((n) => n.id === direct.id).body, 'متن اصلاح‌شده')
  const shared = (await call('POST', 'notifications', { title: 'همگانی', audience: 'all', push: false }, owner)).data.item
  await call('POST', `notifications/${shared.id}/dismiss`, {}, a.token)
  assert.ok(!(await call('GET', 'notifications', null, a.token)).data.items.some((n) => n.id === shared.id))
  assert.ok((await call('GET', 'notifications', null, b.token)).data.items.some((n) => n.id === shared.id))
  await call('PATCH', `notifications/${shared.id}`, { title: 'اصلاح‌شده همگانی' }, owner)
  assert.ok(!(await call('GET', 'notifications', null, a.token)).data.items.some((n) => n.id === shared.id), 'ویرایش، اعلان حذف‌شده را برنمی‌گرداند')
  await call('POST', `notifications/${shared.id}/restore`, {}, a.token)
  assert.ok((await call('GET', 'notifications', null, a.token)).data.items.some((n) => n.id === shared.id))
  assert.equal((await call('DELETE', `notifications/${shared.id}`, null, a.token)).status, 401)
  await call('DELETE', `notifications/${shared.id}`, null, owner)
  assert.ok(!(await call('GET', 'notifications', null, b.token)).data.items.some((n) => n.id === shared.id))
  assert.equal((await call('POST', 'notifications', { title: 'نامعتبر', audience: 'user:missing', push: false }, owner)).status, 400)
  const { kv } = await import('./kv.js')
  await kv.hset('petnode:notifs', 'old', { ...direct, id: 'old', createdAt: Date.now() - 31 * 86400000 })
  await kv.hset('petnode:notifs', 'expired', { ...direct, id: 'expired', until: Date.now() - 1 })
  const list = (await call('GET', 'notifications', null, a.token)).data.items
  assert.ok(!list.some((n) => ['old', 'expired'].includes(n.id)))
  assert.equal(await kv.hget('petnode:notifs', 'old'), null, 'اعلان قدیمی از دیتابیس هم حذف می‌شود')
  assert.equal(await kv.hget('petnode:notifs', 'expired'), null)
}

/* مالک می‌تواند شناسهٔ خودش را اصلاح کند و نشست جاری معتبر بماند. */
{
  const changed = await call('PATCH', `admins/${setup.data.admin.id}`, { username: 'new_boss', name: 'مالک جدید' }, owner)
  assert.equal(changed.status, 200)
  assert.ok(changed.data.token)
  assert.equal((await call('GET', 'auth/admin/me', null, owner)).status, 401)
  assert.equal((await call('GET', 'auth/admin/me', null, changed.data.token)).data.admin.username, 'new_boss')
}

/* --- اعلان چندرسانه‌ای: تصویر، ویدیو و دکمه --- */
{
  const boss = (await call('POST', 'auth/admin/login', { username: 'new_boss', password: 'secret123' })).data.token
  const good = await call(
    'POST',
    'notifications',
    {
      title: 'ویدیوی تازه',
      image: '/api/img/habc123',
      media: 'https://youtu.be/dQw4w9WgXcQ',
      actions: [
        { label: 'خرید', link: 'cat:toys' },
        { label: 'تماس', link: '/terms' },
        { label: 'سومی', link: '/' },
      ],
      push: false,
    },
    boss,
  )
  assert.equal(good.status, 200)
  assert.equal(good.data.item.actions.length, 2, 'حداکثر دو دکمه')
  assert.equal(good.data.item.media, 'https://youtu.be/dQw4w9WgXcQ')
  assert.equal((await call('POST', 'notifications', { title: 'x', media: 'https://evil.example/page' }, boss)).status, 400, 'فقط ویدیو/صدا یا یوتیوب/آپارات')
  assert.equal((await call('POST', 'notifications', { title: 'x', media: 'http://a.com/v.mp4' }, boss)).status, 400, 'فقط https')
  assert.equal((await call('POST', 'notifications', { title: 'x', image: 'javascript:alert(1)' }, boss)).status, 400)
  assert.equal((await call('POST', 'notifications', { title: 'x', actions: [{ label: 'بد', link: 'javascript:alert(1)' }] }, boss)).status, 400)
  assert.equal((await call('POST', 'notifications', { title: 'x', media: 'https://cdn.site.com/a.mp3' }, boss)).status, 200)
  // ویرایش: دکمه‌ها و رسانه اصلاح‌پذیرند، گیرنده نه
  const id = good.data.item.id
  const ed = await call('PATCH', `notifications/${id}`, { title: 'ویدیوی اصلاح‌شده', actions: [{ label: 'مشاهده', link: 'product:p1' }], media: '' }, boss)
  assert.equal(ed.status, 200)
  assert.equal(ed.data.item.actions.length, 1)
  assert.equal(ed.data.item.media, '')
  assert.ok(ed.data.item.updatedAt)
  assert.equal((await call('PATCH', `notifications/${id}`, { audience: 'users' }, boss)).status, 400)
}

/* --- گزارش فعالیت مدیران، دستگاه‌ها و خروج اجباری --- */
{
  const boss = (await call('POST', 'auth/admin/login', { username: 'new_boss', password: 'secret123' })).data.token
  await call('POST', 'auth/admin/login', { username: 'new_boss', password: 'wrong-pass1' })
  // ویرایش قیمت یک محصول → خلاصهٔ «ویرایش ۱ محصول (قیمت)»
  const c = (await call('GET', 'catalog')).data
  const p0 = c.products[0]
  await call('PUT', 'catalog', { ...c, rev: c.rev + 1, products: c.products.map((p, i) => (i ? p : { ...p, price: p.price + 1000 })) }, boss)

  const log = (await call('GET', 'audit?limit=200', null, boss)).data
  const find = (action) => log.items.find((e) => e.action === action)
  assert.ok(find('auth.login'), 'ورود موفق ثبت می‌شود')
  assert.equal(find('auth.fail').ok, false, 'ورود ناموفق هم ثبت می‌شود')
  const cat = find('catalog.update')
  assert.match(cat.summary, /ویرایش ۱ محصول|ویرایش 1 محصول/)
  assert.deepEqual(cat.meta.productsChanged[0].price, [p0.price, p0.price + 1000])
  assert.ok(find('notify.send') && find('user.update') && find('admin.update'))
  assert.ok(log.items.every((e) => e.ip !== undefined && e.device), 'IP و دستگاه ثبت می‌شود')
  assert.equal((await call('GET', 'audit?action=auth', null, boss)).data.items.every((e) => e.action.startsWith('auth.')), true)

  // فقط مالک: پشتیبان گزارش را نمی‌بیند
  const supTok = (await call('POST', 'auth/admin/login', { username: 'sup1', password: 'support123' })).data.token
  assert.equal((await call('GET', 'audit', null, supTok)).status, 403)

  // دستگاه‌ها: ثبت، نام صاحب، قطع، حذف
  const u = (await call('POST', 'auth/login', { phone: '09127776655', password: 'cust123' })).data
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/dev-1', keys: { p256dh: 'k'.repeat(20), auth: 'a'.repeat(10) } }
  await call('POST', 'push/subscribe', { subscription: sub, device: 'mobile' }, u.token, { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile' })
  const devs = (await call('GET', 'push/devices', null, boss)).data.items
  const d = devs.find((x) => x.user?.phone === '09127776655')
  assert.ok(d, 'دستگاه با نام صاحبش فهرست می‌شود')
  assert.equal(d.browser, 'Chrome · Android')
  assert.equal(d.keys, undefined, 'کلید رمزنگاری اشتراک بیرون نمی‌رود')
  assert.equal((await call('PATCH', `push/devices/${d.id}`, { blocked: true }, boss)).status, 200)
  assert.equal((await call('POST', `push/devices/${d.id}/test`, {}, boss)).status, 400, 'دستگاه قطع‌شده اعلان نمی‌گیرد')
  // ثبت دوباره از طرف اپ، قطع مدیر را برنمی‌دارد
  await call('POST', 'push/subscribe', { subscription: sub, device: 'mobile' }, u.token)
  assert.equal((await call('GET', 'push/devices', null, boss)).data.items.find((x) => x.id === d.id).blocked, true)
  assert.equal((await call('DELETE', `push/devices/${d.id}`, null, boss)).status, 200)
  assert.ok((await call('GET', 'audit', null, boss)).data.items.some((e) => e.action === 'device.delete'))

  // فهرست مدیران: آمار فعالیت و آخرین بازدید
  const admins = (await call('GET', 'admins', null, boss)).data.items
  const me = admins.find((x) => x.username === 'new_boss')
  assert.ok(me.actions > 0 && me.failedLogins >= 1 && me.lastIp !== undefined)

  // خروج اجباری: توکن پشتیبان همان لحظه باطل می‌شود
  const supId = admins.find((x) => x.username === 'sup1').id
  assert.equal((await call('PATCH', `admins/${supId}`, { revoke: true }, boss)).status, 200)
  assert.equal((await call('GET', 'auth/admin/me', null, supTok)).status, 401)
  assert.ok((await call('GET', 'audit', null, boss)).data.items.some((e) => e.action === 'admin.revoke'))
}

console.log('api: همه بررسی‌ها گذشت ✓')
