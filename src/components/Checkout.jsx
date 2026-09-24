import { useState } from 'react'
import { api, useSession } from '../lib/api.js'
import { go } from '../lib/nav.js'
import { price, toFa } from '../lib/format.js'
import { finalPrice, normalizePhone, phoneValid } from '../lib/shared.js'
import AddressForm, { addressLine, emptyAddress } from './AddressForm.jsx'
import { Icon } from './ui.jsx'
import InvoiceButton from './Invoice.jsx'

/* تسویه: مشتری واردشده مشخصات و نشانی ذخیره‌شده‌اش را انتخاب می‌کند؛
   مهمان فرم را پر می‌کند. قیمت و تخفیف نهایی را سرور حساب می‌کند. */
export default function Checkout({ lines, catalog, onDone, toast }) {
  const { settings } = catalog
  const session = useSession('user')
  const user = session?.user
  const saved = user?.addresses || []

  const [who, setWho] = useState({ firstName: '', lastName: '', phone: '' })
  const [addrId, setAddrId] = useState(() => user?.defaultAddressId || saved[0]?.id || 'new')
  const [addr, setAddr] = useState(emptyAddress)
  const [saveAddr, setSaveAddr] = useState(true)
  const [note, setNote] = useState('')
  const [code, setCode] = useState('')
  const [coupon, setCoupon] = useState(null) // { code, amount }
  const [accept, setAccept] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState(null)

  const subtotal = lines.reduce((s, l) => s + finalPrice(l.p) * l.q, 0)
  const packs = lines.reduce((s, l) => s + l.q, 0)
  const discount = coupon ? Math.min(coupon.amount, subtotal) : 0

  const setW = (k) => (e) => {
    setWho({ ...who, [k]: e.target.value })
    setErrors((x) => ({ ...x, [k]: null }))
  }

  const applyCoupon = async () => {
    if (!code.trim()) return
    try {
      const r = await api('coupons/check', { method: 'POST', body: { code, subtotal } })
      setCoupon(r)
      toast(`کد تخفیف اعمال شد: ${price(r.amount)} ${settings.currency}`)
      setErrors((x) => ({ ...x, coupon: null }))
    } catch (e) {
      setCoupon(null)
      setErrors((x) => ({ ...x, coupon: e.message }))
    }
  }

  const submit = async () => {
    const next = {}
    if (!user) {
      if (!who.firstName.trim()) next.firstName = 'نام را وارد کنید'
      if (!who.lastName.trim()) next.lastName = 'نام خانوادگی را وارد کنید'
      const phone = normalizePhone(who.phone)
      if (!phone) next.phone = 'شماره تماس را وارد کنید'
      else if (!phoneValid(phone)) next.phone = 'شماره موبایل معتبر نیست (مثل ۰۹۱۲۱۲۳۴۵۶۷)'
    }
    const address = addrId === 'new' ? addr : saved.find((a) => a.id === addrId)
    if (!address?.text?.trim()) next.text = 'نشانی را بنویسید'
    if (!address?.lat) next.geo = 'موقعیت روی نقشه انتخاب نشده است'
    if (!accept) next.accept = 'برای ثبت سفارش، شرایط را بپذیرید'

    setErrors(next)
    if (Object.keys(next).length) return toast('اطلاعات را کامل کنید')

    setBusy(true)
    try {
      const { order } = await api('orders', {
        method: 'POST',
        as: user ? 'user' : undefined,
        body: {
          items: lines.map((l) => ({ id: l.p.id, qty: l.q })),
          customer: user ? undefined : { ...who, phone: normalizePhone(who.phone) },
          address,
          saveAddress: Boolean(user && addrId === 'new' && saveAddr),
          coupon: coupon?.code || undefined,
          note,
          acceptTerms: true,
        },
      })
      setPlaced(order)
    } catch (e) {
      toast(e.message)
      if (e.data?.errors) setErrors({ server: e.data.errors })
    }
    setBusy(false)
  }

  /* ---------- رسید ---------- */
  if (placed) {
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
              {placed.discount > 0 && (
                <div className="totals__row totals__row--save">
                  <span>تخفیف</span>
                  <span className="num">{price(placed.discount)}</span>
                </div>
              )}
              <div className="totals__row">
                <span>مبلغ قابل پرداخت</span>
                <span className="num">
                  {price(placed.total)} {settings.currency}
                </span>
              </div>
            </div>
            {!user && (
              <p className="note" style={{ marginTop: 14 }}>
                با ساختن حساب کاربری، سفارش‌های بعدی را سریع‌تر ثبت و وضعیتشان را پیگیری کنید.
              </p>
            )}
            <InvoiceButton order={placed} settings={settings} />
          </div>
        </div>
        <div className="sheet__foot">
          {user ? (
            <button className="btn btn--light" onClick={() => (onDone(), setTimeout(() => go('/account'), 350))}>
              پیگیری سفارش
            </button>
          ) : (
            <button className="btn btn--light" onClick={() => (onDone(), setTimeout(() => go('/account'), 350))}>
              ساخت حساب
            </button>
          )}
          <button className="btn btn--dark" onClick={onDone}>
            <Icon name="check" size={17} />
            بستن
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

        {user ? (
          <div className="infocard" data-stagger>
            <b>
              {user.firstName} {user.lastName}
            </b>
            <div className="num" style={{ color: 'var(--muted)', fontSize: 12 }}>
              {toFa(user.phone)}
              {user.company ? ` · ${user.company}` : ''}
            </div>
          </div>
        ) : (
          <>
            <button className="loginhint" data-stagger onClick={() => go('/account')}>
              <Icon name="user" size={18} />
              <span>
                <b>حساب دارید؟ وارد شوید</b>
                <small>مشخصات و نشانی‌ها خودکار پر می‌شوند و سفارش‌ها قابل پیگیری‌اند.</small>
              </span>
              <Icon name="chevron" size={14} style={{ transform: 'scaleX(-1)', opacity: 0.4 }} />
            </button>
            <div className="row2" data-stagger>
              <label className={`field ${errors.firstName ? 'field--err' : ''}`}>
                <span>نام</span>
                <input value={who.firstName} onChange={setW('firstName')} autoComplete="given-name" />
                {errors.firstName && <span className="field__err">{errors.firstName}</span>}
              </label>
              <label className={`field ${errors.lastName ? 'field--err' : ''}`}>
                <span>نام خانوادگی</span>
                <input value={who.lastName} onChange={setW('lastName')} autoComplete="family-name" />
                {errors.lastName && <span className="field__err">{errors.lastName}</span>}
              </label>
            </div>
            <label className={`field ${errors.phone ? 'field--err' : ''}`} data-stagger>
              <span>شماره تماس</span>
              <input
                value={who.phone}
                onChange={setW('phone')}
                inputMode="tel"
                placeholder="۰۹۱۲۱۲۳۴۵۶۷"
                autoComplete="tel"
                style={{ direction: 'ltr', textAlign: 'right' }}
              />
              {errors.phone && <span className="field__err">{errors.phone}</span>}
            </label>
          </>
        )}

        <div className="steplabel" data-stagger>
          <span>۲</span> محل تحویل
        </div>

        {saved.length > 0 && (
          <div className="addrpick" data-stagger>
            {saved.map((a) => (
              <button key={a.id} className={`addrcard ${addrId === a.id ? 'addrcard--on' : ''}`} onClick={() => setAddrId(a.id)}>
                <Icon name="pin" size={16} />
                <span>
                  <b>{a.label}</b>
                  <small>{addressLine(a)}</small>
                </span>
              </button>
            ))}
            <button className={`addrcard ${addrId === 'new' ? 'addrcard--on' : ''}`} onClick={() => setAddrId('new')}>
              <Icon name="plus" size={16} />
              <span>
                <b>نشانی جدید</b>
              </span>
            </button>
          </div>
        )}

        {addrId === 'new' && (
          <>
            <AddressForm value={addr} onChange={setAddr} errors={errors} tiles={settings.mapTiles} withLabel={Boolean(user)} />
            {user && (
              <label className="check" data-stagger>
                <input type="checkbox" checked={saveAddr} onChange={(e) => setSaveAddr(e.target.checked)} />
                این نشانی در حسابم ذخیره شود
              </label>
            )}
          </>
        )}
        {addrId !== 'new' && (errors.text || errors.geo) && <span className="field__err">{errors.text || errors.geo}</span>}

        <div className="steplabel" data-stagger>
          <span>۳</span> تکمیل سفارش
        </div>

        <label className="field" data-stagger>
          <span>توضیح سفارش (اختیاری)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً رنگ‌بندی ترکیبی باشد" />
        </label>

        <div className={`field ${errors.coupon ? 'field--err' : ''}`} data-stagger>
          <span>کد تخفیف</span>
          <div className="coupon">
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase())
                setCoupon(null)
              }}
              placeholder="مثلاً PET10"
              style={{ direction: 'ltr', textAlign: 'right' }}
            />
            <button className="btn btn--light btn--sm" onClick={applyCoupon} disabled={!code.trim()}>
              اعمال
            </button>
          </div>
          {errors.coupon && <span className="field__err">{errors.coupon}</span>}
        </div>

        <div className="totals" data-stagger>
          <div className="totals__row">
            <span>
              <span className="num">{toFa(lines.length)}</span> قلم
              <span className="sep">·</span>
              <span className="num">{toFa(packs)}</span> بسته
            </span>
            <span className="num">
              {price(subtotal)} {settings.currency}
            </span>
          </div>
          {discount > 0 && (
            <div className="totals__row totals__row--save">
              <span>کد تخفیف {coupon.code}</span>
              <span className="num">− {price(discount)}</span>
            </div>
          )}
          <div className="totals__row">
            <span>هزینه ارسال</span>
            <span>در مقصد محاسبه می‌شود</span>
          </div>
          <div className="totals__grand">
            <h3 className="display">مبلغ قابل پرداخت</h3>
            <b className="num">
              {price(subtotal - discount)} {settings.currency}
            </b>
          </div>
        </div>

        <label className={`check ${errors.accept ? 'check--err' : ''}`} data-stagger>
          <input
            type="checkbox"
            checked={accept}
            onChange={(e) => {
              setAccept(e.target.checked)
              setErrors((x) => ({ ...x, accept: null }))
            }}
          />
          <span>
            <a href="/terms" target="_blank" rel="noopener" className="link-btn">
              شرایط و قوانین خرید
            </a>{' '}
            را خواندم و می‌پذیرم.
          </span>
        </label>

        {errors.server && (
          <div className="bulkbar" style={{ background: '#fdeaf0' }}>
            <p>{errors.server.join(' — ')}</p>
          </div>
        )}
      </div>

      <div className="sheet__foot">
        <button className="btn btn--dark" onClick={submit} disabled={busy}>
          <Icon name="check" size={17} />
          {busy ? 'در حال ثبت…' : 'ثبت نهایی سفارش'}
        </button>
      </div>
    </>
  )
}
