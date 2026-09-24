import { price, toFa } from '../lib/format.js'
import { finalPrice, stockOf } from '../lib/shared.js'
import { Empty, Icon, Img } from './ui.jsx'

/* سبد سفارش — حالا محتوای یک شیت است، نه یک تب.
   دکمهٔ اصلی به فرم تسویه می‌رود. */
export default function Order({ lines, settings, onQty, onClear, onCheckout }) {
  const total = lines.reduce((s, l) => s + l.q * finalPrice(l.p), 0)
  const list = lines.reduce((s, l) => s + l.q * l.p.price, 0)
  const packs = lines.reduce((s, l) => s + l.q, 0)

  if (!lines.length) {
    return (
      <div className="sheet__scroll">
        <Empty
          icon="bag"
          title="سبد سفارش خالی است"
          text="از کاتالوگ محصول انتخاب کنید تا پیش‌فاکتور اینجا ساخته شود."
        />
      </div>
    )
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="pagehead" style={{ marginTop: 0 }}>
          <div>
            <p style={{ margin: 0 }}>
              <span className="num">{toFa(lines.length)}</span> قلم
              <span className="sep">·</span>
              <span className="num">{toFa(packs)}</span> بسته
            </p>
          </div>
          <button className="ghost-pill" onClick={onClear}>
            <Icon name="trash" size={14} />
            خالی کردن
          </button>
        </div>

        <div style={{ marginTop: 6 }}>
          {lines.map(({ p, q }) => (
            <div className="line" key={p.id}>
              <Img src={p.image} className="line__thumb" />
              <div className="line__main">
                <div className="line__top">
                  <h3 className="line__name display">{p.name}</h3>
                  <span className="line__price num">{price(q * finalPrice(p))}</span>
                </div>
                <div className="line__sub">
                  {p.priceUnit || p.pack}
                  <span className="sep">·</span>
                  {finalPrice(p) < p.price && <s className="num" style={{ opacity: 0.6 }}>{price(p.price)}</s>}{' '}
                  <span className="num">{price(finalPrice(p))}</span> {settings.currency}
                </div>
                <div className="line__bot">
                  <div className="stepper stepper--sm">
                    <button onClick={() => onQty(p.id, q - 1)} aria-label={`کم کردن ${p.name}`}>
                      <Icon name={q === 1 ? 'trash' : 'minus'} size={14} />
                    </button>
                    <span className="num">{toFa(q)}</span>
                    <button
                      onClick={() => onQty(p.id, q + 1)}
                      disabled={stockOf(p) !== null && q >= stockOf(p)}
                      aria-label={`افزودن ${p.name}`}
                    >
                      <Icon name="plus" size={14} />
                    </button>
                  </div>
                  <button className="link-btn" onClick={() => onQty(p.id, 0)}>
                    حذف
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="totals">
          <div className="totals__row">
            <span>مجموع بسته‌ها</span>
            <span className="num">{toFa(packs)}</span>
          </div>
          {list > total && (
            <div className="totals__row totals__row--save">
              <span>سود شما از تخفیف</span>
              <span className="num">{price(list - total)}</span>
            </div>
          )}
          <div className="totals__row">
            <span>هزینه ارسال</span>
            <span>در مقصد محاسبه می‌شود</span>
          </div>
          <div className="totals__grand">
            <h3 className="display">مبلغ تقریبی</h3>
            <b className="num">
              {price(total)} {settings.currency}
            </b>
          </div>
        </div>

        <p className="note">{settings.note}</p>
      </div>

      <div className="sheet__foot">
        <a className="btn btn--light btn--icon" href={`tel:${settings.phone}`} aria-label="تماس تلفنی">
          <Icon name="phone" size={18} />
        </a>
        <button className="btn btn--dark" onClick={onCheckout}>
          <Icon name="check" size={17} />
          ادامه و ثبت سفارش
        </button>
      </div>
    </>
  )
}
