// فروشگاه داده — منبع حقیقت کاتالوگ.
// لوکال-فرست: localStorage + پخش لحظه‌ای بین تب‌ها/پنجره‌ها با BroadcastChannel.
// اگر VITE_CATALOG_ENDPOINT ست شده باشد، همان JSON روی سرور هم PUT/GET می‌شود
// و هر ۵ ثانیه pull می‌شود تا کاتالوگ روی همه دستگاه‌ها «لحظه‌ای» به‌روز بماند.

import { useSyncExternalStore } from 'react'
import { SEED_PRODUCTS, DEFAULT_SETTINGS } from '../data/seed.js'

const KEY = 'petnode.catalog.v1'
/* روی ورسل، /api/catalog خودبه‌خود فعال است. در dev خاموش می‌ماند مگر
   VITE_CATALOG_ENDPOINT را ست کنید. برای خاموش‌کردن کامل: VITE_CATALOG_ENDPOINT="" */
const ENDPOINT = import.meta.env.VITE_CATALOG_ENDPOINT ?? (import.meta.env.PROD ? '/api/catalog' : '')
/* کلید نوشتن روی سرور = همان رمز ادمین؛ بعد از ورود در این نشست می‌ماند. */
const WRITE_KEY = 'petnode.adminKey'
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('petnode-catalog') : null

const blank = () => ({
  products: SEED_PRODUCTS,
  orders: [],
  settings: DEFAULT_SETTINGS,
  rev: 0,
  updatedAt: Date.now(),
})

export const ORDER_STATUS = [
  { id: 'new', label: 'جدید', tone: 'new' },
  { id: 'confirmed', label: 'تأیید شده', tone: 'ok' },
  { id: 'sent', label: 'ارسال شده', tone: 'ok' },
  { id: 'done', label: 'تحویل شده', tone: 'done' },
  { id: 'canceled', label: 'لغو شده', tone: 'bad' },
]

function read() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return blank()
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.products)) return blank()
    return {
      ...blank(),
      ...parsed,
      // نسخه‌های قبلی orders نداشتند
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
    }
  } catch {
    return blank()
  }
}

let state = read()
const listeners = new Set()

function emit() {
  listeners.forEach((l) => l())
}

/** جایگزینی کامل state بدون انتشار دوباره (برای رویدادهای ورودی) */
function adopt(next) {
  state = next
  emit()
}

function commit(mutator) {
  const next = {
    ...state,
    ...mutator(state),
    rev: state.rev + 1,
    updatedAt: Date.now(),
  }
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch (e) {
    console.warn('ذخیره‌سازی محلی ناموفق بود', e)
  }
  channel?.postMessage(next)
  push(next)
  emit()
}

// ---- همگام‌سازی لحظه‌ای ----
channel?.addEventListener('message', (e) => {
  if (e.data?.rev > state.rev) adopt(e.data)
})

// تب‌های دیگر در مرورگرهای بدون BroadcastChannel
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return
  try {
    const next = JSON.parse(e.newValue)
    if (next.rev > state.rev) adopt(next)
  } catch {}
})

async function push(next) {
  if (!ENDPOINT) return
  const key = sessionStorage.getItem(WRITE_KEY)
  // بازدیدکنندهٔ عادی کلید ندارد و چیزی برای نوشتن هم ندارد
  if (!key) return
  try {
    const res = await fetch(ENDPOINT, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(next),
    })
    if (!res.ok) console.warn('سرور ذخیره نکرد:', res.status)
  } catch (e) {
    console.warn('ارسال به سرور ناموفق بود — نسخه محلی حفظ شد', e)
  }
}

async function pull() {
  if (!ENDPOINT || document.hidden) return
  try {
    const res = await fetch(ENDPOINT, { cache: 'no-store' })
    if (!res.ok) return
    const remote = await res.json()
    if (remote?.rev > state.rev) {
      localStorage.setItem(KEY, JSON.stringify(remote))
      adopt(remote)
    }
  } catch {}
}

if (ENDPOINT) {
  pull()
  setInterval(pull, 5000)
  document.addEventListener('visibilitychange', () => !document.hidden && pull())
}

// ---- React binding ----
const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useCatalog = () => useSyncExternalStore(subscribe, () => state, () => state)
export const isRemote = () => Boolean(ENDPOINT)

// ---- اکشن‌های CMS ----
const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

