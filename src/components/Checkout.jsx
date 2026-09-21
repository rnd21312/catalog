import { lazy, Suspense, useState } from 'react'
import { actions } from '../lib/store.js'
import { price, toFa } from '../lib/format.js'
import { toEn } from '../lib/csv.js'
import { Icon } from './ui.jsx'

// Leaflet فقط در همین صفحه لازم است — جدا بارگذاری می‌شود تا
// کاتالوگ سبک بماند (حدود ۵۰ کیلوبایت gzip کمتر در بار اول).
const MapPicker = lazy(() => import('./MapPicker.jsx'))

const emptyForm = {
  firstName: '',
  lastName: '',
  phone: '',
  text: '',
  plate: '',
  floor: '',
  unit: '',
  note: '',
}

/** موبایل ایران: ۱۱ رقم با شروع ۰۹ (۹۸ و +۹۸ هم پذیرفته می‌شود) */
function normalizePhone(raw) {
  let s = toEn(raw).replace(/[^\d+]/g, '')
  if (s.startsWith('+98')) s = '0' + s.slice(3)
  else if (s.startsWith('0098')) s = '0' + s.slice(4)
  else if (s.startsWith('98') && s.length === 12) s = '0' + s.slice(2)
  else if (s.startsWith('9') && s.length === 10) s = '0' + s
  return s
}
const phoneValid = (s) => /^09\d{9}$/.test(s)

