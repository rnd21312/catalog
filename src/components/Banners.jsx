import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { toFa } from '../lib/format.js'
import { inWindow } from '../lib/shared.js'
import { followLink } from './Showcase.jsx'
import { Icon, Img } from './ui.jsx'

/* بنرها — اندازه و جای نمایش هر کدام از پنل تعیین می‌شود.

   banner = { id, title, subtitle, cta, badge, image, alt, bg, tone: 'dark'|'light', align,
              size:      'hero' | 'strip' | 'card' | 'wide' | 'full',
              placement: 'top' | 'afterRails' | 'grid' | 'bottom' | 'floating',
              gridMode:  'at' | 'every' | 'random',  gridAt (عدد محصول),
              scope:     'home' | 'all' | 'cats',   cats: [id],
              anim:      'rise' | 'zoom' | 'slide' | 'none',
              floatDelay, floatDuration (ثانیه؛ ۰ = تا بستن), floatFreq: 'session' | 'always',
              link, active, from, until }

   بنرهای نسخهٔ قبلی این فیلدها را ندارند و مثل قبل «اسلایدر بزرگ بالای صفحهٔ اول» می‌مانند. */

export const BANNER_SIZES = {
  hero: { label: 'بزرگ (اسلایدر)', hint: 'نسبت ۲:۱', ratio: 2 },
  strip: { label: 'نوار کم‌ارتفاع', hint: 'تمام‌عرض، نسبت ۶:۱', ratio: 6 },
  card: { label: 'هم‌اندازهٔ کارت محصول', hint: 'یک خانه از فهرست', ratio: 170 / 262 },
  wide: { label: 'دو خانه', hint: 'عرض دو کارت محصول', ratio: 340 / 262 },
  full: { label: 'تمام‌صفحه', hint: 'لبه‌به‌لبه و بلند', ratio: 4 / 5 },
}

export const PLACEMENTS = {
  top: 'بالای صفحه',
  afterRails: 'پیش از فهرست محصولات',
  grid: 'بین محصولات',
  bottom: 'پایین فهرست',
  floating: 'شناور با تایمر (بالای نوار پایین)',
}

export const GRID_MODES = { at: 'بعد از محصول شمارهٔ…', every: 'تکرار بعد از هر … محصول', random: 'جای تصادفی در هر بازدید' }
export const SCOPES = { home: 'فقط صفحهٔ اول', all: 'همهٔ صفحه‌ها و دسته‌ها', cats: 'فقط دسته‌های انتخابی' }
export const ANIMS = { rise: 'بالا آمدن', zoom: 'بزرگ شدن', slide: 'سُر خوردن از کنار', none: 'بدون انیمیشن' }

/** مقادیر پیش‌فرض (بنرهای قدیمی) */
export const bannerOf = (b) => ({
  size: 'hero',
  placement: 'top',
  gridMode: 'at',
  gridAt: 4,
  scope: 'home',
  cats: [],
  anim: 'rise',
  tone: 'dark',
  floatDelay: 6,
  floatDuration: 0,
  floatFreq: 'session',
  ...b,
})

/** این بنر در صفحهٔ فعلی (دسته/جست‌وجو) دیده شود؟ */
export function inScope(b, cat, q) {
  if (q) return false // نتیجهٔ جست‌وجو شلوغ نمی‌شود
  if (b.scope === 'all') return true
  if (b.scope === 'cats') return (b.cats || []).includes(cat)
  return cat === 'all'
}

export const liveBanners = (banners, cat, q) => banners.map(bannerOf).filter((b) => inWindow(b) && inScope(b, cat, q))

/* جای تصادفی در هر بار باز شدن صفحه ثابت می‌ماند (نه با هر رندر) */
const seeds = new Map()
const seedOf = (id) => {
  if (!seeds.has(id)) seeds.set(id, Math.random())
  return seeds.get(id)
}

