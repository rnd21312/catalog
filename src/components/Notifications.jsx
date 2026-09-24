import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { go } from '../lib/nav.js'
import { Empty, Icon, Img } from './ui.jsx'

/* مرکز اعلان‌ها — مشترک بین مهمان، مشتری و مدیر.
   اعلان‌ها هر دقیقه (وقتی صفحه دیده می‌شود) خوانده می‌شوند. اگر کاربر اجازه داده باشد،
   اعلانِ تازه به‌صورت اعلان سیستم‌عامل هم نشان داده می‌شود.
   ponytail: Web Push واقعی (اعلان وقتی اپ بسته است) کلید VAPID و سرویس ارسال می‌خواهد؛
   این نسخه فقط وقتی اپ/تب باز است اعلان سیستمی می‌دهد. */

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
  if (!('Notification' in window) || Notification.permission !== 'granted') return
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
    const t = setInterval(load, 60000)
    const onVis = () => !document.hidden && load()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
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

export function PushToggle() {
  const [perm, setPerm] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'))
  if (perm === 'unsupported' || perm === 'granted') return null
  return (
    <div className="bulkbar" style={{ marginBottom: 12 }}>
      <p>
        {perm === 'denied'
          ? 'اعلان مرورگر برای این سایت مسدود است؛ از تنظیمات مرورگر فعالش کنید.'
          : 'اعلان‌های تازه را به‌صورت اعلان گوشی/مرورگر هم دریافت کنید.'}
      </p>
      {perm === 'default' && (
        <button className="btn btn--dark btn--sm" onClick={() => Notification.requestPermission().then(setPerm)}>
          فعال‌سازی
        </button>
      )}
    </div>
  )
}

/** محتوای شیت اعلان‌ها در فروشگاه */
export function NotifSheet({ state }) {
  const { items, seen, markSeen } = state
  const [shownSeen] = useState(seen) // تا «تازه»ها در همین بازدید هایلایت بمانند
  useEffect(() => {
    const t = setTimeout(markSeen, 800)
    return () => clearTimeout(t)
  }, [markSeen])

  return (
    <div className="sheet__scroll">
      <div data-stagger>
        <PushToggle />
      </div>
      <div data-stagger>
        <NotifList
          items={items}
          seen={shownSeen}
          onLink={(l) => (/^https?:\/\//.test(l) ? window.open(l, '_blank', 'noopener') : go(l.startsWith('/') ? l : l.startsWith('order:') ? '/account' : '/'))}
        />
      </div>
    </div>
  )
}