export const actions = {
  addProduct(draft) {
    const product = {
      id: uid(),
      name: 'محصول جدید',
      category: 'grooming',
      price: 0,
      pack: 'تکی',
      priceUnit: 'هر عدد',
      image: '',
      description: '',
      inStock: true,
      featured: false,
      ...draft,
    }
    commit((s) => ({ products: [product, ...s.products] }))
    return product.id
  },

  updateProduct(id, patch) {
    commit((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
  },

  removeProduct(id) {
    commit((s) => ({ products: s.products.filter((p) => p.id !== id) }))
  },

  toggleStock(id) {
    commit((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, inStock: !p.inStock } : p)) }))
  },

  toggleFeatured(id) {
    commit((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, featured: !p.featured } : p)) }))
  },

  /** جابه‌جایی محصول در ترتیب نمایش (dir = -1 بالا، +1 پایین) */
  move(id, dir) {
    commit((s) => {
      const list = [...s.products]
      const i = list.findIndex((p) => p.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= list.length) return {}
      ;[list[i], list[j]] = [list[j], list[i]]
      return { products: list }
    })
  },

  /**
   * درج/به‌روزرسانی انبوه در یک commit.
   * حلقه‌زدن روی updateProduct برای ۳۰ سطر یعنی ۳۰ بار نوشتن در
   * localStorage و ۳۰ بار ارسال به سرور — اینجا همه یک‌جا انجام می‌شود.
   */
  upsertMany(rows) {
    let added = 0
    let updated = 0
    commit((s) => {
      const list = [...s.products]
      const at = new Map(list.map((p, i) => [p.id, i]))
      rows.forEach(({ id, patch }) => {
        const i = id != null && at.has(id) ? at.get(id) : -1
        if (i >= 0) {
          list[i] = { ...list[i], ...patch }
          updated++
        } else {
          const product = { id: id || uid(), inStock: true, featured: false, image: '', description: '', priceUnit: '', ...patch }
          at.set(product.id, list.length)
          list.push(product)
          added++
        }
      })
      return { products: list }
    })
    return { added, updated }
  },

  /* ---------------- سفارش‌ها ---------------- */

  /** سفارش تازه را ثبت و کد پیگیری برمی‌گرداند */
  placeOrder({ customer, address, items }) {
    const total = items.reduce((s, l) => s + l.price * l.qty, 0)
    const code = String(Date.now()).slice(-6)
    const order = {
      id: uid(),
      code,
      createdAt: Date.now(),
      status: 'new',
      customer,
      address,
      items,
      total,
    }
    commit((s) => ({ orders: [order, ...(s.orders || [])] }))
    return order
  },

  setOrderStatus(id, status) {
    commit((s) => ({ orders: s.orders.map((o) => (o.id === id ? { ...o, status } : o)) }))
  },

  removeOrder(id) {
    commit((s) => ({ orders: s.orders.filter((o) => o.id !== id) }))
  },

  updateSettings(patch) {
    commit((s) => ({ settings: { ...s.settings, ...patch } }))
  },

  replaceAll(payload) {
    if (!payload || !Array.isArray(payload.products)) throw new Error('فایل معتبر نیست')
    commit((s) => ({
      products: payload.products,
      // سفارش‌های ثبت‌شده با بازیابی بکاپِ محصولات پاک نمی‌شوند
      orders: Array.isArray(payload.orders) ? payload.orders : s.orders,
      settings: { ...DEFAULT_SETTINGS, ...(payload.settings || {}) },
    }))
  },

  /** فقط کاتالوگ به حالت اولیه برمی‌گردد؛ سفارش‌ها دست نمی‌خورند */
  resetToSeed() {
    commit(() => ({ products: SEED_PRODUCTS, settings: DEFAULT_SETTINGS }))
  },

  exportJSON() {
    return JSON.stringify(
      { products: state.products, orders: state.orders, settings: state.settings },
      null,
      2,
    )
  },
}

// ---- نشست ادمین ----
const SESSION = 'petnode.admin'
export const auth = {
  isAdmin: () => sessionStorage.getItem(SESSION) === '1',
  login(password) {
    const ok = password === state.settings.adminPassword
    if (ok) {
      sessionStorage.setItem(SESSION, '1')
      // همین رمز، کلید نوشتن روی /api/catalog هم هست (env: ADMIN_KEY)
      sessionStorage.setItem(WRITE_KEY, password)
    }
    return ok
  },
  logout() {
    sessionStorage.removeItem(SESSION)
    sessionStorage.removeItem(WRITE_KEY)
  },
}