/** فهرست محصولات + بنرهای بین آن‌ها → [{ p } | { b, key }] */
export function withBanners(list, banners) {
  const n = list.length
  const at = new Map()
  const put = (i, b, key = b.id) => {
    const k = Math.max(0, Math.min(n, i))
    at.set(k, [...(at.get(k) || []), { b, key }])
  }
  for (const b of banners) {
    const step = Math.max(1, Math.floor(Number(b.gridAt)) || 4)
    if (b.gridMode === 'every') for (let i = step; i < n; i += step) put(i, b, `${b.id}@${i}`)
    else if (b.gridMode === 'random') put(n < 2 ? n : 1 + Math.floor(seedOf(b.id) * (n - 1)), b)
    else put(Math.floor(Number(b.gridAt)) || 0, b)
  }
  const out = []
  for (let i = 0; i <= n; i++) {
    ;(at.get(i) || []).forEach((x) => out.push(x))
    if (i < n) out.push({ p: list[i] })
  }
  return out
}

/* ---------------------------------------------------------------- یک بنر */
export function BannerView({ b, ctx, className = '', reveal = true, style }) {
  const Tag = b.link ? 'button' : 'div'
  const hasText = b.title || b.subtitle || b.cta || b.badge
  return (
    <Tag
      className={`bn bn--${b.size} bn--${b.tone === 'light' ? 'light' : 'dark'} ${b.image ? 'bn--img' : ''} ${className}`}
      style={{ ...(b.bg ? { '--bn-bg': b.bg } : null), ...style }}
      onClick={b.link ? () => followLink(b.link, ctx) : undefined}
      aria-label={b.link ? b.title || b.alt || 'بنر تبلیغاتی' : undefined}
      {...(reveal && b.anim !== 'none' ? { 'data-reveal': '', 'data-anim': b.anim } : null)}
    >
      {b.image && <Img src={b.image} alt={b.link ? '' : b.alt || b.title || ''} className="bn__img" />}
      {hasText && (
        <span className={`bn__txt ${b.image ? 'bn__txt--over' : ''}`}>
          {b.badge && <span className="bn__badge">{b.badge}</span>}
          {b.title && <b className="display">{b.title}</b>}
          {b.subtitle && <span className="bn__sub">{b.subtitle}</span>}
          {b.cta && (
            <span className="bn__cta">
              {b.cta}
              <Icon name="chevron" size={12} style={{ transform: 'scaleX(-1)' }} />
            </span>
          )}
        </span>
      )}
    </Tag>
  )
}

