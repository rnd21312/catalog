import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { price, toFa } from '../lib/format.js'
import { ORDER_STATUS } from '../lib/shared.js'
import { addressLine } from './AddressForm.jsx'
import { Icon, Sheet } from './ui.jsx'

function InvoiceDocument({ order, settings, qr, site }) {
  const seller = order.seller || settings
  const currency = order.currency || settings.currency || 'تومان'
  const gross = order.items.reduce((sum, i) => sum + Math.max(i.listPrice || i.price, i.price) * i.qty, 0)
  const subtotal = order.items.reduce((sum, i) => sum + i.price * i.qty, 0)
  const status = ORDER_STATUS.find((s) => s.id === order.status)?.label || order.status
  return (
    <article className="invoice" dir="rtl">
      <header className="invoice__head">
        <div className="invoice__brand">
          {seller.logo && <img className="invoice__logo" src={seller.logo} alt={seller.storeName} />}
          <div><span className="invoice__eyebrow">فاکتور فروش</span><h1>{seller.storeName}</h1><p>{seller.tagline || 'اکسسوری حیوانات خانگی'}</p></div>
        </div>
        <a className="invoice__qr" href={site} target="_blank" rel="noreferrer">
          {qr ? <img src={qr} width="100" height="100" alt="QR ورود به سایت فروشگاه" /> : <span className="invoice__qr-placeholder">در حال ساخت QR…</span>}
          <span>بازدید از فروشگاه</span>
        </a>
      </header>
      <div className="invoice__meta">
        <div><small>شماره سفارش</small><b className="num">{toFa(order.code)}</b></div>
        <div><small>تاریخ صدور</small><b>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(order.createdAt))}</b></div>
        <div><small>وضعیت سفارش</small><b>{status}</b></div>
      </div>
      {order.status === 'canceled' && <p className="invoice__canceled">این سفارش لغو شده است.</p>}
      <section className="invoice__parties">
        <div><h2>فروشنده</h2><b>{seller.storeName}</b>{seller.phone && <p className="num">تلفن: {toFa(seller.phone)}</p>}<a dir="ltr" href={site}>{site.replace(/^https?:\/\//, '')}</a></div>
        <div><h2>خریدار</h2><b>{order.customer.firstName} {order.customer.lastName}</b>{order.customer.company && <p>{order.customer.company}</p>}<p className="num">{toFa(order.customer.phone)}</p><p>{addressLine(order.address || {})}</p></div>
      </section>
      <div className="invoice__table-wrap">
        <table className="invoice__table">
          <caption>جزئیات کالاها <span>مبالغ به {currency}</span></caption>
          <thead><tr><th>ردیف</th><th>شرح کالا / بسته‌بندی</th><th>تعداد</th><th>بهای واحد</th><th>مبلغ نهایی</th></tr></thead>
          <tbody>{order.items.map((i, index) => <tr key={`${i.id}-${index}`}>
            <td className="num">{toFa(index + 1)}</td>
            <td><b>{i.name}</b><small>{i.priceUnit || i.pack}</small>{i.listPrice > i.price && <small>تخفیف هر واحد: <span className="num">{price(i.listPrice - i.price)}</span></small>}</td>
            <td className="num">{toFa(i.qty)}</td><td className="num">{price(i.price)}</td><td className="num">{price(i.price * i.qty)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <section className="invoice__summary">
        <div className="invoice__notes"><h2>یادداشت سفارش</h2><p>{order.note || 'از خرید و همراهی شما سپاسگزاریم.'}</p><small>این فاکتور به‌تنهایی تأیید پرداخت وجه نیست.</small></div>
        <div className="invoice__totals">
          <div><span>جمع کالاها</span><b className="num">{price(gross)}</b></div>
          {gross > subtotal && <div><span>تخفیف کالاها</span><b className="num">− {price(gross - subtotal)}</b></div>}
          {order.discount > 0 && <div><span>تخفیف کد {order.coupon}</span><b className="num">− {price(order.discount)}</b></div>}
          <div className="invoice__grand"><span>مبلغ نهایی <small>{currency}</small></span><strong className="num">{price(order.total)}</strong></div>
        </div>
      </section>
      <div className="invoice__signatures"><div>مهر و امضای فروشنده</div><div>امضای خریدار / تحویل‌گیرنده</div></div>
      <footer className="invoice__foot"><span>{seller.storeName} · {seller.phone && toFa(seller.phone)}</span><span>شناسه سند: <b dir="ltr">{order.id}</b></span></footer>
    </article>
  )
}

export default function InvoiceButton({ order, settings }) {
  const [open, setOpen] = useState(false)
  const [qr, setQr] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const printRoot = useRef(null)
  const site = `${window.location.origin}/`
  useEffect(() => {
    if (!open) return
    let dead = false
    setError('')
    import('qrcode').then((module) => module.default.toDataURL(site, { width: 300, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }))
      .then((url) => { if (!dead) setQr(url) })
      .catch(() => { if (!dead) setError('ساخت QR انجام نشد. دوباره تلاش کنید.') })
    return () => { dead = true }
  }, [open, site, attempt])

  const print = async () => {
    if (!qr || busy) return
    setBusy(true)
    const title = document.title
    try {
      await document.fonts?.ready
      await Promise.all([...printRoot.current.querySelectorAll('img')].map((img) => img.decode?.().catch(() => {})))
      document.title = `فاکتور-${order.code}-${order.seller?.storeName || settings.storeName}`
      window.print()
    } catch { setError('چاپ باز نشد؛ از منوی مرورگر گزینهٔ چاپ را انتخاب کنید.') }
    finally { document.title = title; setBusy(false) }
  }
  return <>
    <button className="btn btn--light btn--block invoice-open" type="button" onClick={() => setOpen(true)}><Icon name="file" size={17} />مشاهده و چاپ فاکتور</button>
    <Sheet open={open} onClose={() => setOpen(false)} title="فاکتور فروش">
      <div className="sheet__scroll invoice-preview">
        <p className="muted">آمادهٔ چاپ روی کاغذ A4؛ برای نسخهٔ دیجیتال، در پنجرهٔ چاپ «ذخیره به‌صورت PDF» را انتخاب کنید.</p>
        {error && <p className="field__err" role="alert">{error} <button className="link-btn" onClick={() => setAttempt((n) => n + 1)}>تلاش دوباره</button></p>}
        <InvoiceDocument order={order} settings={settings} qr={qr} site={site} />
      </div>
      <div className="sheet__foot"><button className="btn btn--light" onClick={() => setOpen(false)}>بستن</button><button className="btn btn--dark" onClick={print} disabled={!qr || busy}>{busy ? 'آماده‌سازی…' : 'چاپ / ذخیره PDF'}</button></div>
    </Sheet>
    {open && createPortal(<div className="invoice-print" ref={printRoot} aria-hidden="true"><InvoiceDocument order={order} settings={settings} qr={qr} site={site} /></div>, document.body)}
  </>
}
