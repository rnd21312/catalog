import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { price, toFa } from '../lib/format.js'
import { ORDER_STATUS } from '../lib/shared.js'
import { addressLine } from './AddressForm.jsx'
import { Icon, Sheet } from './ui.jsx'

/* فاکتور فروش — یک طراحی برای سه خروجی:
   - پیش‌نمایش داخل اپ: همان برگهٔ A4، کوچک‌شده به عرض گوشی (نه چیدمان جدا)
   - نسخهٔ چاپی (فیزیکی): پنجرهٔ چاپ مرورگر، هر برگه یک صفحهٔ A4
   - نسخهٔ دیجیتال: فایل PDF دانلودی/قابل اشتراک (همان برگه‌ها رستر می‌شوند)
   QR سادهٔ سیاه‌وسفید آدرس سایت در سربرگ است تا از روی کاغذ هم به فروشگاه برسند.
   برگه‌ها اندازهٔ ثابت ۷۹۴×۱۱۲۳ دارند و ردیف‌ها بین صفحه‌ها تقسیم می‌شوند؛ رنگ‌ها هگزند
   چون html2canvas توابع رنگ مدرن را نمی‌فهمد. */

const PAGE = { w: 794, h: 1123 }
const FIRST_ROWS = 13 // ردیف کالا در برگهٔ اول (زیر سربرگ کامل)
const NEXT_ROWS = 24 // ردیف کالا در برگه‌های بعدی
const SUMMARY_ROWS = 8 // جایی که جمع، مبلغ به حروف و امضا لازم دارند

/* ---------------- عدد به حروف (برای «مبلغ به حروف») ---------------- */
const ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه']
const TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده']
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود']
const HUNDREDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد']
const SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'هزار میلیارد']

function three(n) {
  const parts = []
  const r = n % 100
  if (n >= 100) parts.push(HUNDREDS[Math.floor(n / 100)])
  if (r >= 10 && r < 20) parts.push(TEENS[r - 10])
  else {
    if (r >= 20) parts.push(TENS[Math.floor(r / 10)])
    if (r % 10) parts.push(ONES[r % 10])
  }
  return parts.join(' و ')
}

export function numToWords(value) {
  let n = Math.floor(Math.abs(Number(value) || 0))
  if (!n) return 'صفر'
  const groups = []
  for (let i = 0; n > 0; i++, n = Math.floor(n / 1000)) {
    const g = n % 1000
    if (g) groups.unshift(`${three(g)}${SCALES[i] ? ` ${SCALES[i]}` : ''}`)
  }
  return groups.join(' و ')
}

/** hex + سفید با نسبت t (جایگزین color-mix برای html2canvas) */
const tint = (hex, t) => {
  const n = parseInt(String(hex || '#e85887').replace('#', ''), 16)
  const mix = (c) => Math.round(c + (255 - c) * t)
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('')
}

/** ردیف‌ها بین برگه‌ها؛ اگر جای جمع‌بندی در برگهٔ آخر نبود، یک برگهٔ جدا می‌گیرد */
function paginate(items) {
  const pages = []
  let i = 0
  let cap = FIRST_ROWS
  do {
    pages.push(items.slice(i, i + cap))
    i += cap
    cap = NEXT_ROWS
  } while (i < items.length)
  const last = pages[pages.length - 1]
  const lastCap = pages.length === 1 ? FIRST_ROWS : NEXT_ROWS
  if (last.length > lastCap - SUMMARY_ROWS) pages.push([])
  return pages
}

const fmtDate = (ts) => new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(ts))
const fmtTime = (ts) => new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(ts))

