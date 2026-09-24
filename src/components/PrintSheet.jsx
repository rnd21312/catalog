import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { price, toFa } from '../lib/format.js'
import { discountPercent, finalPrice, isAvailable, stockOf } from '../lib/shared.js'

/* کاتالوگ PDF — صفحه‌بندی قطعی، نه برش یک تصویر بلند.
   هر صفحهٔ A4 جدا در DOM چیده می‌شود (اندازهٔ ثابت ۷۹۴×۱۱۲۳)، پس هیچ کارتی
   بین دو صفحه نصف نمی‌شود؛ هر دسته از صفحهٔ تازه شروع می‌شود و جدول قیمت
   سرستونش را در هر صفحه تکرار می‌کند. بعد هر صفحه جدا رستر می‌شود.

   چرا رستر و نه متن برداری: کتابخانه‌های PDF جاوااسکریپتی حروف فارسی را به‌هم
   نمی‌چسبانند و راست‌به‌چپ نمی‌کنند؛ مرورگر شکل‌دهی درست را می‌دهد.
   تعاملی: فهرست مطالب به صفحهٔ هر دسته می‌پرد، و هر محصول، شماره‌ها و شبکه‌های
   اجتماعی لینک واقعی PDF دارند (روی متن رستر، ناحیهٔ لینک جدا گذاشته می‌شود).

   رنگ‌ها هگز ثابت‌اند: html2canvas توابع رنگ مدرن (color-mix) را نمی‌فهمد،
   object-fit را هم نه — برای همین تصویرها background-image با contain هستند. */

const PAGE = { w: 794, h: 1123 }
const A4 = { w: 595.28, h: 841.89 } // پوینت
const PER_PAGE = 9 // ۳ × ۳ کارت
const ROWS_PER_PAGE = 30 // ردیف‌های جدول قیمت

/** hex + سفید با نسبت t → hex (جایگزین color-mix برای html2canvas) */
const tint = (hex, t) => {
  const n = parseInt(String(hex || '#e85887').replace('#', ''), 16)
  const mix = (c) => Math.round(c + (255 - c) * t)
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('')
}

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))

/** نقشهٔ صفحه‌ها — همه‌چیز قبل از رندر معلوم است، پس فهرست مطالب شمارهٔ صفحهٔ درست دارد */
function plan(products, categories) {
  const known = new Set(categories.map((c) => c.id))
  const cats = [
    ...categories.map((c) => ({ ...c, items: products.filter((p) => p.category === c.id) })),
    { id: '_other', label: 'سایر', items: products.filter((p) => !known.has(p.category)) },
  ].filter((c) => c.items.length)

  const pages = [{ kind: 'cover' }]
  const toc = []
  for (const c of cats) {
    toc.push({ label: c.label, count: c.items.length, page: pages.length })
    chunk(c.items, PER_PAGE).forEach((items, i, all) => pages.push({ kind: 'grid', cat: c, items, part: i + 1, parts: all.length }))
  }

  // جدول قیمت: سرتیتر دسته هرگز تنها در پایین صفحه نمی‌ماند
  const rows = []
  cats.forEach((c) => {
    rows.push({ head: c })
    c.items.forEach((p) => rows.push({ p }))
  })
  const listStart = pages.length
  let cur = []
  rows.forEach((r, i) => {
    const room = ROWS_PER_PAGE - cur.length
    if (room === 0 || (r.head && room < 2)) {
      pages.push({ kind: 'list', rows: cur })
      cur = []
    }
    cur.push(r)
    if (i === rows.length - 1) pages.push({ kind: 'list', rows: cur })
  })
  toc.push({ label: 'فهرست قیمت‌ها', count: products.length, page: listStart, list: true })
  return { pages, toc, cats }
}

const imagesReady = (node) =>
  Promise.all(
    [...node.querySelectorAll('img')].map((img) =>
      img.complete
        ? null
        : new Promise((r) => {
            img.onload = r
            img.onerror = r
          }),
    ),
  )

/** پیش‌بارگذاری تصویرهای پس‌زمینه تا html2canvas جای خالی رستر نکند */
const preload = (urls) =>
  Promise.all(
    [...new Set(urls.filter(Boolean))].map(
      (u) =>
        new Promise((r) => {
          const i = new Image()
          i.onload = r
          i.onerror = r
          i.src = u
        }),
    ),
  )

