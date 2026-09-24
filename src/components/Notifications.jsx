import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { go } from '../lib/nav.js'
import { enablePush, needsInstallForPush, notifPermission, pushActive, pushSupported } from '../lib/pwa.js'
import { Empty, Icon, Img } from './ui.jsx'

/* مرکز اعلان‌ها — مشترک بین مهمان، مشتری و مدیر.
   لحظه‌ای: سرور هر اعلان را با Web Push به همهٔ دستگاه‌های گیرنده (گوشی، تبلت، کامپیوتر)
   می‌فرستد، حتی وقتی اپ یا مرورگر بسته است. اگر اپ باز باشد، سرویس‌ورکر خبر می‌دهد و
   فهرست همان لحظه تازه می‌شود. پشتیبان: هر ۲۰ ثانیه (وقتی صفحه دیده می‌شود) خوانده می‌شود. */

const GUEST_SEEN = 'petnode.notifSeen'

export const NOTIF_TYPES = {
  news: { label: 'خبر', icon: 'file' },
  promo: { label: 'تبلیغ و تخفیف', icon: 'percent' },
  alert: { label: 'هشدار', icon: 'bell' },
  info: { label: 'اطلاع‌رسانی', icon: 'live' },
  order: { label: 'سفارش', icon: 'bag' },
}

export const fmtWhen = (ts) =>
  new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ts))

function systemNotify(n) {
  // اگر Push روی این دستگاه فعال است، سرویس‌ورکر خودش اعلان را نشان داده — تکراری نشود
  if (!('Notification' in window) || Notification.permission !== 'granted' || pushActive()) return
  const opts = { body: n.body, icon: '/icon-192.png', badge: '/icon-192.png', tag: n.id, dir: 'rtl', lang: 'fa' }
  navigator.serviceWorker?.ready
    .then((r) => r.showNotification(n.title, opts))
    .catch(() => new Notification(n.title, opts))
}

/** mode: 'guest' | 'user' | 'admin' | null (غیرفعال) */
export function useNotifications(mode) {
  const [items, setItems] = useState([])
  const [seen, setSeen] = useState(0)
  const known = useRef(null)

  const load = useCallback(async () => {
    if (!mode || document.hidden) return
    try {
      const r = await api('notifications', { as: mode === 'guest' ? undefined : mode })
      const s = mode === 'guest' ? Number(localStorage.getItem(GUEST_SEEN)) || 0 : r.seen || 0
      // فقط اعلان‌هایی که از بار قبلی تازه رسیده‌اند اعلان سیستمی می‌گیرند
      if (known.current) r.items.filter((n) => !known.current.has(n.id) && n.createdAt > s).forEach(systemNotify)
      known.current = new Set(r.items.map((n) => n.id))
      setItems(r.items)
      setSeen(s)
    } catch {
      /* آفلاین یا بدون API — مرکز اعلان خالی می‌ماند */
    }
  }, [mode])

  useEffect(() => {
    known.current = null
    load()
    const t = setInterval(load, 20000)
    const onVis = () => !document.hidden && load()
    const onPush = () => load()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('petnode:push', onPush)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('petnode:push', onPush)
    }
  }, [load])

  const markSeen = useCallback(async () => {
    const now = Date.now()
    setSeen(now)
    try {
      if (mode === 'guest') localStorage.setItem(GUEST_SEEN, String(now))
      else if (mode) await api('notifications/seen', { method: 'POST', as: mode })
    } catch {}
  }, [mode])

  const unread = items.filter((n) => n.createdAt > seen).length
  return { items, seen, unread, markSeen, reload: load, mode }
}

export function NotifList({ items, seen, onLink }) {
  if (!items.length) return <Empty icon="bell" title="اعلانی نیست" text="اخبار، تخفیف‌ها و وضعیت سفارش‌ها اینجا نمایش داده می‌شود." />
  return (
    <div className="notifs">
      {items.map((n) => {
        const t = NOTIF_TYPES[n.type] || NOTIF_TYPES.info
        return (
          <article key={n.id} className={`notif notif--${n.type} ${n.createdAt > seen ? 'notif--new' : ''}`}>
            <span className="notif__ic">
              <Icon name={t.icon} size={17} />
            </span>
            <div className="notif__body">
              <div className="notif__top">
                <b>{n.title}</b>
                <span>{fmtWhen(n.createdAt)}</span>
              </div>
              {n.body && <p>{n.body}</p>}
              {n.image && <Img src={n.image} className="notif__img" />}
              {n.link && onLink && (
                <button className="link-btn" onClick={() => onLink(n.link)}>
                  مشاهده
                </button>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}

/** نوار فعال‌سازی اعلان — تا وقتی Push روی این دستگاه فعال نشده دیده می‌شود */
export function PushToggle({ onInstall }) {
  const [perm, setPerm] = useState(notifPermission)
  const [on, setOn] = useState(pushActive)
  const [busy, setBusy] = useState(false)

  if (on) return null
  const ios = needsInstallForPush()
  if (!ios && !pushSupported()) return null

  const enable = async () => {
    setBusy(true)
    const r = await enablePush()
    setBusy(false)
    setPerm(notifPermission())
    setOn(r.ok)
  }

  return (
    <div className="bulkbar pushbar" style={{ marginBottom: 12 }}>
      <Icon name="bell" size={18} />
      <p>
        {ios
          ? 'روی آیفون، اعلان فقط وقتی می‌رسد که اپ را به صفحهٔ اصلی اضافه کرده باشید.'
          : perm === 'denied'
            ? 'اعلان برای این سایت مسدود است؛ از تنظیمات مرورگر (آیکون قفل کنار آدرس) اجازه را روشن کنید.'
            : 'وضعیت سفارش و تخفیف‌ها را همان لحظه روی گوشی و کامپیوتر بگیرید — حتی وقتی اپ بسته است.'}
      </p>
      {ios
        ? onInstall && (
            <button className="btn btn--dark btn--sm" onClick={onInstall}>
              راهنمای نصب
            </button>
          )
        : perm !== 'denied' && (
            <button className="btn btn--dark btn--sm" onClick={enable} disabled={busy}>
              {busy ? '…' : 'فعال‌سازی'}
            </button>
          )}
    </div>
  )
}

/** محتوای شیت اعلان‌ها در فروشگاه */
export function NotifSheet({ state, onLink, onInstall }) {
  const { items, seen, markSeen } = state
  const [shownSeen] = useState(seen) // تا «تازه»ها در همین بازدید هایلایت بمانند
  useEffect(() => {
    const t = setTimeout(markSeen, 800)
    return () => clearTimeout(t)
  }, [markSeen])

  return (
    <div className="sheet__scroll">
      <div data-stagger>
        <PushToggle onInstall={onInstall} />
      </div>
      <div data-stagger>
        <NotifList
          items={items}
          seen={shownSeen}
          onLink={(l) =>
            /^https?:\/\//.test(l)
              ? window.open(l, '_blank', 'noopener')
              : l.startsWith('order:')
                ? go(`/account?order=${encodeURIComponent(l.slice(6))}`)
                : l.startsWith('/')
                  ? go(l)
                  : onLink?.(l)
          }
        />
      </div>
    </div>
  )
}