export default function Checkout({ lines, settings, onDone, toast }) {
  const [f, setF] = useState(emptyForm)
  const [geo, setGeo] = useState(null)
  const [errors, setErrors] = useState({})
  const [placed, setPlaced] = useState(null)

  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value })
    setErrors((x) => ({ ...x, [k]: null }))
  }

  const total = lines.reduce((s, l) => s + l.p.price * l.q, 0)
  const packs = lines.reduce((s, l) => s + l.q, 0)

  const submit = () => {
    const next = {}
    if (!f.firstName.trim()) next.firstName = 'نام را وارد کنید'
    if (!f.lastName.trim()) next.lastName = 'نام خانوادگی را وارد کنید'

    const phone = normalizePhone(f.phone)
    if (!phone) next.phone = 'شماره تماس را وارد کنید'
    else if (!phoneValid(phone)) next.phone = 'شماره موبایل معتبر نیست (مثل ۰۹۱۲۱۲۳۴۵۶۷)'

    if (!f.text.trim()) next.text = 'نشانی را بنویسید'
    if (!geo) next.geo = 'موقعیت روی نقشه انتخاب نشده است'

    setErrors(next)
    if (Object.keys(next).length) {
      toast?.('اطلاعات را کامل کنید')
      return
    }

    const order = actions.placeOrder({
      customer: { firstName: f.firstName.trim(), lastName: f.lastName.trim(), phone },
      address: {
        text: f.text.trim(),
        plate: f.plate.trim(),
        floor: f.floor.trim(),
        unit: f.unit.trim(),
        note: f.note.trim(),
        lat: geo.lat,
        lng: geo.lng,
      },
      items: lines.map((l) => ({ id: l.p.id, name: l.p.name, pack: l.p.pack, priceUnit: l.p.priceUnit || '', price: l.p.price, qty: l.q })),
    })
    setPlaced(order)
  }

  /* ---------- رسید ---------- */
  if (placed) {
    const text =
      `سلام 👋\nسفارش تازه‌ای در ${settings.storeName} ثبت کردم.\n\n` +
      `کد پیگیری: ${toFa(placed.code)}\n` +
      `${placed.customer.firstName} ${placed.customer.lastName} — ${toFa(placed.customer.phone)}\n\n` +
      placed.items.map((i) => `• ${i.name} — ${i.priceUnit || i.pack} × ${toFa(i.qty)}`).join('\n') +
      `\n\nمجموع: ${price(placed.total)} ${settings.currency}` +
      `\nموقعیت: https://www.google.com/maps?q=${placed.address.lat},${placed.address.lng}`

    return (
      <>
        <div className="sheet__scroll">
          <div className="done">
            <div className="done__ic">
              <Icon name="check" size={30} />
            </div>
            <h2 className="display">سفارش شما ثبت شد</h2>
            <p>
              کد پیگیری: <b className="num">{toFa(placed.code)}</b>
              <br />
              همکاران ما برای تأیید نهایی و هماهنگی ارسال تماس می‌گیرند.
            </p>
            <div className="done__box">
              <div className="totals__row">
                <span>تعداد بسته</span>
                <span className="num">{toFa(packs)}</span>
              </div>
              <div className="totals__row">
                <span>مبلغ تقریبی</span>
                <span className="num">
                  {price(placed.total)} {settings.currency}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="sheet__foot">
          <button className="btn btn--light" onClick={onDone}>
            بستن
          </button>
          <button
            className="btn btn--dark"
            onClick={() =>
              window.open(`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
            }
          >
            <Icon name="chat" size={17} />
            اطلاع به فروشنده
          </button>
        </div>
      </>
    )
  }

  /* ---------- فرم ---------- */
  return (
    <>
      <div className="sheet__scroll">
        <div className="steplabel" data-stagger>
          <span>۱</span> مشخصات شما
        </div>

        <div className="row2" data-stagger>
          <label className={`field ${errors.firstName ? 'field--err' : ''}`}>
            <span>نام</span>
            <input value={f.firstName} onChange={set('firstName')} autoComplete="given-name" />
            {errors.firstName && <span className="field__err">{errors.firstName}</span>}
          </label>
          <label className={`field ${errors.lastName ? 'field--err' : ''}`}>
            <span>نام خانوادگی</span>
            <input value={f.lastName} onChange={set('lastName')} autoComplete="family-name" />
            {errors.lastName && <span className="field__err">{errors.lastName}</span>}
          </label>
        </div>

        <label className={`field ${errors.phone ? 'field--err' : ''}`} data-stagger>
          <span>شماره تماس</span>
          <input
            value={f.phone}
            onChange={set('phone')}
            inputMode="tel"
            placeholder="۰۹۱۲۱۲۳۴۵۶۷"
            autoComplete="tel"
            style={{ direction: 'ltr', textAlign: 'right' }}
          />
          {errors.phone && <span className="field__err">{errors.phone}</span>}
        </label>

        <div className="steplabel" data-stagger>
          <span>۲</span> محل تحویل روی نقشه
        </div>

        <div data-stagger>
          <Suspense fallback={<div className="sk" style={{ height: 312, borderRadius: 'var(--r-lg)' }} />}>
            <MapPicker value={geo} onChange={setGeo} tiles={settings.mapTiles} />
          </Suspense>
          {errors.geo && <span className="field__err">{errors.geo}</span>}
          {geo && (
            <p className="geoline">
              <Icon name="live" size={12} />
              <span className="num">{geo.lat}</span>، <span className="num">{geo.lng}</span>
            </p>
          )}
        </div>

        <div className="steplabel" data-stagger>
          <span>۳</span> جزئیات نشانی
        </div>

        <label className={`field ${errors.text ? 'field--err' : ''}`} data-stagger>
          <span>نشانی کامل</span>
          <textarea
            value={f.text}
            onChange={set('text')}
            placeholder="شهر، خیابان، کوچه…"
            style={{ minHeight: 84 }}
          />
          {errors.text && <span className="field__err">{errors.text}</span>}
        </label>

        <div className="row2" data-stagger>
          <label className="field">
            <span>پلاک</span>
            <input value={f.plate} onChange={set('plate')} inputMode="numeric" />
          </label>
          <label className="field">
            <span>طبقه</span>
            <input value={f.floor} onChange={set('floor')} inputMode="numeric" />
          </label>
          <label className="field">
            <span>واحد</span>
            <input value={f.unit} onChange={set('unit')} inputMode="numeric" />
          </label>
        </div>

        <label className="field" data-stagger>
          <span>توضیح برای پیک (اختیاری)</span>
          <input value={f.note} onChange={set('note')} placeholder="مثلاً زنگ دوم، تحویل به نگهبانی" />
        </label>

        <div className="totals" data-stagger>
          <div className="totals__row">
            <span>
              <span className="num">{toFa(lines.length)}</span> قلم
              <span className="sep">·</span>
              <span className="num">{toFa(packs)}</span> بسته
            </span>
            <span className="num">
              {price(total)} {settings.currency}
            </span>
          </div>
          <div className="totals__row">
            <span>هزینه ارسال</span>
            <span>در مقصد محاسبه می‌شود</span>
          </div>
        </div>
      </div>

      <div className="sheet__foot">
        <button className="btn btn--dark" onClick={submit}>
          <Icon name="check" size={17} />
          ثبت نهایی سفارش
        </button>
      </div>
    </>
  )
}