function Foot({ settings, n, total }) {
  return (
    <footer className="pdf-foot">
      <span>{settings.storeName}</span>
      <span className="num">
        صفحهٔ {toFa(n)} از {toFa(total)}
        {n > 1 && (
          <span className="pdf-foot__toc" data-goto={0}>
            {' '}
            · ↑ فهرست مطالب
          </span>
        )}
      </span>
      <span className="num" data-href={settings.phone ? `tel:${settings.phone}` : undefined}>
        {toFa(settings.phone || '')}
      </span>
    </footer>
  )
}

function Cover({ settings, toc, count, title, site, catCount }) {
  const today = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' }).format(new Date())
  const year = new Intl.DateTimeFormat('fa-IR', { year: 'numeric' }).format(new Date())
  const tg = String(settings.telegram || '').replace(/^@/, '')
  const ig = String(settings.instagram || '').replace(/^@/, '')
  const wa = String(settings.whatsapp || '').replace(/[^\d]/g, '')
  const contacts = [
    settings.phone && { k: 'تلفن', v: toFa(settings.phone), href: `tel:${settings.phone}` },
    wa && { k: 'واتساپ', v: toFa(settings.whatsapp), href: `https://wa.me/${wa}` },
    tg && { k: 'تلگرام', v: `@${tg}`, href: `https://t.me/${tg}` },
    ig && { k: 'اینستاگرام', v: `@${ig}`, href: `https://instagram.com/${ig}` },
    site && { k: 'سفارش آنلاین', v: site.replace(/^https?:\/\//, ''), href: site },
  ].filter(Boolean)

  return (
    <div className="pdf-cover">
      <div className="pdf-cover__band">
        <div className="pdf-cover__brand">
          {settings.logo ? <img src={settings.logo} alt="" /> : <b>{settings.storeName}</b>}
          <span>{settings.tagline}</span>
        </div>
        <div className="pdf-cover__title">
          <small>کاتالوگ محصولات</small>
          <h1>{title || 'همهٔ محصولات'}</h1>
          <span className="num">
            {year} · {toFa(count)} کالا · {toFa(catCount)} دسته
          </span>
        </div>
      </div>

      <section className="pdf-about">
        <h2>دربارهٔ این کاتالوگ</h2>
        <p>{settings.pdfIntro}</p>
        <ul>
          <li>{settings.note}</li>
          <li>
            قیمت‌ها به {settings.currency} و مربوط به تاریخ <span className="num">{today}</span> است.
          </li>
          <li>روی نام هر محصول بزنید تا صفحهٔ سفارش آنلاینش باز شود.</li>
        </ul>
      </section>

      <div className="pdf-cover__cols">
        <section className="pdf-toc">
          <h2>فهرست مطالب</h2>
          {toc.map((t) => (
            <div key={t.label} className={`pdf-toc__row ${t.list ? 'pdf-toc__row--list' : ''}`} data-goto={t.page}>
              <span>{t.label}</span>
              <i />
              <span className="num">
                {toFa(t.count)} کالا · ص {toFa(t.page + 1)}
              </span>
            </div>
          ))}
        </section>

        <section className="pdf-contact">
          <h2>راه‌های سفارش</h2>
          {contacts.map((c) => (
            <div key={c.k} className="pdf-contact__row" data-href={c.href}>
              <small>{c.k}</small>
              <b className="num" dir="ltr">
                {c.v}
              </b>
            </div>
          ))}
          <img className="pdf-qr" src="/qr.svg" alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
        </section>
      </div>
    </div>
  )
}

function GridPage({ page, settings, site }) {
  const { cat, items, part, parts } = page
  return (
    <>
      <header className="pdf-head">
        <div>
          <small>دسته‌بندی</small>
          <h2>{cat.label}</h2>
        </div>
        <span className="num">
          {toFa(cat.items.length)} کالا{parts > 1 ? ` · بخش ${toFa(part)} از ${toFa(parts)}` : ''}
        </span>
      </header>
      <div className="pdf-grid">
        {items.map((p) => {
          const f = finalPrice(p)
          const pct = discountPercent(p)
          const ok = isAvailable(p)
          const stock = stockOf(p)
          return (
            <article key={p.id} className={`pdf-card ${ok ? '' : 'pdf-card--out'}`} data-href={`${site}/?p=${encodeURIComponent(p.id)}`}>
              <div className="pdf-card__img" style={p.image ? { backgroundImage: `url("${p.image}")` } : undefined}>
                {pct > 0 && <span className="pdf-badge num">٪{toFa(pct)}</span>}
                {!ok && <span className="pdf-badge pdf-badge--out">ناموجود</span>}
              </div>
              <h3>{p.name}</h3>
              <div className="pdf-card__pack">
                {p.pack}
                {ok && stock !== null && <span className="num"> · موجودی {toFa(stock)}</span>}
              </div>
              <p className="pdf-card__desc">{p.description}</p>
              <div className="pdf-card__price">
                <div>
                  {pct > 0 && <s className="num">{price(p.price)}</s>}
                  <b className="num">{price(f)}</b> <small>{settings.currency}</small>
                </div>
                {p.priceUnit && <span>{p.priceUnit}</span>}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

function ListPage({ page, settings, first, pageOf }) {
  return (
    <>
      <header className="pdf-head">
        <div>
          <small>{first ? 'فهرست کامل' : 'ادامهٔ فهرست'}</small>
          <h2>فهرست قیمت‌ها</h2>
        </div>
        <span>قیمت‌ها به {settings.currency}</span>
      </header>
      <table className="pdf-table">
        <thead>
          <tr>
            <th style={{ width: '38%' }}>نام کالا</th>
            <th>بسته‌بندی</th>
            <th>قیمت برای</th>
            <th>تخفیف</th>
            <th>قیمت</th>
            <th>وضعیت</th>
          </tr>
        </thead>
        <tbody>
          {page.rows.map((r, i) =>
            r.head ? (
              <tr key={`h${r.head.id}`} className="pdf-table__cat">
                <td colSpan={6} data-goto={pageOf.get(`c:${r.head.id}`)}>
                  {r.head.label} <span className="num">({toFa(r.head.items.length)})</span>
                </td>
              </tr>
            ) : (
              <tr key={r.p.id} className={i % 2 ? 'z' : ''}>
                {/* نام کالا → صفحهٔ همان کالا (با تصویر) داخل همین PDF */}
                <td data-goto={pageOf.get(r.p.id)}>{r.p.name}</td>
                <td>{r.p.pack}</td>
                <td>{r.p.priceUnit}</td>
                <td className="num">{discountPercent(r.p) ? `٪${toFa(discountPercent(r.p))}` : '—'}</td>
                <td className="num b">{price(finalPrice(r.p))}</td>
                <td className={isAvailable(r.p) ? 'ok' : 'bad'}>{isAvailable(r.p) ? 'موجود' : 'ناموجود'}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </>
  )
}

/* لینک‌ها و بوکمارک‌های PDF را خودمان می‌نویسیم، نه با pdf.link / outline پیش‌فرض jsPDF:
   - jsPDF لینک داخلی را با /Dest می‌سازد که خیلی از نمایشگرهای موبایل نادیده‌اش
     می‌گیرند؛ اینجا اکشن استاندارد /GoTo با /Fit است که همه‌جا کار می‌کند.
   - عنوان بوکمارک‌های jsPDF لاتین-۱ نوشته می‌شود و فارسی خراب می‌شد؛ اینجا UTF-16BE (hex). */
const n2 = (x) => Number(x).toFixed(2)
const pdfStr = (s) => '(' + encodeURI(String(s)).replace(/%25/g, '%').replace(/[\\()]/g, (c) => '\\' + c) + ')'
const utf16hex = (s) => {
  let h = 'FEFF'
  for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()
  return `<${h}>`
}

function wireLinks(pdf, links) {
  pdf.internal.events.subscribe('putPage', ({ pageNumber }) => {
    const list = links.get(pageNumber)
    if (!list?.length) return
    const annots = list.map(({ rect: [x, y, w, h], goto, url }) => {
      // مختصات PDF از پایین صفحه است
      const r = `/Rect [${n2(x)} ${n2(A4.h - y - h)} ${n2(x + w)} ${n2(A4.h - y)}]`
      const action = goto
        ? `/A << /S /GoTo /D [${pdf.internal.getPageInfo(goto).objId} 0 R /Fit] >>`
        : `/A << /S /URI /URI ${pdfStr(url)} >>`
      return `<< /Type /Annot /Subtype /Link ${r} /Border [0 0 0] ${action} >>`
    })
    pdf.internal.write(`/Annots [${annots.join(' ')}]`)
  })
  pdf.outline.makeString = utf16hex
  // پنل بوکمارک‌ها در نمایشگرهای دسکتاپ از اول باز باشد
  pdf.internal.events.subscribe('putCatalog', () => pdf.internal.write('/PageMode /UseOutlines'))
}

export default function PrintSheet({ products, catalog, title, onDone, toast }) {
  const { settings, categories } = catalog
  const root = useRef(null)
  const site = location.origin
  const { pages, toc, cats } = plan(products, categories)

  // شمارهٔ صفحهٔ (صفرمبنا) هر دسته و هر کالا — برای لینک‌های داخلی و بوکمارک
  const pageOf = new Map()
  pages.forEach((pg, i) => {
    if (pg.kind !== 'grid') return
    if (!pageOf.has(`c:${pg.cat.id}`)) pageOf.set(`c:${pg.cat.id}`, i)
    pg.items.forEach((p) => pageOf.set(p.id, i))
  })

  useEffect(() => {
    let dead = false

    ;(async () => {
      try {
        toast?.('در حال آماده‌سازی PDF…')
        // setTimeout و نه requestAnimationFrame: اگر تب در پس‌زمینه باشد rAF متوقف می‌شود
        await new Promise((r) => setTimeout(r, 120))
        await Promise.race([
          Promise.all([document.fonts?.ready, imagesReady(root.current), preload(products.map((p) => p.image))]),
          new Promise((r) => setTimeout(r, 6000)), // تصویر کند نباید کل کار را قفل کند
        ])
        if (dead) return

        // فقط وقتی کاربر PDF می‌خواهد بارگذاری می‌شوند — از باندل اصلی بیرون‌اند
        const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
        if (dead) return

        const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
        pdf.setProperties({ title: `${settings.storeName} — کاتالوگ`, creator: settings.storeName })
        const k = A4.w / PAGE.w // px → pt
        const els = [...root.current.querySelectorAll('.pdf-page')]
        const links = new Map() // شمارهٔ صفحه (یک‌مبنا) → ناحیه‌های کلیک‌پذیر
        wireLinks(pdf, links)

        for (let i = 0; i < els.length; i++) {
          if (dead) return
          if (i && i % 3 === 0) toast?.(`ساخت صفحهٔ ${toFa(i + 1)} از ${toFa(els.length)}…`)
          const el = els[i]
          const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false })
          if (i) pdf.addPage()
          pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, A4.w, A4.h, undefined, 'FAST')

          // ناحیه‌های کلیک‌پذیر روی همان جای متن
          const box = el.getBoundingClientRect()
          const here = []
          el.querySelectorAll('[data-href],[data-goto]').forEach((a) => {
            const r = a.getBoundingClientRect()
            if (!r.width || !r.height) return
            const rect = [(r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k]
            if (a.dataset.goto !== undefined && a.dataset.goto !== '') {
              const to = Number(a.dataset.goto) + 1
              if (to >= 1 && to <= els.length && to !== i + 1) here.push({ rect, goto: to })
            } else if (a.dataset.href) here.push({ rect, url: a.dataset.href })
          })
          links.set(i + 1, here)
        }

        // بوکمارک‌ها: جلد، هر دسته (و کالاهایش زیر آن)، فهرست قیمت‌ها
        pdf.outline.add(null, 'جلد و فهرست مطالب', { pageNumber: 1 })
        cats.forEach((c) => {
          const start = pageOf.get(`c:${c.id}`)
          if (start === undefined) return
          const node = pdf.outline.add(null, `${c.label} (${toFa(c.items.length)})`, { pageNumber: start + 1 })
          c.items.forEach((p) => pdf.outline.add(node, p.name, { pageNumber: pageOf.get(p.id) + 1 }))
        })
        const listAt = pages.findIndex((p) => p.kind === 'list')
        if (listAt >= 0) pdf.outline.add(null, 'فهرست قیمت‌ها', { pageNumber: listAt + 1 })

        const stamp = new Date().toISOString().slice(0, 10)
        pdf.save(`${settings.storeName || 'catalog'}-${stamp}.pdf`)
        toast?.(`فایل PDF با ${toFa(els.length)} صفحه دانلود شد`)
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

  const accent = settings.accent || '#e85887'
  const vars = {
    '--pa': accent,
    '--pa-soft': tint(accent, 0.88),
    '--pa-tile': tint(accent, 0.94),
    '--pa-line': tint(accent, 0.8),
    '--pi': settings.ink || '#251c20',
  }
  const listFirst = pages.findIndex((p) => p.kind === 'list')

  return createPortal(
    <div className="print-root" dir="rtl" ref={root} style={vars}>
      {pages.map((pg, i) => (
        <section key={i} className={`pdf-page pdf-page--${pg.kind}`}>
          {pg.kind === 'cover' && (
            <Cover settings={settings} toc={toc} count={products.length} title={title} site={site} catCount={cats.length} />
          )}
          {pg.kind === 'grid' && <GridPage page={pg} settings={settings} site={site} />}
          {pg.kind === 'list' && <ListPage page={pg} settings={settings} pageOf={pageOf} first={i === listFirst} />}
          <Foot settings={settings} n={i + 1} total={pages.length} />
        </section>
      ))}
    </div>,
    document.body,
  )
}
