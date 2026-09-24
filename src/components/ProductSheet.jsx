import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { price, toFa } from '../lib/format.js'
import { go } from '../lib/nav.js'
import { activeDiscount, discountPercent, finalPrice, isAvailable, stockOf, toEn } from '../lib/shared.js'
import { Icon, Img, PriceTag } from './ui.jsx'

/* صفحهٔ محصول.
   ترتیب بر اساس تصمیم خرید عمده: تصویر (قابل بزرگ‌نمایی) → نام و دسته → کارت قیمت
   (قیمت نهایی، «قیمت برای»، مهلت تخفیف، وضعیت موجودی) → مشخصات → توضیح → انتخاب سریع
   تعداد با جمع زنده → محصولات هم‌دسته. نوار پایین همیشه در دسترس است و تعداد را
   مستقیم هم می‌شود تایپ کرد. همهٔ کنترل‌ها برچسب صوتی و هدف لمسی ۴۴ پیکسلی دارند. */

function timeLeft(until) {
  const ms = until - Date.now()
  if (ms <= 0) return ''
  const h = Math.floor(ms / 3600000)
  if (h < 1) return `${toFa(Math.max(1, Math.ceil(ms / 60000)))} دقیقه`
  if (h < 48) return `${toFa(h)} ساعت`
  return `${toFa(Math.floor(h / 24))} روز`
}

