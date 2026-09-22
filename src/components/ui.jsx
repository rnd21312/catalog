import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import gsap from 'gsap'
import { FIGMA_ICONS } from './figma-icons.jsx'

/* ---------------------------------------------------------
   آیکون‌ها
   خانه/جست‌وجو/کیف/کاربر/قلب/منو/اسلایدر مستقیماً از assetهای
   صادرشدهٔ فیگما می‌آیند (FIGMA_ICONS). بقیه — که در دیزاین
   وجود ندارند — با همان وزن خط ۱.۷ کشیده شده‌اند تا یکدست بماند.
--------------------------------------------------------- */
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }

const EXTRA = {
  back: <path d="M15 5l-7 7 7 7" {...S} />,
  x: <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" {...S} />,
  plus: <path d="M12 5.5v13M5.5 12h13" {...S} />,
  minus: <path d="M5.5 12h13" {...S} />,
  check: <path d="m5 12.8 4.6 4.6L19 7.4" {...S} />,
  chevron: <path d="m9.5 5 7 7-7 7" {...S} />,
  trash: <><path d="M4 7h16M9.5 7V5.4A1.4 1.4 0 0 1 10.9 4h2.2a1.4 1.4 0 0 1 1.4 1.4V7" {...S} /><path d="m6.6 7 .9 12.1A2 2 0 0 0 9.5 21h5a2 2 0 0 0 2-1.9L17.4 7" {...S} /></>,
  edit: <path d="M4 20h4L19.3 8.7a2.1 2.1 0 0 0-3-3L5 17v3Z" {...S} />,
  up: <path d="m6 14 6-6 6 6" {...S} />,
  down: <path d="m6 10 6 6 6-6" {...S} />,
  gear: <><circle cx="12" cy="12" r="3.1" {...S} /><path d="m12 2.6 1.4 2.4a7.5 7.5 0 0 1 2 .8l2.6-.7 1.9 3.2-1.8 2a7.5 7.5 0 0 1 0 2.2l1.8 2-1.9 3.2-2.6-.7a7.5 7.5 0 0 1-2 .8L12 21.4 10.6 19a7.5 7.5 0 0 1-2-.8l-2.6.7-1.9-3.2 1.8-2a7.5 7.5 0 0 1 0-2.2l-1.8-2 1.9-3.2 2.6.7a7.5 7.5 0 0 1 2-.8L12 2.6Z" {...S} /></>,
  lock: <><rect x="4.5" y="10" width="15" height="10.5" rx="3.2" {...S} /><path d="M8 10V7.6a4 4 0 0 1 8 0V10" {...S} /></>,
  phone: <path d="M6.4 3.5h3l1.5 4-2 1.4a12 12 0 0 0 6.2 6.2l1.4-2 4 1.5v3a3 3 0 0 1-3 3A14.6 14.6 0 0 1 3.4 6.5a3 3 0 0 1 3-3Z" {...S} />,
  chat: <path d="M20.5 11.8c0 4.2-3.8 7.6-8.5 7.6a9.6 9.6 0 0 1-3-.5L4 20.5l1.7-4a7.2 7.2 0 0 1-2.2-5c0-4.2 3.8-7.6 8.5-7.6s8.5 3.4 8.5 7.9Z" {...S} />,
  share: <><path d="M4.2 12v6.4a2 2 0 0 0 2 2h11.6a2 2 0 0 0 2-2V12" {...S} /><path d="M12 15.4V3.6M8.2 7 12 3.4 15.8 7" {...S} /></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="3.2" {...S} /><circle cx="9" cy="10" r="1.6" {...S} /><path d="m4.5 17.6 4.8-4.4 4 3.4 2.6-2.3 3.6 3.3" {...S} /></>,
  save: <><path d="M12 3.6v11M8 11l4 3.6 4-3.6" {...S} /><path d="M4.6 16.4v2a2 2 0 0 0 2 2h10.8a2 2 0 0 0 2-2v-2" {...S} /></>,
  upload: <><path d="M12 20.4v-11M8 13l4-3.6 4 3.6" {...S} /><path d="M4.6 7.6v-2a2 2 0 0 1 2-2h10.8a2 2 0 0 1 2 2v2" {...S} /></>,
  refresh: <><path d="M3.8 12a8.2 8.2 0 0 1 14-5.8l2.4 2.3" {...S} /><path d="M20.2 12a8.2 8.2 0 0 1-14 5.8l-2.4-2.3" {...S} /><path d="M20.5 3.6v5h-5M3.5 20.4v-5h5" {...S} /></>,
  logout: <><path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" {...S} /><path d="M10.5 8 6.5 12l4 4M6.8 12H15" {...S} /></>,
  live: <><circle cx="12" cy="12" r="2.3" {...S} /><path d="M7.9 7.9a5.8 5.8 0 0 0 0 8.2M16.1 7.9a5.8 5.8 0 0 1 0 8.2M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2" {...S} /></>,
  box: <><path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2L12 3Z" {...S} /><path d="M4.2 7.3 12 11.4l7.8-4.1M12 11.4V21" {...S} /></>,
  telegram: <><path d="M21.3 4.6 3.1 11.1c-1 .4-1 1.7 0 2l4.6 1.4 1.7 5.1c.3.8 1.3 1 1.8.3l2.4-3 4.5 3.3c.6.5 1.5.1 1.7-.6L22.9 5.8c.2-.8-.7-1.5-1.6-1.2Z" {...S} /><path d="m7.7 14.5 10.6-8-8.3 9.6" {...S} /></>,
  sms: <><path d="M20.5 11.8c0 3.9-3.8 7.1-8.5 7.1-1 0-2-.2-3-.5L4 20.5l1.7-3.8a6.9 6.9 0 0 1-2.2-4.9C3.5 7.9 7.3 4.7 12 4.7s8.5 3.2 8.5 7.1Z" {...S} /><circle cx="8.6" cy="11.9" r="1.05" fill="currentColor" stroke="none" /><circle cx="12" cy="11.9" r="1.05" fill="currentColor" stroke="none" /><circle cx="15.4" cy="11.9" r="1.05" fill="currentColor" stroke="none" /></>,
  star: <path d="m12 3.9 2.6 5.2 5.8.9-4.2 4.1 1 5.8L12 17.2 6.8 19.9l1-5.8L3.6 10l5.8-.9L12 3.9Z" {...S} />,
}

