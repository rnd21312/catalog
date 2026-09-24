import { price, toFa } from '../lib/format.js'
import { go } from '../lib/nav.js'
import { activeDiscount, finalPrice, isAvailable, stockOf } from '../lib/shared.js'
import { Icon, Img, PriceTag } from './ui.jsx'

/* چیدمان «Blush product detail»:
   تصویر بزرگ → eyebrow صورتی → تیتر سریف + قیمت → توضیح →
   مشخصات → آکاردئون‌ها → نوار پایین: استپر + CTA تیره */
export default function ProductSheet({ product, catalog, qty, onQty, onOpenCart, toast }) {
  if (!product) return null
  const { settings } = catalog
  const cat = catalog.categories.find((c) => c.id === product.category)
  const unit = finalPrice(product)
  const available = isAvailable(product)
  const stock = stockOf(product)
  const disc = activeDiscount(product)

  const share = async () => {
    const url = `${location.origin}/?p=${encodeURIComponent(product.id)}`
    const text = `${product.name} — ${price(unit)} ${settings.currency}`
    try {
      if (navigator.share) await navigator.share({ title: product.name, text, url })
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`)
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
            {!available ? <span className="badge badge--out">ناموجود</span> : <span />}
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
              <PriceTag product={product} currency={settings.currency} big />
            </span>
          </div>
          {product.priceUnit && (
            <div className="priceunit">
              این قیمت برای <b>{product.priceUnit}</b> است
            </div>
          )}
        </div>

        {disc && (
          <div className="saleline" data-stagger>
            <Icon name="percent" size={14} />
            {disc.type === 'percent' ? <>٪{toFa(disc.value)} تخفیف</> : <>{price(disc.value)} {settings.currency} تخفیف</>}
            {disc.until ? <> — تا {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(disc.until))}</> : null}
          </div>
        )}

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
            <b>وضعیت:</b> {!available ? 'ناموجود' : stock !== null ? <>موجود — <span className="num">{toFa(stock)}</span> بسته</> : 'موجود'}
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
              {price(qty * unit)} {settings.currency}
            </b>
          </div>
        )}

        <button className="termslink" data-stagger onClick={() => go('/terms')}>
          <Icon name="file" size={17} />
          <span>
            <b>شرایط سفارش، ارسال و مرجوعی</b>
            <small>پیش از ثبت سفارش بخوانید</small>
          </span>
          <Icon name="chevron" size={14} style={{ transform: 'scaleX(-1)', opacity: 0.4 }} />
        </button>
      </div>

      <div className="sheet__foot">
        {qty > 0 ? (
          <div className="buybar">
            <div className="stepper">
              <button onClick={() => onQty(product.id, qty - 1)} aria-label="کم کردن">
                <Icon name={qty === 1 ? 'trash' : 'minus'} size={15} />
              </button>
              <span className="num">{toFa(qty)}</span>
              <button onClick={() => onQty(product.id, qty + 1)} disabled={stock !== null && qty >= stock} aria-label="افزودن">
                <Icon name="plus" size={15} />
              </button>
            </div>
            <button className="btn btn--dark" onClick={onOpenCart}>
              <Icon name="bag" size={17} />
              مشاهدهٔ سبد سفارش
            </button>
          </div>
        ) : (
          <button className="btn btn--dark" disabled={!available} onClick={() => onQty(product.id, 1)}>
            <Icon name="bag" size={17} />
            {available
              ? `افزودن به سفارش · ${price(unit)} ${settings.currency}`
              : 'فعلاً ناموجود'}
          </button>
        )}
      </div>
    </>
  )
}
