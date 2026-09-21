import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { CATEGORIES } from '../data/seed.js'
import { price, toFa } from '../lib/format.js'

/* خروجی PDF از طریق چاپ مرورگر گرفته می‌شود، نه کتابخانه‌ای مثل jsPDF.
   دلیلش فارسی است: jsPDF حروف عربی/فارسی را به هم نمی‌چسباند و راست‌به‌چپ
   نمی‌کند، پس متن به‌هم‌ریخته چاپ می‌شود. موتور چاپ مرورگر همان فونت و
   شکل‌دهی صفحه را می‌دهد و کاربر با «ذخیره به‌صورت PDF» فایل را می‌گیرد. */
export default function PrintSheet({ products, settings, title, onDone }) {
  useEffect(() => {
    // یک فریم فرصت می‌دهیم تا چیدمان و تصاویر کش‌شده رندر شوند
    const t = setTimeout(() => {
      window.print()
      onDone()
    }, 400)
    const after = () => onDone()
    window.addEventListener('afterprint', after)
    return () => {
      clearTimeout(t)
      window.removeEventListener('afterprint', after)
    }
  }, [onDone])

  const today = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' }).format(new Date())
  const byCat = CATEGORIES.filter((c) => c.id !== 'all')
    .map((c) => ({ ...c, items: products.filter((p) => p.category === c.id) }))
    .filter((c) => c.items.length)

  return createPortal(
    <div className="print-root" dir="rtl">
      <header className="pr-cover">
        <div>
          <div className="pr-brand">{settings.storeName}</div>
          <div className="pr-tag">{settings.tagline}</div>
        </div>
        <div className="pr-meta">
          <div>{title}</div>
          <div>{today}</div>
          <div>
            <span className="num">{toFa(products.length)}</span> کد کالا
          </div>
        </div>
      </header>

      <p className="pr-note">{settings.note}</p>

      {byCat.map((c) => (
        <section key={c.id} className="pr-sec">
          <h2>{c.label}</h2>
          <div className="pr-grid">
            {c.items.map((p) => (
              <article key={p.id} className="pr-item">
                <div className="pr-thumb">{p.image ? <img src={p.image} alt="" /> : null}</div>
                <div className="pr-name">{p.name}</div>
                <div className="pr-pack">
                  {p.pack}
                  {!p.inStock && <span className="pr-out">ناموجود</span>}
                </div>
                <div className="pr-price">
                  <span className="num">{price(p.price)}</span> {settings.currency}
                  {p.priceUnit ? <span className="pr-unit">{p.priceUnit}</span> : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}

      <footer className="pr-foot">
        <span>
          تماس: <span className="num">{toFa(settings.phone)}</span>
          {settings.whatsapp ? (
            <>
              <span className="sep">·</span>
              واتساپ: <span className="num">{toFa(settings.whatsapp)}</span>
            </>
          ) : null}
        </span>
        <span>{settings.storeName}</span>
      </footer>
    </div>,
    document.body,
  )
}
