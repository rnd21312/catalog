import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { CATEGORIES } from '../data/seed.js'
import { price, toFa } from '../lib/format.js'

/* برگهٔ A4 کاتالوگ → فایل PDF دانلودی.
   چرا رستر و نه متن برداری: کتابخانه‌های PDF جاوااسکریپتی حروف فارسی را
   به‌هم نمی‌چسبانند و راست‌به‌چپ نمی‌کنند. اینجا خود مرورگر صفحه را
   می‌چیند و شکل‌دهی درست فارسی را می‌دهد، بعد همان تصویر داخل PDF می‌نشیند.

   ponytail: برش صفحه‌ها با آفست ثابت است، پس ممکن است یک ردیف محصول بین
   دو صفحه نصف شود. اگر مهم شد، به‌جای یک canvas بلند، هر سکشن را جدا
   رستر کنید و صفحه‌بندی را خودتان بچینید. */

const A4 = { w: 595.28, h: 841.89 } // پوینت

const imagesReady = (node) =>
  Promise.all(
    [...node.querySelectorAll('img')].map((img) =>
      img.complete && img.naturalWidth > 0
        ? null
        : new Promise((r) => {
            img.onload = r
            img.onerror = r
          }),
    ),
  )

export default function PrintSheet({ products, settings, title, onDone, toast }) {
  const root = useRef(null)

  useEffect(() => {
    let dead = false

    ;(async () => {
      try {
        toast?.('در حال ساخت فایل PDF…')
        // setTimeout و نه requestAnimationFrame: اگر تب در پس‌زمینه باشد
        // rAF متوقف می‌شود و ساخت PDF برای همیشه معلق می‌ماند.
        await new Promise((r) => setTimeout(r, 120))
        // تصویر خراب یا کند نباید کل کار را قفل کند
        await Promise.race([imagesReady(root.current), new Promise((r) => setTimeout(r, 5000))])
        if (dead) return

        // فقط وقتی کاربر PDF می‌خواهد بارگذاری می‌شوند — از باندل اصلی بیرون‌اند
        const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
          import('html2canvas'),
          import('jspdf'),
        ])
        if (dead) return

        const canvas = await html2canvas(root.current, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
        })
        if (dead) return

        const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
        const imgH = (canvas.height * A4.w) / canvas.width
        const img = canvas.toDataURL('image/jpeg', 0.92)

        pdf.addImage(img, 'JPEG', 0, 0, A4.w, imgH)
        let rest = imgH - A4.h
        let offset = 0
        while (rest > 1) {
          offset -= A4.h
          pdf.addPage()
          pdf.addImage(img, 'JPEG', 0, offset, A4.w, imgH)
          rest -= A4.h
        }

        const stamp = new Date().toISOString().slice(0, 10)
        pdf.save(`${settings.storeName || 'catalog'}-${stamp}.pdf`)
        toast?.('فایل PDF دانلود شد')
      } catch (e) {
        console.warn('ساخت PDF ناموفق بود', e)
        toast?.('ساخت PDF ناموفق بود')
      } finally {
        if (!dead) onDone()
      }
    })()

    return () => {
      dead = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const today = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' }).format(new Date())
  const byCat = CATEGORIES.filter((c) => c.id !== 'all')
    .map((c) => ({ ...c, items: products.filter((p) => p.category === c.id) }))
    .filter((c) => c.items.length)

  return createPortal(
    <div className="print-root" dir="rtl" ref={root}>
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