export function Icon({ name, size = 20, ...rest }) {
  const fig = FIGMA_ICONS[name]
  if (fig) {
    return (
      <svg width={size} height={size} viewBox={fig.vb} fill="none" aria-hidden="true" {...rest}>
        {fig.p}
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      {EXTRA[name] || null}
    </svg>
  )
}

/* --------------------------------------------------------- اسکلتون */
export const SkeletonGrid = ({ count = 6 }) => (
  <div className="grid">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="sk-card">
        <div className="sk sk-tile" />
        <div className="sk" style={{ height: 10, width: '45%' }} />
        <div className="sk" style={{ height: 16, width: '85%' }} />
      </div>
    ))}
  </div>
)

export const SkeletonRows = ({ count = 4 }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="line">
        <div className="sk line__thumb" />
        <div className="line__main">
          <div className="sk" style={{ height: 15, width: '70%' }} />
          <div className="sk" style={{ height: 10, width: '40%', marginTop: 8 }} />
        </div>
      </div>
    ))}
  </>
)

/* قفل اسکرول با شمارنده — دو شیت هم‌زمان یکدیگر را باز نمی‌کنند */
let lockCount = 0
const lockBody = () => {
  if (lockCount++ === 0) document.body.style.overflow = 'hidden'
}
const unlockBody = () => {
  if (--lockCount <= 0) {
    lockCount = 0
    document.body.style.overflow = ''
  }
}

