import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { CATEGORIES } from '../data/seed.js'
import { toFa } from '../lib/format.js'
import { Icon } from './ui.jsx'

/* داک جزیره‌ای پایین صفحه — جای تب‌بار را گرفته.
   سه کنترل کاتالوگ: جست‌وجو، دسته‌بندی، خروجی PDF.
   دکمهٔ وسط دسته‌بندی‌هاست: ردیف چیپ‌ها (dock-cats) فقط با زدن آن باز می‌شود. */
export default function Dock({
  searchOpen,
  onSearchOpen,
  onSearchClose,
  q,
  onQ,
  cat,
  onCat,
  counts,
  onPrint,
  printDisabled,
}) {
  const bar = useRef(null)
  const input = useRef(null)
  const cats = useRef(null)
  const [catsOpen, setCatsOpen] = useState(false)

  useLayoutEffect(() => {
    gsap.fromTo(bar.current, { scale: 0.96, opacity: 0.6 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'expo.out' })
  }, [searchOpen])

  useLayoutEffect(() => {
    if (!catsOpen || !cats.current) return
    const chips = cats.current.querySelectorAll('.chip')
    const tl = gsap.timeline()
    tl.fromTo(cats.current, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'expo.out' })
    tl.from(chips, { y: 8, opacity: 0, duration: 0.28, stagger: 0.03, ease: 'power3.out', clearProps: 'all' }, 0.05)
    return () => tl.kill()
  }, [catsOpen])

  useEffect(() => {
    if (searchOpen) input.current?.focus()
  }, [searchOpen])

  // باز کردن جست‌وجو ردیف دسته‌ها را می‌بندد تا داک شلوغ نشود
  useEffect(() => {
    if (searchOpen) setCatsOpen(false)
  }, [searchOpen])

  const active = CATEGORIES.find((c) => c.id === cat)

  return (
    <div className="dock-wrap">
      {catsOpen && !searchOpen && (
        <div className="dock-cats" ref={cats} role="group" aria-label="دسته‌بندی‌ها">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              className={`chip ${cat === c.id ? 'chip--on' : ''}`}
              onClick={() => {
                onCat(c.id)
                setCatsOpen(false)
              }}
            >
              {c.label}
              {counts[c.id] ? <span className="chip__n num">{toFa(counts[c.id])}</span> : null}
            </button>
          ))}
        </div>
      )}

      <div className="dock" ref={bar}>
        {searchOpen ? (
          <>
            <Icon name="search" size={18} style={{ flex: 'none', marginInlineStart: 6 }} />
            <input
              ref={input}
              className="dock__input"
              value={q}
              onChange={(e) => onQ(e.target.value)}
              placeholder="نام محصول را بنویسید…"
              inputMode="search"
              aria-label="جست‌وجو"
              onKeyDown={(e) => e.key === 'Escape' && onSearchClose()}
            />
            <button
              className="dock__btn dock__btn--solid"
              onClick={onSearchClose}
              aria-label="بستن جست‌وجو"
            >
              <Icon name="x" size={17} />
            </button>
          </>
        ) : (
          <>
            <button className="dock__btn" onClick={onSearchOpen} aria-label="جست‌وجو">
              <Icon name="search" size={19} />
              <span>جست‌وجو</span>
            </button>

            <span className="dock__sep" />

            <button
              className={`dock__cat ${catsOpen ? 'dock__cat--on' : ''}`}
              onClick={() => setCatsOpen((o) => !o)}
              aria-expanded={catsOpen}
              aria-label="دسته‌بندی‌ها"
            >
              <span className="dock__catlabel">{active?.label}</span>
              <span className="dock__catcount num">
                {toFa(counts[cat] || 0)} محصول
                <Icon name="chevron" size={11} className="dock__caret" />
              </span>
            </button>

            <span className="dock__sep" />

            <button
              className="dock__btn"
              onClick={onPrint}
              disabled={printDisabled}
              aria-label="گرفتن خروجی PDF از کاتالوگ"
            >
              <Icon name="save" size={19} />
              <span>PDF</span>
            </button>
          </>
        )}
      </div>
    </div>
  )
}