function InvoicePages({ order, settings, qr, site }) {
  const seller = { ...settings, ...order.seller }
  const currency = order.currency || settings.currency || 'تومان'
  const accent = settings.accent || '#e85887'
  const status = ORDER_STATUS.find((s) => s.id === order.status)?.label || order.status
  const gross = order.items.reduce((s, i) => s + Math.max(i.listPrice || 0, i.price) * i.qty, 0)
  const net = order.items.reduce((s, i) => s + i.price * i.qty, 0)
  const packs = order.items.reduce((s, i) => s + i.qty, 0)
  const pages = paginate(order.items)
  const host = site.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const vars = { '--ia': accent, '--ia-soft': tint(accent, 0.9), '--ia-tile': tint(accent, 0.95), '--ia-line': tint(accent, 0.78) }
  let row = 0

  return (
    <div className="inv-pages" style={vars}>
      {pages.map((rows, p) => {
        const first = p === 0
        const last = p === pages.length - 1
        return (
          <section className="inv-page" key={p} dir="rtl">
            <div className="inv-band" />
            {first ? (
              <header className="inv-head">
                <div className="inv-brand">
                  {seller.logo ? <img src={seller.logo} alt="" className="inv-logo" /> : <div className="inv-mono">{(seller.storeName || 'P')[0]}</div>}
                  <div>
                    <b>{seller.storeName}</b>
                    <span>{seller.tagline}</span>
                  </div>
                </div>
                <div className="inv-title">
                  <small>INVOICE</small>
                  <h1>فاکتور فروش</h1>
                  <span className="num">شمارهٔ {toFa(order.code)}</span>
                </div>
                <div className="inv-qr" data-href={site}>
                  {qr ? <img src={qr} alt="QR آدرس فروشگاه" /> : <div className="inv-qr__ph" />}
                  <span>اسکن کنید</span>
                  <b dir="ltr">{host}</b>
                </div>
              </header>
            ) : (
              <header className="inv-head inv-head--mini">
                <b>{seller.storeName}</b>
                <span className="num">
                  فاکتور {toFa(order.code)} — ادامه
                </span>
              </header>
            )}

            {first && (
              <>
                <div className="inv-meta">
                  <div>
                    <small>تاریخ صدور</small>
                    <b>{fmtDate(order.createdAt)}</b>
                  </div>
                  <div>
                    <small>ساعت ثبت</small>
                    <b className="num">{fmtTime(order.createdAt)}</b>
                  </div>
                  <div>
                    <small>وضعیت سفارش</small>
                    <b>{status}</b>
                  </div>
                  <div>
                    <small>شیوهٔ ثبت</small>
                    <b>سفارش آنلاین</b>
                  </div>
                </div>
                {order.status === 'canceled' && <div className="inv-void">این سفارش لغو شده است — فاقد اعتبار پرداخت</div>}
                <div className="inv-parties">
                  <div>
                    <small>فروشنده</small>
                    <b>{seller.storeName}</b>
                    {seller.phone && (
                      <p>
                        تلفن: <bdi dir="ltr" className="num">{toFa(seller.phone)}</bdi>
                      </p>
                    )}
                    <p dir="ltr" className="inv-ltr" data-href={site}>
                      {host}
                    </p>
                  </div>
                  <div>
                    <small>خریدار</small>
                    <b>
                      {order.customer.firstName} {order.customer.lastName}
                      {order.customer.company ? ` — ${order.customer.company}` : ''}
                    </b>
                    <p>
                      موبایل: <bdi dir="ltr" className="num">{toFa(order.customer.phone)}</bdi>
                    </p>
                    <p>{addressLine(order.address || {})}</p>
                  </div>
                </div>
              </>
            )}

            {rows.length > 0 && (
              <table className="inv-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>#</th>
                    <th>شرح کالا</th>
                    <th style={{ width: 58 }}>تعداد</th>
                    <th style={{ width: 104 }}>قیمت واحد</th>
                    <th style={{ width: 84 }}>تخفیف</th>
                    <th style={{ width: 116 }}>مبلغ کل</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((i) => {
                    row++
                    const off = Math.max(0, (i.listPrice || i.price) - i.price) * i.qty
                    return (
                      <tr key={`${i.id}-${row}`} className={row % 2 ? '' : 'z'}>
                        <td className="num c">{toFa(row)}</td>
                        <td>
                          <b>{i.name}</b>
                          <small>
                            {i.priceUnit || i.pack}، کد <bdi dir="ltr">{String(i.id).toUpperCase()}</bdi>
                          </small>
                        </td>
                        <td className="num c">{toFa(i.qty)}</td>
                        <td className="num">{price(i.listPrice || i.price)}</td>
                        <td className="num">{off ? price(off) : '—'}</td>
                        <td className="num b">{price(i.price * i.qty)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}

            {last && (
              <div className="inv-sum">
                <div className="inv-notes">
                  <small>مبلغ به حروف</small>
                  <p className="inv-words">
                    {numToWords(order.total)} {currency}
                  </p>
                  {order.note && (
                    <>
                      <small>توضیح خریدار</small>
                      <p>{order.note}</p>
                    </>
                  )}
                  <p className="inv-fine">
                    {toFa(order.items.length)} قلم کالا، {toFa(packs)} بسته. قیمت‌ها به {currency} و برای کل بسته است. این فاکتور به‌تنهایی رسید پرداخت نیست.
                  </p>
                </div>
                <div className="inv-totals">
                  <div>
                    <span>جمع کل (پیش از تخفیف)</span>
                    <b className="num">{price(gross)}</b>
                  </div>
                  {gross > net && (
                    <div>
                      <span>تخفیف کالاها</span>
                      <b className="num">− {price(gross - net)}</b>
                    </div>
                  )}
                  {order.discount > 0 && (
                    <div>
                      <span>کد تخفیف {order.coupon}</span>
                      <b className="num">− {price(order.discount)}</b>
                    </div>
                  )}
                  <div className="inv-grand">
                    <span>
                      مبلغ قابل پرداخت
                      <small>{currency}</small>
                    </span>
                    <b className="num">{price(order.total)}</b>
                  </div>
                </div>
              </div>
            )}

            {last && (
              <div className="inv-sign">
                <div>
                  <span>مهر و امضای فروشنده</span>
                </div>
                <div>
                  <span>امضای خریدار / تحویل‌گیرنده</span>
                </div>
              </div>
            )}

            <footer className="inv-foot">
              <span>از خرید شما سپاسگزاریم — {seller.storeName}</span>
              <span className="num">
                برگهٔ {toFa(p + 1)} از {toFa(pages.length)}
              </span>
              <span dir="ltr" className="inv-ltr">
                {order.id}
              </span>
            </footer>
          </section>
        )
      })}
    </div>
  )
}

/** برگه‌ها را به عرض ظرف کوچک می‌کند تا روی گوشی همان کاغذ A4 دیده شود */
function Scaled({ children }) {
  const box = useRef(null)
  const inner = useRef(null)
  const [s, setS] = useState(0.45)
  const [h, setH] = useState(0)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => {
      const k = Math.min(1, el.clientWidth / PAGE.w)
      setS(k)
      setH((inner.current?.offsetHeight || PAGE.h) * k)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="inv-scaled" ref={box} style={{ height: h || undefined }}>
      <div ref={inner} style={{ width: PAGE.w, transform: `scale(${s})`, transformOrigin: 'top right' }}>
        {children}
      </div>
    </div>
  )
}

export default function InvoiceButton({ order, settings }) {
  const [open, setOpen] = useState(false)
  const [qr, setQr] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const printRoot = useRef(null)
  const site = `${location.origin}/`
  const fileName = `فاکتور-${order.code}-${order.seller?.storeName || settings.storeName || 'petnode'}`

  useEffect(() => {
    if (!open || qr) return
    let dead = false
    import('qrcode')
      .then((m) => m.default.toDataURL(site, { width: 360, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }))
      .then((url) => !dead && setQr(url))
      .catch(() => !dead && setErr('ساخت QR انجام نشد؛ فاکتور بدون QR نمایش داده می‌شود.'))
    return () => {
      dead = true
    }
  }, [open, qr, site])

  // تا شیت فاکتور باز است، چاپ مرورگر (حتی Ctrl+P) فقط فاکتور را چاپ می‌کند
  useEffect(() => {
    if (!open) return
    document.documentElement.classList.add('printing-invoice')
    return () => document.documentElement.classList.remove('printing-invoice')
  }, [open])

  const ready = async () => {
    await document.fonts?.ready
    await Promise.all([...(printRoot.current?.querySelectorAll('img') || [])].map((img) => img.decode?.().catch(() => {})))
  }

  const print = async () => {
    setBusy('print')
    setErr('')
    const title = document.title
    try {
      await ready()
      document.title = fileName
      window.print()
    } catch {
      setErr('پنجرهٔ چاپ باز نشد؛ از منوی مرورگر «چاپ» را بزنید.')
    } finally {
      // سافاری iOS از print() زود برمی‌گردد؛ عنوان را بعد از بسته شدن پنجرهٔ چاپ برمی‌گردانیم
      addEventListener('afterprint', () => (document.title = title), { once: true })
      setTimeout(() => (document.title = title), 60000)
      setBusy('')
    }
  }

  /** PDF واقعی (بدون پنجرهٔ چاپ) — روی گوشی هم دانلود یا در پیام‌رسان‌ها هم‌رسانی می‌شود */
  const makePdf = async () => {
    await ready()
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
    const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
    pdf.setProperties({ title: fileName, creator: settings.storeName })
    const A4 = { w: 595.28, h: 841.89 }
    const k = A4.w / PAGE.w
    const pages = [...printRoot.current.querySelectorAll('.inv-page')]
    for (let i = 0; i < pages.length; i++) {
      const el = pages[i]
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false })
      if (i) pdf.addPage()
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, A4.w, A4.h, undefined, 'FAST')
      const box = el.getBoundingClientRect()
      el.querySelectorAll('[data-href]').forEach((a) => {
        const r = a.getBoundingClientRect()
        pdf.link((r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k, { url: a.dataset.href })
      })
    }
    return pdf
  }

  const download = async () => {
    setBusy('pdf')
    setErr('')
    try {
      ;(await makePdf()).save(`${fileName}.pdf`)
    } catch (e) {
      console.warn(e)
      setErr('ساخت PDF ناموفق بود؛ از «چاپ» و «ذخیره به‌صورت PDF» استفاده کنید.')
    }
    setBusy('')
  }

  const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'x.pdf', { type: 'application/pdf' })] })
  const share = async () => {
    setBusy('share')
    setErr('')
    try {
      const blob = (await makePdf()).output('blob')
      await navigator.share({ files: [new File([blob], `${fileName}.pdf`, { type: 'application/pdf' })], title: fileName })
    } catch (e) {
      if (e?.name !== 'AbortError') setErr('اشتراک‌گذاری انجام نشد؛ فایل را دانلود کنید.')
    }
    setBusy('')
  }

  return (
    <>
      <button className="invbtn" type="button" onClick={() => setOpen(true)}>
        <span className="invbtn__ic">
          <Icon name="file" size={18} />
        </span>
        <span>
          <b>فاکتور فروش</b>
          <small>مشاهده، چاپ یا دانلود PDF</small>
        </span>
        <Icon name="chevron" size={14} style={{ transform: 'scaleX(-1)', opacity: 0.4 }} />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={`فاکتور ${toFa(order.code)}`}>
        <div className="sheet__scroll inv-preview">
          {err && (
            <p className="field__err" role="alert">
              {err}
            </p>
          )}
          <Scaled>
            <InvoicePages order={order} settings={settings} qr={qr} site={site} />
          </Scaled>
        </div>
        <div className="sheet__foot inv-actions">
          <button className="btn btn--light" onClick={print} disabled={Boolean(busy)}>
            <Icon name="file" size={16} />
            چاپ
          </button>
          {canShareFiles && (
            <button className="btn btn--light" onClick={share} disabled={Boolean(busy)}>
              <Icon name="share" size={16} />
              {busy === 'share' ? '…' : 'ارسال'}
            </button>
          )}
          <button className="btn btn--dark" onClick={download} disabled={Boolean(busy)}>
            <Icon name="save" size={16} />
            {busy === 'pdf' ? 'در حال ساخت…' : 'دانلود PDF'}
          </button>
        </div>
      </Sheet>

      {/* نسخهٔ اندازهٔ واقعی برای چاپ و PDF — بیرون از دید، هم‌اندازهٔ A4 */}
      {open &&
        createPortal(
          <div className="invoice-print" ref={printRoot} aria-hidden="true">
            <InvoicePages order={order} settings={settings} qr={qr} site={site} />
          </div>,
          document.body,
        )}
    </>
  )
}
