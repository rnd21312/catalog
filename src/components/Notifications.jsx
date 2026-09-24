import { useCallback, useEffect, useRef, useState } from 'react'
import { api, useSession } from '../lib/api.js'
import { go } from '../lib/nav.js'
import { enablePush, needsInstallForPush, notifPermission, pushActive, pushSupported } from '../lib/pwa.js'
import { Empty, Icon, Img } from './ui.jsx'

/* مرکز اعلان‌ها — مشترک بین مهمان، مشتری و مدیر.
   لحظه‌ای: سرور هر اعلان را با Web Push به همهٔ دستگاه‌های گیرنده (گوشی، تبلت، کامپیوتر)
   می‌فرستد، حتی وقتی اپ یا مرورگر بسته است. اگر اپ باز باشد، سرویس‌ورکر خبر می‌دهد و
   فهرست همان لحظه تازه می‌شود. پشتیبان: هر ۲۰ ثانیه (وقتی صفحه دیده می‌شود) خوانده می‌شود. */

const GUEST_SEEN = 'petnode.notifSeen'
const GUEST_HIDDEN = 'petnode.notifHidden'
function guestHidden() {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(GUEST_HIDDEN)) || {}).filter(([, until]) => until > Date.now())) }
  catch { return {} }
}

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
  const user = useSession('user')?.user?.id
  const admin = useSession('admin')?.admin?.id
  const identity = mode === 'user' ? user : mode === 'admin' ? admin : 'guest'
  const [items, setItems] = useState([])
  const [seen, setSeen] = useState(0)
  const known = useRef(null)
  const revision = useRef(0)

  const load = useCallback(async () => {
    if (!mode || document.hidden) return
    const version = revision.current
    try {
      const r = await api('notifications', { as: mode === 'guest' ? undefined : mode })
      if (version !== revision.current) return
      if (mode === 'guest') {
        const hidden = guestHidden()
        r.items = r.items.filter((n) => !hidden[n.id])
      }
      const s = mode === 'guest' ? Number(localStorage.getItem(GUEST_SEEN)) || 0 : r.seen || 0
      // فقط اعلان‌هایی که از بار قبلی تازه رسیده‌اند اعلان سیستمی می‌گیرند
      if (known.current) r.items.filter((n) => !known.current.has(n.id) && n.createdAt > s).forEach(systemNotify)
      known.current = new Set(r.items.map((n) => n.id))
      setItems(r.items)
      setSeen(s)
    } catch {
      /* آفلاین یا بدون API — مرکز اعلان خالی می‌ماند */
    }
  }, [mode, identity])

  useEffect(() => {
    known.current = null
    revision.current++
    setItems([])
    setSeen(0)
    load()
    const t = setInterval(load, 20000)
    const onVis = () => !document.hidden && load()
    const onPush = () => load()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('petnode:push', onPush)
    window.addEventListener('petnode:notifications', onPush)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('petnode:push', onPush)
      window.removeEventListener('petnode:notifications', onPush)
      revision.current++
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

  const dismiss = async (n) => {
    if (mode === 'guest') localStorage.setItem(GUEST_HIDDEN, JSON.stringify({ ...guestHidden(), [n.id]: n.createdAt + 30 * 86400000 }))
    else await api(`notifications/${n.id}/dismiss`, { method: 'POST', as: mode })
    revision.current++
    setItems((list) => list.filter((item) => item.id !== n.id))
    window.dispatchEvent(new Event('petnode:notifications'))
  }
  const restore = async (n) => {
    if (mode === 'guest') {
      const hidden = guestHidden()
      delete hidden[n.id]
      localStorage.setItem(GUEST_HIDDEN, JSON.stringify(hidden))
    } else await api(`notifications/${n.id}/restore`, { method: 'POST', as: mode })
    window.dispatchEvent(new Event('petnode:notifications'))
    await load()
  }

  const unread = items.filter((n) => n.createdAt > seen).length
  return { items, seen, unread, markSeen, reload: load, mode, dismiss, restore }
}

function SwipeNotification({ n, seen, onLink, onDismiss, busy }) {
  const gesture = useRef(null)
  const moved = useRef(false)
  const [offset, setOffset] = useState(0)
  const t = NOTIF_TYPES[n.type] || NOTIF_TYPES.info
  return (
    <div className="notif-swipe">
      <div className="notif-swipe__hint" aria-hidden="true"><Icon name="trash" size={20} /><span>حذف از اعلان‌های من</span><Icon name="trash" size={20} /></div>
      <article className={`notif notif--${n.type} ${n.createdAt > seen ? 'notif--new' : ''}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={(e) => {
          if (!onDismiss || busy || e.button !== 0 || e.target.closest('button, a')) return
          moved.current = false
          gesture.current = { x: e.clientX, y: e.clientY, horizontal: false }
        }}
        onPointerMove={(e) => {
          const g = gesture.current
          if (!g) return
          const dx = e.clientX - g.x, dy = e.clientY - g.y
          if (!g.horizontal && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { gesture.current = null; return }
          if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
            g.horizontal = true
            moved.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }
          if (g.horizontal) setOffset(Math.max(-160, Math.min(160, dx)))
        }}
        onPointerUp={(e) => {
          const g = gesture.current
          gesture.current = null
          setOffset(0)
          if (g?.horizontal && Math.abs(e.clientX - g.x) >= 85) onDismiss(n)
        }}
        onPointerCancel={() => { gesture.current = null; setOffset(0) }}
        onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false } }}>
        <span className="notif__ic"><Icon name={t.icon} size={17} /></span>
        <div className="notif__body">
          <div className="notif__top"><b>{n.title}</b><span>{fmtWhen(n.createdAt)}</span></div>
          {n.body && <p>{n.body}</p>}
          {n.updatedAt && <small className="muted">ویرایش‌شده · {fmtWhen(n.updatedAt)}</small>}
          {n.image && <Img src={n.image} className="notif__img" />}
          {n.link && onLink && <button className="link-btn" onClick={() => onLink(n.link)}>مشاهده</button>}
        </div>
        {onDismiss && <button className="iconbtn iconbtn--sm" disabled={busy} aria-label={`حذف اعلان ${n.title}`} onClick={() => onDismiss(n)}><Icon name="trash" size={15} /></button>}
      </article>
    </div>
  )
}

export function NotifList({ items, seen, onLink, onDismiss, onRestore }) {
  const [removed, setRemoved] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const act = async (n, undo = false) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await (undo ? onRestore(n) : onDismiss(n))
      setRemoved(undo ? null : n)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return (
    <div className="notifs">
      {onDismiss && <p className="muted notif-help">اعلان‌ها تا ۳۰ روز نگهداری می‌شوند. برای حذف، به چپ یا راست بکشید یا دکمهٔ حذف را بزنید.</p>}
      {error && <p className="field__err" role="alert">{error}</p>}
      {removed && <div className="notif-undo" role="status"><span>اعلان از فهرست شما حذف شد.</span>{onRestore && <button className="link-btn" disabled={busy} onClick={() => act(removed, true)}>بازگردانی</button>}</div>}
      {!items.length && <Empty icon="bell" title="اعلانی نیست" text="اخبار، تخفیف‌ها و وضعیت سفارش‌ها اینجا نمایش داده می‌شود." />}
      {items.map((n) => <SwipeNotification key={n.id} n={n} seen={seen} onLink={onLink} busy={busy} onDismiss={onDismiss ? (item) => act(item) : undefined} />)}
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
          onDismiss={state.dismiss}
          onRestore={state.restore}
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
