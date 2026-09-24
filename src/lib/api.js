// لایهٔ ارتباط با API + نشست‌های کاربر و مدیر.
// توکن مدیر در sessionStorage (با بستن مرورگر پاک می‌شود)، توکن مشتری در localStorage
// (تا مشتری هر بار لازم نباشد وارد شود). رمز عبور هیچ‌جا ذخیره نمی‌شود.

import { useEffect, useState, useSyncExternalStore, useCallback } from 'react'

const BASE = '/api/'
const KEYS = { admin: 'petnode.adminSession', user: 'petnode.userSession' }
const box = { admin: sessionStorage, user: localStorage }

const readSession = (kind) => {
  try {
    return JSON.parse(box[kind].getItem(KEYS[kind])) || null
  } catch {
    return null
  }
}

const sessions = { admin: readSession('admin'), user: readSession('user') }
const listeners = new Set()
const emit = () => listeners.forEach((l) => l())

export function setSession(kind, value) {
  sessions[kind] = value
  try {
    if (value) box[kind].setItem(KEYS[kind], JSON.stringify(value))
    else box[kind].removeItem(KEYS[kind])
  } catch {
    /* حافظه در دسترس نیست — نشست فقط در همین صفحه می‌ماند */
  }
  emit()
}

// نشست مشتری بین تب‌ها هم‌گام بماند
window.addEventListener('storage', (e) => {
  if (e.key === KEYS.user) {
    sessions.user = readSession('user')
    emit()
  }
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
    if (res.status === 401 && as && token) setSession(as, null)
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
export const auth = {
  async adminLogin(username, password) {
    setSession('admin', await api('auth/admin/login', { method: 'POST', body: { username, password } }))
  },
  async adminSetup(body) {
    setSession('admin', await api('auth/admin/setup', { method: 'POST', body }))
  },
  async adminPassword(current, next) {
    setSession('admin', await api('auth/admin/password', { method: 'POST', body: { current, next }, as: 'admin' }))
  },
  async refreshAdmin() {
    if (!sessions.admin) return
    const { admin } = await api('auth/admin/me', { as: 'admin' })
    setSession('admin', { ...sessions.admin, admin })
  },
  adminLogout: () => setSession('admin', null),

  async login(phone, password) {
    setSession('user', await api('auth/login', { method: 'POST', body: { phone, password } }))
  },
  async register(body) {
    setSession('user', await api('auth/register', { method: 'POST', body }))
  },
  async refreshUser() {
    const s = sessions.user
    if (!s) return
    const { user } = await api('me', { as: 'user' })
    setSession('user', { ...sessions.user, user })
  },
  async updateProfile(patch) {
    const { user } = await api('me', { method: 'PATCH', body: patch, as: 'user' })
    setSession('user', { ...sessions.user, user })
    return user
  },
  async userPassword(current, next) {
    setSession('user', await api('me/password', { method: 'POST', body: { current, next }, as: 'user' }))
  },
  logout: () => setSession('user', null),
}