/** بزرگ‌نمایی تمام‌صفحه — لمس دوباره یا دکمه بسته می‌کند؛ روی گوشی با دو انگشت زوم می‌شود */
function Zoom({ src, alt, onClose }) {
  const [big, setBig] = useState(false)
  const [origin, setOrigin] = useState('50% 50%')
  const closeBtn = useRef(null)
  useEffect(() => {
    closeBtn.current?.focus()
    // فاز capture: Escape فقط بزرگ‌نمایی را ببندد، نه شیت محصول زیرش را
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return createPortal(
    <div className="zoom" role="dialog" aria-modal="true" aria-label={`تصویر ${alt}`}>
      <img
        src={src}
        alt={alt}
        className={big ? 'zoom--big' : ''}
        style={{ transformOrigin: origin }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`)
          setBig((b) => !b)
        }}
      />
      <button ref={closeBtn} className="iconbtn zoom__close" onClick={onClose} aria-label="بستن تصویر">
        <Icon name="x" size={20} />
      </button>
      <p className="zoom__hint">{big ? 'برای کوچک‌کردن دوباره بزنید' : 'برای بزرگ‌نمایی روی تصویر بزنید'}</p>
    </div>,
    document.body,
  )
}

export default function ProductSheet({ product, catalog, qty, cart = {}, onQty, onOpen, onCat, onOpenCart, toast }) {
  const [zoom, setZoom] = useState(false)
  const [more, setMore] = useState(false)
  const [draft, setDraft] = useState(null) // تایپ مستقیم تعداد
  const closeZoom = useCallback(() => setZoom(false), [])
  if (!product) return null

  const { settings } = catalog
  const cat = catalog.categories.find((c) => c.id === product.category)
  const unit = finalPrice(product)
  const available = isAvailable(product)
  const stock = stockOf(product)
  const disc = activeDiscount(product)
  const pct = discountPercent(product)
  const lowAt = Number(settings.lowStock) || 0
  const low = available && stock !== null && stock <= lowAt
  const desc = product.description || ''
  const long = desc.length > 180
  const quick = [1, 5, 10, 20, 50].filter((n) => stock === null || n <= stock)
  const related = catalog.products.filter((p) => p.id !== product.id && p.category === product.category && isAvailable(p)).slice(0, 12)
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0)

  const setTo = (n) => onQty(product.id, Math.max(0, Math.min(Math.floor(n) || 0, stock ?? Infinity)))

  const commitDraft = () => {
    if (draft === null) return
    const n = Number(toEn(draft).replace(/[^\d]/g, ''))
    setDraft(null)
    if (Number.isFinite(n)) setTo(n)
  }

  const share = async () => {
    const url = `${location.origin}/?p=${encodeURIComponent(product.id)}`
    const text = `${product.name} — ${price(unit)} ${settings.currency}`
    try {
      if (navigator.share) await navigator.share({ title: product.name, text, url })
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`)
        toast?.('لینک محصول کپی شد')
      }
    } catch {
      /* کاربر لغو کرد */
    }
  }

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(product.id.toUpperCase())
      toast?.('کد کالا کپی شد')
    } catch {}
  }

  const stockState = !available ? 'out' : low ? 'low' : 'ok'
  const stockText = !available
    ? 'فعلاً ناموجود'
    : stock === null
      ? 'موجود در انبار'
      : low
        ? `فقط ${toFa(stock)} بسته باقی مانده`
        : `موجود — ${toFa(stock)} بسته`

  return (
    <>
      <div className="sheet__scroll pd">
        <div className="pd__media" data-stagger>
          <button className="hero pd__hero" onClick={() => product.image && setZoom(true)} aria-label={`بزرگ‌نمایی تصویر ${product.name}`}>
            <Img src={product.image} alt={product.name} />
          </button>
          <div className="tile-top">
            <span className="pd__badges">
              {!available && <span className="badge badge--out">ناموجود</span>}
              {available && pct > 0 && <span className="badge badge--sale num">٪{toFa(pct)} تخفیف</span>}
              {available && product.featured && <span className="badge">پیشنهاد ما</span>}
            </span>
            <span className="pd__tools">
              {product.image && (
                <button className="tile-btn" onClick={() => setZoom(true)} aria-label="بزرگ‌نمایی تصویر">
                  <Icon name="search" size={16} />
                </button>
              )}
              <button className="tile-btn" onClick={share} aria-label="اشتراک‌گذاری محصول">
                <Icon name="share" size={17} />
              </button>
            </span>
          </div>
        </div>

        <header className="pd__head" data-stagger>
          {cat && (
            <button className="pd__cat" onClick={() => onCat?.(cat.id)} aria-label={`همهٔ محصولات دستهٔ ${cat.label}`}>
              {cat.label}
              <Icon name="chevron" size={11} style={{ transform: 'scaleX(-1)' }} />
            </button>
          )}
          <h1 className="display pd__name">{product.name}</h1>
          <button className="pd__code" onClick={copyCode} aria-label={`کپی کد کالا ${product.id}`}>
            کد کالا <span dir="ltr">{product.id.toUpperCase()}</span>
            <Icon name="file" size={12} />
          </button>
        </header>

        <section className="pd__price" data-stagger aria-label="قیمت و موجودی">
          <div className="pd__pricerow">
            <PriceTag product={product} currency={settings.currency} big />
            {product.pack && <span className="pd__pack">{product.pack}</span>}
          </div>
          {product.priceUnit && (
            <p className="pd__unit">
              این قیمت برای <b>{product.priceUnit}</b> است
            </p>
          )}
          {disc && (
            <p className="pd__sale">
              <Icon name="percent" size={13} />
              {disc.type === 'percent' ? <>٪{toFa(disc.value)} تخفیف</> : <>{price(disc.value)} {settings.currency} تخفیف</>}
              {disc.until && timeLeft(disc.until) ? <> — فقط {timeLeft(disc.until)} دیگر</> : null}
            </p>
          )}
          <p className={`pd__stock pd__stock--${stockState}`}>
            <span className="pd__dot" aria-hidden="true" />
            {stockText}
          </p>
        </section>

        <dl className="pd__specs" data-stagger>
          <div>
            <dt>بسته‌بندی</dt>
            <dd>{product.pack || '—'}</dd>
          </div>
          <div>
            <dt>قیمت برای</dt>
            <dd>{product.priceUnit || '—'}</dd>
          </div>
          <div>
            <dt>دسته</dt>
            <dd>{cat?.label || '—'}</dd>
          </div>
          <div>
            <dt>قیمت هر بسته</dt>
            <dd className="num">
              {price(unit)} {settings.currency}
            </dd>
          </div>
        </dl>

        <section className="pd__desc" data-stagger>
          <h2 className="pd__h">توضیحات</h2>
          <p className={long && !more ? 'pd__clamp' : ''}>{desc || 'توضیحی برای این محصول ثبت نشده است.'}</p>
          {long && (
            <button className="link-btn" onClick={() => setMore((m) => !m)} aria-expanded={more}>
              {more ? 'نمایش کمتر' : 'ادامهٔ توضیحات'}
            </button>
          )}
        </section>

        {available && (
          <section className="pd__qty" data-stagger aria-label="انتخاب سریع تعداد">
            <h2 className="pd__h">چند بسته؟</h2>
            <div className="pd__quick" role="group">
              {quick.map((n) => (
                <button key={n} className={`chip ${qty === n ? 'chip--on' : ''}`} onClick={() => setTo(n)} aria-pressed={qty === n}>
                  <span className="num">{toFa(n)}</span>
                </button>
              ))}
            </div>
            <div className="pd__sum" aria-live="polite">
              {qty > 0 ? (
                <>
                  <span>
                    <span className="num">{toFa(qty)}</span> بسته × <span className="num">{price(unit)}</span>
                  </span>
                  <b className="num">
                    {price(qty * unit)} {settings.currency}
                  </b>
                </>
              ) : (
                <span>هنوز به سبد اضافه نشده</span>
              )}
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section className="pd__related" data-stagger>
            <h2 className="pd__h">از همین دسته</h2>
            <div className="rail__track">
              {related.map((p) => (
                <button key={p.id} className="rcard" onClick={() => onOpen?.(p)}>
                  <span className="rcard__tile">
                    <Img src={p.image} alt="" />
                    {discountPercent(p) > 0 && <span className="badge badge--sale num">٪{toFa(discountPercent(p))}</span>}
                    {cart[p.id] > 0 && (
                      <span className="rcard__in">
                        <Icon name="check" size={12} />
                      </span>
                    )}
                  </span>
                  <span className="rcard__name">{p.name}</span>
                  <PriceTag product={p} currency={settings.currency} />
                </button>
              ))}
            </div>
          </section>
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
              <button onClick={() => setTo(qty - 1)} aria-label={qty === 1 ? 'حذف از سبد' : 'یک بسته کمتر'}>
                <Icon name={qty === 1 ? 'trash' : 'minus'} size={15} />
              </button>
              <input
                className="stepper__input num"
                inputMode="numeric"
                value={draft ?? toFa(qty)}
                onFocus={(e) => (setDraft(String(qty)), requestAnimationFrame(() => e.target.select()))}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitDraft}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                aria-label="تعداد بسته"
              />
              <button onClick={() => setTo(qty + 1)} disabled={stock !== null && qty >= stock} aria-label="یک بسته بیشتر">
                <Icon name="plus" size={15} />
              </button>
            </div>
            <button className="btn btn--dark" onClick={onOpenCart}>
              <Icon name="bag" size={17} />
              سبد سفارش
              {cartCount > 0 && <span className="btn__count num">{toFa(cartCount)}</span>}
            </button>
          </div>
        ) : (
          <button className="btn btn--dark" disabled={!available} onClick={() => setTo(1)}>
            <Icon name="bag" size={17} />
            {available ? `افزودن به سفارش · ${price(unit)} ${settings.currency}` : 'فعلاً ناموجود'}
          </button>
        )}
      </div>

      {zoom && <Zoom src={product.image} alt={product.name} onClose={closeZoom} />}
    </>
  )
}
