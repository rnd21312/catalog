// فروشگاه دادهٔ کاتالوگ عمومی — محصول، دسته، بنر، پاپ‌آپ، صفحه‌ها، تنظیمات.
// لوکال-فرست: localStorage + پخش لحظه‌ای بین تب‌ها با BroadcastChannel،
// و هم‌گام با /api/catalog (pull هر ۵ ثانیه، فقط اگر نسخه عوض شده باشد).
// سفارش‌ها، کاربران و مدیران دیگر اینجا نیستند؛ فقط از API با توکن خوانده می‌شوند.

import { useSyncExternalStore } from 'react'
import { DEFAULT_CATEGORIES, DEFAULT_PAGES, DEFAULT_SETTINGS, SEED_PRODUCTS } from '../data/seed.js'
import { api, getSession } from './api.js'

export { ORDER_STATUS } from './shared.js'

const KEY = 'petnode.catalog.v1'
/* برای خاموش‌کردن کامل همگام‌سازی سرور: VITE_CATALOG_ENDPOINT="" */
const ENDPOINT = import.meta.env.VITE_CATALOG_ENDPOINT ?? '/api/catalog'
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('petnode-catalog') : null

const blank = () => ({
  products: SEED_PRODUCTS,
  categories: DEFAULT_CATEGORIES,
  settings: DEFAULT_SETTINGS,
  banners: [],
  popups: [],
  pages: DEFAULT_PAGES,
  rev: 0,
  updatedAt: Date.now(),
})

/** سند ورودی (محلی/سرور/فایل بکاپ) را کامل و بی‌خطر می‌کند */
function normalize(doc) {
  const b = blank()
  // نسخه‌های قبلی سفارش‌ها و رمز ادمین را داخل همین سند داشتند
  const { orders, ...rest } = doc || {}
  const { adminPassword, ...settings } = rest.settings || {}
  return {
    ...b,
    ...rest,
    products: Array.isArray(rest.products) ? rest.products : b.products,
    categories: Array.isArray(rest.categories) && rest.categories.length ? rest.categories : b.categories,
    banners: Array.isArray(rest.banners) ? rest.banners : [],
    popups: Array.isArray(rest.popups) ? rest.popups : [],
    pages: { ...b.pages, ...rest.pages },
    settings: { ...DEFAULT_SETTINGS, ...settings },
  }
}

function read() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? normalize(JSON.parse(raw)) : blank()
  } catch {
    return blank()
  }
}

let state = read()
const listeners = new Set()
const emit = () => listeners.forEach((l) => l())

function persist(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch (e) {
    console.warn('ذخیره‌سازی محلی ناموفق بود', e)
  }
}

/** جایگزینی کامل state بدون انتشار دوباره (برای رویدادهای ورودی) */
function adopt(next) {
  state = normalize(next)
  persist(state)
  emit()
}

let onSyncError = () => {}
export const setSyncErrorHandler = (fn) => (onSyncError = fn)

function commit(mutator) {
  const next = { ...state, ...mutator(state), rev: state.rev + 1, updatedAt: Date.now() }
  state = next
  persist(next)
  channel?.postMessage(next)
  emit()
  queue.push(mutator)
  clearTimeout(timer)
  timer = setTimeout(flush, 450)
}

/* ارسال به سرور با تأخیر کوتاه: تایپ در جدول به‌جای یک PUT در هر حرف،
   یک PUT بعد از مکث می‌فرستد، و هم‌زمان فقط یک درخواست در راه است. */
let queue = []
let timer = null
let inflight = false

async function flush() {
  if (!ENDPOINT || !getSession('admin')) {
    queue = []
    return
  }
  if (inflight) {
    timer = setTimeout(flush, 250)
    return
  }
  const batch = queue
  queue = []
  inflight = true
  try {
    await api('catalog', { method: 'PUT', body: state, as: 'admin' })
  } catch (e) {
    if (e.status !== 409) {
      onSyncError(e.message)
    } else {
      // کس دیگری (ادمین دیگر یا سفارشی که موجودی را کم کرد) زودتر نوشته:
      // نسخهٔ سرور را می‌گیریم و تغییرهای خودمان را به ترتیب رویش دوباره اعمال می‌کنیم.
      try {
        const remote = normalize(await api('catalog'))
        let s = remote
        for (const m of [...batch, ...queue]) s = { ...s, ...m(s) }
        state = { ...s, rev: remote.rev + 1, updatedAt: Date.now() }
        persist(state)
        channel?.postMessage(state)
        emit()
        await api('catalog', { method: 'PUT', body: state, as: 'admin' })
      } catch (e2) {
        onSyncError(e2.message)
      }
    }
  } finally {
    inflight = false
  }
}

// ---- همگام‌سازی لحظه‌ای ----
channel?.addEventListener('message', (e) => {
  if (e.data?.rev > state.rev) adopt(e.data)
})

