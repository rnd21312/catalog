import { useRef } from 'react'
import { toFa } from '../lib/format.js'
import { go } from '../lib/nav.js'
import { activeDiscount, discountPercent, isAvailable } from '../lib/shared.js'
import { Icon, Img, PriceTag } from './ui.jsx'

/* ویترین صفحهٔ اول: دو ریل افقی «ویژه» و «تخفیف‌دار» (بنرها در Banners.jsx).
   اسکرول با scroll-snap خود مرورگر است. */

/** لینک بنر/پاپ‌آپ/اعلان: cat:<id> | product:<id> | /مسیر | https://… */
export function followLink(link, { onCat, onOpen, products }) {
  const l = String(link || '').trim()
  if (!l) return
  if (l.startsWith('cat:')) {
    onCat?.(l.slice(4))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } else if (l.startsWith('product:')) {
    const p = products?.find((x) => x.id === l.slice(8))
    if (p) onOpen?.(p)
  } else if (l.startsWith('/')) go(l)
  else if (/^https?:\/\//.test(l)) window.open(l, '_blank', 'noopener')
}

function Rail({ title, icon, items, settings, cart, onOpen, note }) {
  const track = useRef(null)
  if (!items.length) return null
  const by = (dir) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' })

  return (
    <section className="rail" data-reveal>
      <div className="rail__head">
        <h2 className="display">
          <Icon name={icon} size={16} />
          {title}
        </h2>
        {note && <span className="rail__note">{note}</span>}
        <div className="rail__nav">
          <button className="iconbtn iconbtn--sm" onClick={() => by(1)} aria-label="قبلی">
            <Icon name="chevron" size={14} />
          </button>
          <button className="iconbtn iconbtn--sm" onClick={() => by(-1)} aria-label="بعدی">
            <Icon name="chevron" size={14} style={{ transform: 'scaleX(-1)' }} />
          </button>
        </div>
      </div>
      <div className="rail__track" ref={track}>
        {items.map((p) => {
          const pct = discountPercent(p)
          return (
            <button key={p.id} className="rcard" onClick={() => onOpen(p)}>
              <span className="rcard__tile">
                <Img src={p.image} alt="" />
                {pct > 0 && <span className="badge badge--sale num">٪{toFa(pct)}</span>}
                {cart[p.id] > 0 && (
                  <span className="rcard__in">
                    <Icon name="check" size={12} />
                  </span>
                )}
              </span>
              <span className="rcard__name">{p.name}</span>
              <PriceTag product={p} currency={settings.currency} />
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** «تا ۳ روز دیگر» برای نزدیک‌ترین پایان تخفیف */
function endsIn(items) {
  const ends = items.map((p) => activeDiscount(p)?.until).filter(Boolean)
  if (!ends.length) return ''
  const ms = Math.min(...ends) - Date.now()
  const h = Math.ceil(ms / 3600000)
  return h <= 48 ? `تا ${toFa(h)} ساعت دیگر` : `تا ${toFa(Math.ceil(h / 24))} روز دیگر`
}

export default function Showcase({ catalog, products, cart, onOpen }) {
  const { settings } = catalog
  const featured = products.filter((p) => p.featured && isAvailable(p))
  const sale = products.filter((p) => isAvailable(p) && discountPercent(p) > 0).sort((a, b) => discountPercent(b) - discountPercent(a))

  return (
    <>
      <Rail title="تخفیف‌های ویژه" icon="percent" items={sale} settings={settings} cart={cart} onOpen={onOpen} note={endsIn(sale)} />
      <Rail title="پیشنهاد ما" icon="star" items={featured} settings={settings} cart={cart} onOpen={onOpen} />
    </>
  )
}
