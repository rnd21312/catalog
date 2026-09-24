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

/** مقصد لینک اعلان یا دکمهٔ اعلان: cat: | product: | order: | /مسیر | https://… */
export function openNotifLink(l) {
  const link = String(l || '')
  if (/^https?:\/\//.test(link)) return window.open(link, '_blank', 'noopener')
  if (link.startsWith('order:')) return go(`/account?order=${encodeURIComponent(link.slice(6))}`)
  if (link.startsWith('cat:')) return go(`/?cat=${encodeURIComponent(link.slice(4))}`)
  if (link.startsWith('product:')) return go(`/?p=${encodeURIComponent(link.slice(8))}`)
  if (link.startsWith('/')) go(link)
}

/* ---------------- رسانهٔ اعلان ----------------
   فایل ویدیو/صدا مستقیم پخش می‌شود؛ از سرویس‌ها فقط یوتیوب و آپارات در قاب جاسازی
   می‌شوند (همان فهرست سفید سرور) تا هیچ صفحهٔ دلخواهی داخل اپ باز نشود. */
export function mediaOf(url) {
  const u = String(url || '')
  if (!/^https:\/\//.test(u)) return null
  const yt = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/.exec(u)
  if (yt) return { kind: 'embed', src: `https://www.youtube-nocookie.com/embed/${yt[1]}` }
  const ap = /aparat\.com\/(?:v\/|video\/video\/embed\/videohash\/)([\w-]+)/.exec(u)
  if (ap) return { kind: 'embed', src: `https://www.aparat.com/video/video/embed/videohash/${ap[1]}/vt/frame` }
  if (/\.(mp4|webm|mov|m4v)(\?\S*)?$/i.test(u)) return { kind: 'video', src: u }
  if (/\.(mp3|m4a|ogg|oga|wav|aac)(\?\S*)?$/i.test(u)) return { kind: 'audio', src: u }
  return null
}

function NotifMedia({ url, poster }) {
  const m = mediaOf(url)
  if (!m) return null
  if (m.kind === 'video') return <video className="notif__video" src={m.src} poster={poster || undefined} controls playsInline preload="metadata" />
  if (m.kind === 'audio') return <audio className="notif__audio" src={m.src} controls preload="none" />
  return (
    <div className="notif__embed">
      <iframe
        src={m.src}
        title="ویدیوی اعلان"
        loading="lazy"
        allow="fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      />
    </div>
  )
}

/** محتوای یک اعلان — در فهرست کاربر، پنل مدیر و پیش‌نمایش سازندهٔ اعلان یکسان است */
export function NotifContent({ n, onLink }) {
  const actions = (n.actions || []).filter((a) => a?.label && a?.link)
  const media = mediaOf(n.media)
  return (
    <div className="notif__body">
      <div className="notif__top">
        <b>{n.title || 'عنوان اعلان'}</b>
        <span>{fmtWhen(n.createdAt || Date.now())}</span>
      </div>
      {n.body && <p>{n.body}</p>}
      {n.updatedAt && <small className="notif__edited">ویرایش‌شده · {fmtWhen(n.updatedAt)}</small>}
      {/* اگر ویدیو فایل است، تصویر پوستر آن می‌شود و جدا تکرار نمی‌شود */}
      {n.image && media?.kind !== 'video' && <Img src={n.image} alt="" className="notif__img" />}
      {media && <NotifMedia url={n.media} poster={n.image} />}
      {(actions.length > 0 || (n.link && onLink)) && (
        <div className="notif__actions">
          {actions.length
            ? actions.map((a, i) => (
                <button key={i} type="button" className={`notif__action ${i ? '' : 'notif__action--main'}`} onClick={() => onLink?.(a.link)}>
                  {a.label}
                </button>
              ))
            : (
                <button type="button" className="notif__action notif__action--main" onClick={() => onLink(n.link)}>
                  مشاهده
                </button>
              )}
        </div>
      )}
    </div>
  )
}

/** یک اعلان در فهرست شخصی: با کشیدن به چپ یا راست (یا دکمهٔ حذف) پاک می‌شود */
function SwipeNotification({ n, seen, onLink, onDismiss, busy }) {
  const gesture = useRef(null)
  const moved = useRef(false)
  const [offset, setOffset] = useState(0)
  const [leaving, setLeaving] = useState(0) // جهت خروج: -1 | 1
  const t = NOTIF_TYPES[n.type] || NOTIF_TYPES.info

  const fling = (dir) => {
    setLeaving(dir || 1)
    // بعد از انیمیشن خروج، حذف واقعی
    setTimeout(() => onDismiss(n), 220)
  }

  return (
    <div className={`notif-swipe ${leaving ? 'notif-swipe--out' : ''}`}>
      <div className={`notif-swipe__hint ${offset > 0 ? 'is-start' : offset < 0 ? 'is-end' : ''}`} aria-hidden="true">
        <Icon name="trash" size={20} />
        <span>رها کنید تا حذف شود</span>
        <Icon name="trash" size={20} />
      </div>
      <article
        className={`notif notif--${n.type} ${n.createdAt > seen ? 'notif--new' : ''}`}
        style={{
          transform: leaving ? `translateX(${leaving * 110}%)` : `translateX(${offset}px)`,
          opacity: leaving ? 0 : 1 - Math.min(Math.abs(offset) / 320, 0.4),
          transition: gesture.current ? 'none' : undefined,
        }}
        onPointerDown={(e) => {
          if (!onDismiss || busy || e.button !== 0 || e.target.closest('button, a, video, audio, iframe')) return
          moved.current = false
          gesture.current = { x: e.clientX, y: e.clientY, horizontal: false }
        }}
        onPointerMove={(e) => {
          const g = gesture.current
          if (!g) return
          const dx = e.clientX - g.x
          const dy = e.clientY - g.y
          if (!g.horizontal && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
            gesture.current = null
            return
          }
          if (!g.horizontal && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
            g.horizontal = true
            moved.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }
          if (g.horizontal) setOffset(dx)
        }}
        onPointerUp={(e) => {
          const g = gesture.current
          gesture.current = null
          const dx = g?.horizontal ? e.clientX - g.x : 0
          if (Math.abs(dx) >= 90) fling(Math.sign(dx))
          else setOffset(0)
        }}
        onPointerCancel={() => {
          gesture.current = null
          setOffset(0)
        }}
        onClickCapture={(e) => {
          if (moved.current) {
            e.preventDefault()
            e.stopPropagation()
            moved.current = false
          }
        }}
      >
        <span className="notif__ic">
          <Icon name={t.icon} size={17} />
        </span>
        <NotifContent n={n} onLink={onLink} />
        {onDismiss && (
          <button className="iconbtn iconbtn--sm notif__del" disabled={busy} aria-label={`حذف اعلان ${n.title}`} onClick={() => fling(1)}>
            <Icon name="x" size={15} />
          </button>
        )}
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
  // با هر بار باز شدن، فهرست همان لحظه از سرور خوانده می‌شود
  useEffect(() => {
    state.reload?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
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
          onLink={(l) => (onLink && /^(cat|product):/.test(l) ? onLink(l) : openNotifLink(l))}
        />
      </div>
    </div>
  )
}
