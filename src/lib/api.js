// لایهٔ ارتباط با API + نشست‌های کاربر و مدیر.
// هر دو نشست در localStorage می‌مانند تا بستن اپ/مرورگر کسی را بیرون نیندازد، و سرور
// یک کوپی HttpOnly هم در کوکی نگه می‌دارد؛ اگر مرورگر حافظهٔ محلی را پاک کند (سافاری،
// پاک‌سازی داده) اپ در شروع با auth/restore نشست را برمی‌گرداند. رمز عبور هیچ‌جا ذخیره نمی‌شود.

import { useEffect, useState, useSyncExternalStore, useCallback } from 'react'

const BASE = '/api/'
const KEYS = { admin: 'petnode.adminSession', user: 'petnode.userSession' }

const readSession = (kind) => {
  try {
    const raw = localStorage.getItem(KEYS[kind]) ?? sessionStorage.getItem(KEYS[kind])
    return JSON.parse(raw) || null
  } catch {
    return null
  }
}

const sessions = { admin: readSession('admin'), user: readSession('user') }
const listeners = new Set()
const emit = () => listeners.forEach((l) => l())

// نسخهٔ قبلی نشست مدیر را در sessionStorage نگه می‌داشت (با بستن اپ پاک می‌شد)
try {
  if (sessions.admin && !localStorage.getItem(KEYS.admin)) localStorage.setItem(KEYS.admin, JSON.stringify(sessions.admin))
  sessionStorage.removeItem(KEYS.admin)
} catch {}

export function setSession(kind, value) {
  sessions[kind] = value
  try {
    if (value) localStorage.setItem(KEYS[kind], JSON.stringify(value))
    else localStorage.removeItem(KEYS[kind])
  } catch {
    /* حافظه در دسترس نیست — نشست در همین صفحه و در کوکی سرور می‌ماند */
  }
  emit()
}

// نشست‌ها بین تب‌ها هم‌گام بمانند
window.addEventListener('storage', (e) => {
  const kind = e.key === KEYS.user ? 'user' : e.key === KEYS.admin ? 'admin' : null
  if (!kind) return
  sessions[kind] = readSession(kind)
  emit()
})

const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useSession = (kind) => useSyncExternalStore(subscribe, () => sessions[kind])
export const getSession = (kind) => sessions[kind]

/**
 * درخواست به API.  as: 'admin' | 'user' — کدام توکن فرستاده شود.
 * خطا با پیام فارسی سرور پرتاب می‌شود.
 */
export async function api(path, { method = 'GET', body, as } = {}) {
  const token = as ? sessions[as]?.token : null
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw Object.assign(new Error('اتصال به سرور برقرار نشد'), { status: 0 })
  }
  let data = null
  try {
    data = await res.json()
  } catch {
    /* پاسخ غیر JSON */
  }
  if (!res.ok) {
    // توکن باطل شده (تغییر رمز، غیرفعال‌سازی، انقضا) → نشست پاک می‌شود
    if (res.status === 401 && as && token && sessions[as]?.token === token) setSession(as, null)
    throw Object.assign(new Error(data?.error || `خطای سرور (${res.status})`), { status: res.status, data })
  }
  return data
}

/** بارگذاری یک لیست از API با امکان reload */
export function useApi(path, as, { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(enabled && path) })
  const [n, setN] = useState(0)
  const reload = useCallback(() => setN((x) => x + 1), [])

  useEffect(() => {
    if (!enabled || !path) return
    let dead = false
    setState((s) => ({ ...s, loading: true }))
    api(path, { as })
      .then((data) => !dead && setState({ data, error: null, loading: false }))
      .catch((error) => !dead && setState((s) => ({ data: s.data, error, loading: false })))
    return () => {
      dead = true
    }
  }, [path, as, enabled, n])

  return { ...state, reload }
}

/* ---------------- اکشن‌های نشست ---------------- */
const logoutHooks = new Set()
/** push.js اینجا ثبت می‌کند تا با خروج، اشتراک اعلان این دستگاه از حساب جدا شود */
export const onLogout = (fn) => logoutHooks.add(fn)