/* --------------------------------------------------------- شیت */
export function Sheet({ open, onClose, title, children }) {
  const scrim = useRef(null)
  const panel = useRef(null)
  const [mounted, setMounted] = useState(open)

  useLayoutEffect(() => {
    if (open) setMounted(true)
  }, [open])

  useLayoutEffect(() => {
    if (!mounted) return
    const el = panel.current
    const sc = scrim.current

    if (open) {
      gsap.set(sc, { opacity: 0 })
      gsap.to(sc, { opacity: 1, duration: 0.26, ease: 'power2.out' })
      // بدون clearProps — transform را پاک می‌کند و CSS شیت را بیرون قاب می‌برد
      const tl = gsap.timeline()
      tl.fromTo(el, { y: '100%' }, { y: 0, duration: 0.46, ease: 'expo.out' })
      const items = el.querySelectorAll('[data-stagger]')
      if (items.length) tl.from(items, { y: 12, opacity: 0, duration: 0.38, stagger: 0.04, ease: 'power3.out' }, 0.1)
      return () => tl.kill()
    }

    const tl = gsap.timeline({ onComplete: () => setMounted(false) })
    tl.to(sc, { opacity: 0, duration: 0.2, ease: 'power2.in' }, 0)
    tl.to(el, { y: '100%', duration: 0.3, ease: 'power3.in' }, 0)
    // اگر تب پنهان شود rAF می‌ایستد و اسکریم روی صفحه می‌ماند
    const bail = setTimeout(() => setMounted(false), 600)
    return () => {
      tl.kill()
      clearTimeout(bail)
    }
  }, [open, mounted])

  useEffect(() => {
    if (!mounted) return
    lockBody()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      unlockBody()
    }
  }, [mounted, onClose])

  if (!mounted) return null

  // پورتال به body: اگر جدی transform داشته باشد (مثلاً <main> با GSAP)
  // برای فرزندان position:fixed تبدیل به containing block می‌شود.
  return createPortal(
    <>
      <div ref={scrim} className="scrim" onClick={onClose} style={open ? undefined : { pointerEvents: 'none' }} />
      <div
        ref={panel}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={open ? undefined : { pointerEvents: 'none' }}
      >
        <div className="sheet__bar">
          <button className="iconbtn" onClick={onClose} aria-label="بستن">
            <Icon name="back" size={20} style={{ transform: 'scaleX(-1)' }} />
          </button>
          <h2 className="display">{title}</h2>
          <span style={{ width: 40 }} />
        </div>
        {children}
      </div>
    </>,
    document.body,
  )
}

/* --------------------------------------------------------- سوییچ */
export const Switch = ({ label, checked, onChange }) => (
  <button type="button" className="switch" onClick={() => onChange(!checked)} aria-pressed={checked}>
    <span>{label}</span>
    <span className={`switch__track ${checked ? 'switch__track--on' : ''}`}>
      <span className="switch__knob" />
    </span>
  </button>
)

/* --------------------------------------------------------- آکاردئون */
export function Accordion({ title, children }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="acc__row" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>{title}</span>
        <span className="acc__sign">{open ? '−' : '+'}</span>
      </button>
      {open && <div className="acc__body">{children}</div>}
    </>
  )
}

/* --------------------------------------------------------- توست */
export function Toast({ message }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    if (!message) return
    gsap.fromTo(ref.current, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.36, ease: 'back.out(1.6)' })
  }, [message])
  if (!message) return null
  return (
    <div ref={ref} className="toast" role="status">
      {message}
    </div>
  )
}

/* --------------------------------------------------------- تصویر */
export function Img({ src, alt = '', className = '', ...rest }) {
  const [ready, setReady] = useState(false)
  // تصویر کش‌شده ممکن است پیش از اتصال onLoad کامل شده باشد
  const attach = useCallback((el) => {
    if (el && el.complete && el.naturalWidth > 0) setReady(true)
  }, [])

  if (!src) {
    return (
      <div
        className={className}
        style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}
      >
        <Icon name="image" size={22} />
      </div>
    )
  }
  return (
    <img
      key={src}
      ref={attach}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`${className} ${ready ? 'is-ready' : ''}`}
      onLoad={() => setReady(true)}
      onError={() => setReady(true)}
      {...rest}
    />
  )
}

/* --------------------------------------------------------- خالی */
export const Empty = ({ icon, title, text }) => (
  <div className="empty">
    <div className="empty__ic">
      <Icon name={icon} size={24} />
    </div>
    <h3 className="display">{title}</h3>
    <p>{text}</p>
  </div>
)

/* --------------------------------------------------------- ظاهرشدن سکشن‌ها
   هر عنصری با data-reveal وقتی وارد دید شد کلاس is-in می‌گیرد و CSS
   ترنزیشن را می‌زند. IntersectionObserver بومی است — نه ScrollTrigger لازم
   دارد نه شنونده scroll. */
export function useReveal(deps = []) {
  useEffect(() => {
    const els = document.querySelectorAll('[data-reveal]:not(.is-in)')
    if (!els.length) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach((el) => el.classList.add('is-in'))
      return
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return
          e.target.classList.add('is-in')
          io.unobserve(e.target)
        }),
      { rootMargin: '0px 0px -6% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
