import { CATEGORIES } from '../data/seed.js'
import { price, toFa } from '../lib/format.js'
import { Accordion, Icon, Img } from './ui.jsx'

/* چیدمان «Blush product detail»:
   تصویر بزرگ → eyebrow صورتی → تیتر سریف + قیمت → توضیح →
   مشخصات → آکاردئون‌ها → نوار پایین: استپر + CTA تیره */
export default function ProductSheet({ product, settings, qty, onQty, toast }) {
  if (!product) return null
  const cat = CATEGORIES.find((c) => c.id === product.category)

  const order = () => {
    const text = `سلام 👋\nبرای این محصول درخواست سفارش دارم:\n\n• ${product.name}\n• ${product.pack}\n• ${price(product.price)} ${settings.currency}${product.priceUnit ? ` (${product.priceUnit})` : ''}`
    window.open(`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }

  const share = async () => {
    const text = `${product.name} — ${price(product.price)} ${settings.currency}`
    try {
      if (navigator.share) await navigator.share({ title: product.name, text, url: location.href })
      else {
        await navigator.clipboard.writeText(`${text}\n${location.href}`)
        toast?.('لینک کپی شد')
      }
    } catch {
      /* کاربر لغو کرد */
    }
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="hero" data-stagger>
          <Img src={product.image} alt={product.name} />
          <div className="tile-top">
            {!product.inStock ? <span className="badge badge--out">ناموجود</span> : <span />}
            <button className="tile-btn" onClick={share} aria-label="اشتراک‌گذاری">
              <Icon name="share" size={17} />
            </button>
          </div>
        </div>

        <div data-stagger>
          <div className="eyebrow">{cat?.label}</div>
          <div className="title-row">
            <h1 className="display">{product.name}</h1>
            <span className="price">
              {price(product.price)}{' '}
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 400 }}>{settings.currency}</span>
            </span>
          </div>
          {product.priceUnit && (
            <div className="priceunit">
              این قیمت برای <b>{product.priceUnit}</b> است
            </div>
          )}
        </div>

        <p className="lede" data-stagger>
          {product.description || 'توضیحی برای این محصول ثبت نشده است.'}
        </p>

        <div className="specs" data-stagger>
          <span className="spec">
            <b>بسته‌بندی:</b> {product.pack}
          </span>
          {product.priceUnit && (
            <span className="spec">
              <b>قیمت برای:</b> {product.priceUnit}
            </span>
          )}
          <span className="spec">
            <b>وضعیت:</b> {product.inStock ? 'موجود' : 'ناموجود'}
          </span>
          <span className="spec" style={{ direction: 'ltr' }}>
            {product.id.toUpperCase()}
          </span>
        </div>

        {qty > 0 && (
          <div className="totals__grand" data-stagger style={{ marginTop: 20 }}>
            <h3 className="display">
              <span className="num">{toFa(qty)}</span> بسته
            </h3>
            <b className="num">
              {price(qty * product.price)} {settings.currency}
            </b>
          </div>
        )}

        <div className="acc" data-stagger style={{ marginTop: 22 }}>
          <Accordion title="شرایط سفارش عمده">
            قیمت درج‌شده برای کل بسته است. حداقل سفارش یک بسته کامل از هر کد کالا. برای تیراژ بالاتر قیمت
            توافقی است — در واتساپ پیام بدهید.
          </Accordion>
          <Accordion title="ارسال و تحویل">
            ارسال با باربری یا پست پیشتاز به سراسر کشور. هزینه ارسال در مقصد و بر عهده خریدار است. سفارش‌های
            ثبت‌شده تا ساعت ۱۴ همان روز پردازش می‌شود.
          </Accordion>
          <Accordion title="تعویض و مرجوعی">
            کالای معیوب یا مغایر با سفارش تا ۷ روز پس از تحویل تعویض می‌شود. بسته‌بندی باید سالم و باز نشده
            باشد.
          </Accordion>
        </div>
      </div>

      <div className="sheet__foot">
        {qty > 0 ? (
          <div className="buybar">
            <div className="stepper">
              <button onClick={() => onQty(product.id, qty - 1)} aria-label="کم کردن">
                <Icon name={qty === 1 ? 'trash' : 'minus'} size={15} />
              </button>
              <span className="num">{toFa(qty)}</span>
              <button onClick={() => onQty(product.id, qty + 1)} aria-label="افزودن">
                <Icon name="plus" size={15} />
              </button>
            </div>
            <button className="btn btn--dark" onClick={order}>
              <Icon name="chat" size={17} />
              ثبت سفارش
            </button>
          </div>
        ) : (
          <button className="btn btn--dark" disabled={!product.inStock} onClick={() => onQty(product.id, 1)}>
            <Icon name="bag" size={17} />
            {product.inStock
              ? `افزودن به سفارش · ${price(product.price)} ${settings.currency}`
              : 'فعلاً ناموجود'}
          </button>
        )}
      </div>
    </>
  )
}