/* خروج صریح ثبت می‌شود تا اگر پاک‌کردن کوکی سرور شکست خورد (آفلاین)، restore
   در شروع بعدی کاربر را بی‌اجازه دوباره وارد نکند. ورود دوباره این علامت را برمی‌دارد. */
const OUT = (kind) => `petnode.signedOut.${kind}`
const markOut = (kind, on) => {
  try {
    on ? localStorage.setItem(OUT(kind), '1') : localStorage.removeItem(OUT(kind))
  } catch {}
}
const isOut = (kind) => {
  try {
    return localStorage.getItem(OUT(kind)) === '1'
  } catch {
    return false
  }
}
const signIn = (kind, value) => {
  markOut(kind, false)
  setSession(kind, value)
}

async function signOut(kind) {
  logoutHooks.forEach((fn) => fn(kind))
  markOut(kind, true)
  // توکن قبل از پاک‌شدن نشست فرستاده می‌شود تا خروج مدیر در گزارش فعالیت ثبت شود
  const token = sessions[kind]?.token
  setSession(kind, null)
  try {
    await fetch(BASE + 'auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ kind }),
    })
  } catch {}
}

export const auth = {
  /** ورود پنل مدیریت با نام کاربری یا شمارهٔ موبایل */
  async adminLogin(username, password) {
    signIn('admin', await api('auth/admin/login', { method: 'POST', body: { username, password } }))
  },
  async adminSetup(body) {
    signIn('admin', await api('auth/admin/setup', { method: 'POST', body }))
  },
  async adminPassword(current, next) {
    setSession('admin', await api('auth/admin/password', { method: 'POST', body: { current, next }, as: 'admin' }))
  },
  async refreshAdmin() {
    if (!sessions.admin) return
    const r = await api('auth/admin/me', { as: 'admin' })
    setSession('admin', { ...sessions.admin, ...r })
  },
  adminLogout: () => signOut('admin'),

  /**
   * ورود یکپارچهٔ فرم «حساب من»: شماره یا نام کاربری مدیر.
   * خروجی: { user: bool, admin: bool } — کدام نشست‌ها باز شدند
   */
  async login(id, password) {
    const r = await api('auth/login', { method: 'POST', body: { phone: id, password } })
    if (r.adminSession) signIn('admin', r.adminSession)
    if (r.token) signIn('user', { token: r.token, user: r.user })
    return { user: Boolean(r.token), admin: Boolean(r.adminSession) }
  },
  async register(body) {
    signIn('user', await api('auth/register', { method: 'POST', body }))
  },
  async refreshUser() {
    if (!sessions.user) return
    const r = await api('me', { as: 'user' })
    setSession('user', { ...sessions.user, ...r })
  },
  async updateProfile(patch) {
    const { user } = await api('me', { method: 'PATCH', body: patch, as: 'user' })
    setSession('user', { ...sessions.user, user })
    return user
  },
  async userPassword(current, next) {
    setSession('user', await api('me/password', { method: 'POST', body: { current, next }, as: 'user' }))
  },
  logout: () => signOut('user'),

  /**
   * شروع اپ: اگر نشستی در حافظهٔ محلی نیست از کوکی سرور بازسازی می‌شود،
   * و نشست‌های موجود توکن تازه می‌گیرند (نشست لغزان — کاربر فعال هرگز منقضی نمی‌شود).
   */
  async restore() {
    try {
      if (!sessions.user || !sessions.admin) {
        const r = await api('auth/restore', { method: 'POST', body: {} })
        if (r.user && !sessions.user && !isOut('user')) setSession('user', r.user)
        if (r.admin && !sessions.admin && !isOut('admin')) setSession('admin', r.admin)
        // خروج صریح قبلی: کوکی باقی‌مانده را دوباره پاک می‌کنیم
        for (const kind of ['user', 'admin']) if (r[kind] && isOut(kind)) api('auth/logout', { method: 'POST', body: { kind } }).catch(() => {})
      }
      await Promise.allSettled([auth.refreshUser(), auth.refreshAdmin()])
    } catch {
      /* آفلاین — نشست‌های محلی سر جایشان می‌مانند */
    }
  },
}

// مرورگر را وادار می‌کنیم حافظهٔ این سایت را «ماندگار» نگه دارد (نه قابل‌حذف در کمبود فضا)
try {
  navigator.storage?.persist?.()
} catch {}