/* ---------------------------------------------------------------- اسلایدر */
function Slider({ banners, ctx }) {
  const track = useRef(null)
  const [idx, setIdx] = useState(0)
  const hold = useRef(false)

  useEffect(() => {
    if (banners.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => {
      const el = track.current
      if (!el || hold.current || document.hidden) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % banners.length
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    }, 5000)
    return () => clearInterval(t)
  }, [banners.length])

  if (banners.length === 1) return <BannerView b={banners[0]} ctx={ctx} reveal={false} className="bn--solo" />
  const to = (i) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: 'smooth' })

  return (
    <section className="banners" aria-roledescription="carousel" aria-label="بنرها">
      {/* ترک با dir=ltr تا scrollLeft در همهٔ مرورگرها مثبت و ساده بماند */}
      <div
        className="banners__track"
        dir="ltr"
        ref={track}
        onScroll={(e) => setIdx(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onPointerDown={() => (hold.current = true)}
        onPointerUp={() => (hold.current = false)}
        onMouseEnter={() => (hold.current = true)}
        onMouseLeave={() => (hold.current = false)}
        onFocus={() => (hold.current = true)}
        onBlur={() => (hold.current = false)}
      >
        {banners.map((b, i) => (
          <div className="banners__slide" dir="rtl" key={b.id} aria-roledescription="slide" aria-label={`${toFa(i + 1)} از ${toFa(banners.length)}`}>
            <BannerView b={b} ctx={ctx} reveal={false} />
          </div>
        ))}
      </div>
      <div className="banners__dots">
        {banners.map((b, i) => (
          <button key={b.id} className={i === idx ? 'on' : ''} onClick={() => to(i)} aria-label={`بنر ${toFa(i + 1)}`} aria-current={i === idx} />
        ))}
      </div>
    </section>
  )
}

/** بنرهای یک جایگاه ثابت (بالا / پیش از فهرست / پایین) */
export function BannerSlot({ place, banners, ctx }) {
  const here = banners.filter((b) => b.placement === place)
  if (!here.length) return null
  // بنرهای «بزرگ» بالای صفحه با هم یک اسلایدر می‌شوند؛ بقیه زیر هم
  const heroes = place === 'top' ? here.filter((b) => b.size === 'hero') : []
  const rest = here.filter((b) => !heroes.includes(b))
  return (
    <div className={`bnslot bnslot--${place}`}>
      {heroes.length > 0 && <Slider banners={heroes} ctx={ctx} />}
      {rest.map((b) => (
        <BannerView key={b.id} b={b} ctx={ctx} />
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- شناور */
const FLOAT_SEEN = 'petnode.float.'

function floatDue(b) {
  if (b.floatFreq === 'always') return true
  try {
    return !sessionStorage.getItem(FLOAT_SEEN + b.id)
  } catch {
    return true
  }
}

/** بنر شناور: چند ثانیه بعد از ورود با انیمیشن بالای داک می‌آید و (اختیاری) خودش می‌رود */
export function FloatingBanner({ banners, cat, q, ctx }) {
  const [show, setShow] = useState(null)
  const [left, setLeft] = useState(0)
  const box = useRef(null)
  const pick = liveBanners(banners, cat, q).find((b) => b.placement === 'floating' && floatDue(b))
  const pickId = pick?.id

  useEffect(() => {
    if (!pick || show) return
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(FLOAT_SEEN + pick.id, '1')
      } catch {}
      setShow(pick)
    }, Math.max(0, Number(pick.floatDelay) || 0) * 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickId, show])

  // بسته شدن خودکار با نوار پیشرفت
  useEffect(() => {
    const total = Number(show?.floatDuration) || 0
    if (!total) return
    setLeft(total)
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [show])
  useEffect(() => {
    if (show && Number(show.floatDuration) && left === 0) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  useLayoutEffect(() => {
    if (!show || !box.current) return
    const from =
      show.anim === 'zoom' ? { scale: 0.85, opacity: 0 } : show.anim === 'slide' ? { x: 60, opacity: 0 } : show.anim === 'none' ? { opacity: 1 } : { y: 90, opacity: 0 }
    gsap.fromTo(box.current, from, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(1.5)' })
  }, [show])

  function close() {
    if (!box.current) return setShow(null)
    gsap.to(box.current, { y: 70, opacity: 0, duration: 0.28, ease: 'power2.in', onComplete: () => setShow(null) })
    // اگر تب پنهان باشد rAF می‌ایستد و انیمیشن تمام نمی‌شود
    setTimeout(() => setShow(null), 450)
  }

  if (!show) return null
  const total = Number(show.floatDuration) || 0

  return (
    <div className="bnfloat" ref={box} role="complementary" aria-label={show.title || 'پیشنهاد ویژه'}>
      <BannerView
        b={{ ...show, size: show.image && !show.title ? 'strip' : 'float' }}
        ctx={{
          ...ctx,
          onOpen: (p) => (close(), ctx.onOpen?.(p)),
          onCat: (c) => (close(), ctx.onCat?.(c)),
        }}
        reveal={false}
      />
      <button className="bnfloat__close" onClick={close} aria-label="بستن">
        {total > 0 ? <span className="num">{toFa(left)}</span> : <Icon name="x" size={14} />}
      </button>
      {total > 0 && <span className="bnfloat__bar" style={{ animationDuration: `${total}s` }} />}
    </div>
  )
}