window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return
  try {
    const next = JSON.parse(e.newValue)
    if (next.rev > state.rev) adopt(next)
  } catch {}
})

async function pull() {
  if (!ENDPOINT || document.hidden) return
  try {
    const remote = await api(`catalog?rev=${state.rev}`)
    if (!remote || remote.same) return
    // مشتری همیشه نسخهٔ سرور را می‌بیند (حتی اگر کش محلی‌اش جلوتر باشد)؛
    // مدیر فقط نسخهٔ جدیدتر را، و نه وقتی تغییری در راه دارد.
    if (getSession('admin') ? remote.rev > state.rev && !queue.length && !inflight : true) adopt(remote)
  } catch {}
}

if (ENDPOINT) {
  pull()
  setInterval(pull, 5000)
  document.addEventListener('visibilitychange', () => !document.hidden && pull())
}

export const refreshCatalog = pull

// ---- React binding ----
const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useCatalog = () => useSyncExternalStore(subscribe, () => state, () => state)
export const isRemote = () => Boolean(ENDPOINT)

// ---- اکشن‌های CMS ----
const uid = (p = 'p') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export { uid }

const mapProducts = (fn) => commit((s) => ({ products: s.products.map(fn) }))

/** آپلود تصویر روی سرور؛ اگر سرور نبود همان data-URL در سند می‌ماند */
export async function uploadImage(dataUrl) {
  if (!ENDPOINT || !getSession('admin')) return dataUrl
  try {
    return (await api('images', { method: 'POST', body: { data: dataUrl }, as: 'admin' })).url
  } catch (e) {
    if (e.status === 0 || e.status === 404 || e.status === 501) return dataUrl
    throw e
  }
}

export const actions = {
  addProduct(draft) {
    const product = {
      id: uid(),
      name: 'محصول جدید',
      category: state.categories[0]?.id || 'misc',
      price: 0,
      pack: 'تکی',
      priceUnit: 'هر عدد',
      image: '',
      description: '',
      inStock: true,
      stock: null,
      featured: false,
      discount: null,
      ...draft,
    }
    commit((s) => ({ products: [product, ...s.products] }))
    return product.id
  },

  updateProduct(id, patch) {
    mapProducts((p) => (p.id === id ? { ...p, ...patch } : p))
  },

  /** تغییر گروهی: ids → patch یا تابع p → patch */
  updateMany(ids, patch) {
    const set = new Set(ids)
    mapProducts((p) => (set.has(p.id) ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p))
  },

  removeProduct(id) {
    commit((s) => ({ products: s.products.filter((p) => p.id !== id) }))
  },

  removeMany(ids) {
    const set = new Set(ids)
    commit((s) => ({ products: s.products.filter((p) => !set.has(p.id)) }))
  },

  toggleStock(id) {
    mapProducts((p) => (p.id === id ? { ...p, inStock: !p.inStock } : p))
  },

  toggleFeatured(id) {
    mapProducts((p) => (p.id === id ? { ...p, featured: !p.featured } : p))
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
          const product = { id: id || uid(), inStock: true, stock: null, featured: false, image: '', description: '', priceUnit: '', ...patch }
          at.set(product.id, list.length)
          list.push(product)
          added++
        }
      })
      return { products: list }
    })
    return { added, updated }
  },

  /* ---------------- دسته‌ها / بنر / پاپ‌آپ ---------------- */
  /** key: 'categories' | 'banners' | 'popups' — کل لیست جایگزین می‌شود */
  setList(key, list) {
    commit(() => ({ [key]: list }))
  },

  /** حذف دسته؛ محصولاتش به دستهٔ جایگزین منتقل می‌شوند */
  removeCategory(id, moveTo) {
    commit((s) => ({
      categories: s.categories.filter((c) => c.id !== id),
      products: s.products.map((p) => (p.category === id ? { ...p, category: moveTo } : p)),
    }))
  },

  setPage(key, page) {
    commit((s) => ({ pages: { ...s.pages, [key]: { ...page, updatedAt: Date.now() } } }))
  },

  updateSettings(patch) {
    commit((s) => ({ settings: { ...s.settings, ...patch } }))
  },

  replaceAll(payload) {
    if (!payload || !Array.isArray(payload.products)) throw new Error('فایل معتبر نیست')
    const doc = normalize(payload)
    commit(() => ({
      products: doc.products,
      categories: doc.categories,
      settings: doc.settings,
      banners: doc.banners,
      popups: doc.popups,
      pages: doc.pages,
    }))
  },

  /** فقط کاتالوگ به حالت اولیه برمی‌گردد؛ سفارش‌ها و حساب‌ها دست نمی‌خورند */
  resetToSeed() {
    commit(() => ({ products: SEED_PRODUCTS, categories: DEFAULT_CATEGORIES, settings: DEFAULT_SETTINGS }))
  },

  exportJSON() {
    const { rev, updatedAt, ...doc } = state
    return JSON.stringify(doc, null, 2)
  },
}
