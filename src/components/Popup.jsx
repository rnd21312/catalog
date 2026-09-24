import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { inWindow } from '../lib/shared.js'
import { useCatalog } from '../lib/store.js'
import { toFa } from '../lib/format.js'
import { followLink } from './Showcase.jsx'
import { Icon } from './ui.jsx'

/* پاپ‌آپ تبلیغاتی تصویری — همه‌چیزش از پنل مدیریت:
   popup = { id, image, link, alt, active, from, until,
             trigger: 'delay'|'scroll', delay (ثانیه), scrollPct,
             duration (ثانیهٔ بسته‌شدن خودکار؛ ۰ = دستی),
             frequency: 'always'|'session'|'daily'|'once',
             audience: 'all'|'guests'|'users',
             layout: 'center'|'sheet'|'full'|'corner' }
   در هر بار بازشدن صفحه حداکثر یک پاپ‌آپ (اولین واجد شرایط در ترتیب پنل) نشان داده می‌شود. */

const SEEN = 'petnode.popup.'
const shownThisLoad = new Set()

function due(p) {
  if (shownThisLoad.size) return false
  const f = p.frequency || 'session'
  try {
    if (f === 'session') return !sessionStorage.getItem(SEEN + p.id)
    const last = Number(localStorage.getItem(SEEN + p.id)) || 0
    if (f === 'once') return !last
    if (f === 'daily') return Date.now() - last > 24 * 3600 * 1000
  } catch {
    /* حافظه در دسترس نیست — مثل «هر بار» رفتار می‌شود */
  }
  return true
}

function markSeen(p) {
  shownThisLoad.add(p.id)
  try {
    sessionStorage.setItem(SEEN + p.id, '1')
    localStorage.setItem(SEEN + p.id, String(Date.now()))
  } catch {}
}

export default function Popup({ popups, loggedIn, onOpen, onCat }) {
  const { products } = useCatalog()
  const [show, setShow] = useState(null)
  const [left, setLeft] = useState(0)
  const box = useRef(null)

  const pick = popups.find(
    (p) =>
      p.image &&
      inWindow(p) &&
      (p.audience === 'guests' ? !loggedIn : p.audience === 'users' ? loggedIn : true) &&
      due(p),
  )

  /* شرط نمایش: تأخیر زمانی یا درصد اسکرول */
  useEffect(() => {
    if (!pick || show) return
    const open = () => {
      markSeen(pick)
      setShow(pick)
    }
    if (pick.trigger === 'scroll') {
      const need = Math.min(100, Math.max(1, Number(pick.scrollPct) || 40)) / 100
      const onScroll = () => {
        const max = document.documentElement.scrollHeight - innerHeight
        if (max <= 0 || scrollY / max >= need) open()
      }
      addEventListener('scroll', onScroll, { passive: true })
      return () => removeEventListener('scroll', onScroll)
    }
    const t = setTimeout(open, Math.max(0, Number(pick.delay) || 0) * 1000)
    return () => clearTimeout(t)
  }, [pick, show])

  /* مدت نمایش: بستن خودکار با شمارش معکوس */
  useEffect(() => {
    if (!show) return
    const total = Number(show.duration) || 0
    if (!total) return
    setLeft(total)
    const t = setInterval(() => setLeft((s) => (s <= 1 ? (clearInterval(t), 0) : s - 1)), 1000)
    return () => clearInterval(t)
  }, [show])

  useEffect(() => {
    if (show && Number(show.duration) && left === 0) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  useLayoutEffect(() => {
    if (!show || !box.current) return
    const from = show.layout === 'sheet' ? { y: 60, opacity: 0 } : show.layout === 'corner' ? { x: -30, opacity: 0 } : { scale: 0.9, opacity: 0 }
    gsap.fromTo(box.current, from, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(1.4)' })
  }, [show])

  useEffect(() => {
    if (!show) return
    const onKey = (e) => e.key === 'Escape' && close()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  function close() {
    if (!box.current) return setShow(null)
    gsap.to(box.current, { opacity: 0, scale: 0.96, duration: 0.2, onComplete: () => setShow(null) })
    // اگر تب پنهان باشد rAF می‌ایستد و پاپ‌آپ نیمه‌شفاف روی صفحه می‌ماند
    setTimeout(() => setShow(null), 400)
  }

  if (!show) return null
  const layout = show.layout || 'center'

  return (
    <div className={`popup popup--${layout}`} role="dialog" aria-modal={layout !== 'corner'} aria-label={show.alt || 'پیشنهاد ویژه'}>
      {layout !== 'corner' && <div className="popup__scrim" onClick={close} />}
      <div className="popup__box" ref={box}>
        <button
          className="popup__img"
          onClick={() => {
            if (!show.link) return
            followLink(show.link, { products, onOpen, onCat })
            close()
          }}
          style={{ cursor: show.link ? 'pointer' : 'default' }}
        >
          <img src={show.image} alt={show.alt || ''} />
        </button>
        <button className="popup__close" onClick={close} aria-label="بستن">
          {left > 0 ? <span className="num">{toFa(left)}</span> : <Icon name="x" size={16} />}
        </button>
      </div>
    </div>
  )
}
