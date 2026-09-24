import { useState } from 'react'
import { api, useApi } from '../lib/api.js'
import { actions } from '../lib/store.js'
import { price, toFa } from '../lib/format.js'
import { activeDiscount, can, discountPercent, finalPrice, fromLocalInput, toEn, toLocalInput } from '../lib/shared.js'
import { Empty, Icon, Img, Sheet, Switch } from './ui.jsx'

const digits = (v) => toEn(v).replace(/[^\d]/g, '')
const fmtDay = (ts) => (ts ? new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(ts)) : '')

/* --------------------------------------------------------- تخفیف گروهی محصولات */
function BulkDiscount({ catalog, toast }) {
  const { categories } = catalog
  const [f, setF] = useState({ scope: 'all', value: '', from: null, until: null })

  const ids = () => catalog.products.filter((p) => f.scope === 'all' || p.category === f.scope).map((p) => p.id)

  const apply = () => {
    const v = Number(digits(f.value))
    if (!v || v > 100) return toast('درصدی بین ۱ تا ۱۰۰ وارد کنید')
    const list = ids()
    actions.updateMany(list, { discount: { type: 'percent', value: v, from: f.from, until: f.until } })
    toast(`٪${toFa(v)} تخفیف روی ${toFa(list.length)} کالا اعمال شد`)
  }

  return (
    <div className="panel">
      <div className="panel__head">
        <h3 className="display">تخفیف گروهی (کمپین)</h3>
        <span>روی قیمت همهٔ کالاهای انتخاب‌شده</span>
      </div>
      <div className="row2">
        <label className="field">
          <span>محدوده</span>
          <select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })}>
            <option value="all">همهٔ محصولات</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                دستهٔ {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>درصد تخفیف</span>
          <input value={f.value} onChange={(e) => setF({ ...f, value: digits(e.target.value) })} inputMode="numeric" className="ltr" placeholder="مثلاً 15" />
        </label>
      </div>
      <div className="row2">
        <label className="field">
          <span>شروع (اختیاری)</span>
          <input type="datetime-local" value={toLocalInput(f.from)} onChange={(e) => setF({ ...f, from: fromLocalInput(e.target.value) })} />
        </label>
        <label className="field">
          <span>پایان (اختیاری)</span>
          <input type="datetime-local" value={toLocalInput(f.until)} onChange={(e) => setF({ ...f, until: fromLocalInput(e.target.value) })} />
        </label>
      </div>
      <div className="toolbar" style={{ marginTop: 0 }}>
        <button className="btn btn--dark btn--sm" onClick={apply}>
          <Icon name="percent" size={15} />
          اعمال تخفیف
        </button>
        <button
          className="btn btn--light btn--sm"
          onClick={() => {
            actions.updateMany(ids(), { discount: null })
            toast('تخفیف‌های این محدوده حذف شد')
          }}
        >
          حذف تخفیف‌های این محدوده
        </button>
      </div>
      <p className="muted" style={{ margin: '8px 0 0' }}>
        کالاهای تخفیف‌دار خودکار در ریل «تخفیف‌های ویژه» صفحهٔ اول و با قیمت خط‌خورده نمایش داده می‌شوند. با رسیدن تاریخ پایان، تخفیف خودش برداشته می‌شود.
      </p>
    </div>
  )
}

function DiscountedList({ catalog, toast }) {
  const now = Date.now()
  const list = catalog.products.filter((p) => p.discount && Number(p.discount.value) > 0)
  if (!list.length) return null
  return (
    <div className="panel">
      <div className="panel__head">
        <h3 className="display">کالاهای دارای تخفیف</h3>
        <span className="num">{toFa(list.length)}</span>
      </div>
      <div className="rows" style={{ marginTop: 0 }}>
        {list.map((p) => {
          const d = p.discount
          const live = activeDiscount(p, now)
          const state = live ? 'فعال' : d.from && d.from > now ? 'زمان‌بندی‌شده' : 'منقضی'
          return (
            <div className="row-item" key={p.id}>
              <Img src={p.image} className="row-item__ic" style={{ objectFit: 'contain', padding: 4, background: 'var(--tile)' }} />
              <div className="row-item__main">
                <b>{p.name}</b>
                <span>
                  <s className="num" style={{ opacity: 0.55 }}>{price(p.price)}</s> → <span className="num">{price(finalPrice({ ...p, discount: { ...d, from: null, until: null } }))}</span>
                  <span className="sep">·</span>
                  {d.type === 'percent' ? `٪${toFa(d.value)}` : `${price(d.value)} ثابت`}
                  {d.until ? ` · تا ${fmtDay(d.until)}` : ''}
                </span>
              </div>
              <span className={`pill ${live ? 'pill--ok' : d.from > now ? 'pill--new' : 'pill--bad'}`}>{state}</span>
              <button
                className="iconbtn iconbtn--sm"
                onClick={() => {
                  actions.updateProduct(p.id, { discount: null })
                  toast('تخفیف برداشته شد')
                }}
                aria-label="حذف تخفیف"
              >
                <Icon name="trash" size={15} />
              </button>
            </div>
          )
        })}
      </div>
      <p className="muted" style={{ margin: '8px 0 0' }}>
        میانگین تخفیف فعال: ٪
        {toFa(Math.round(list.reduce((s, p) => s + discountPercent(p, now), 0) / Math.max(1, list.filter((p) => activeDiscount(p, now)).length)))}
      </p>
    </div>
  )
}

/* --------------------------------------------------------- کوپن‌ها */
const blankCoupon = { code: '', title: '', type: 'percent', value: '', minTotal: '', maxDiscount: '', maxUses: '', from: null, until: null, active: true }

function CouponEditor({ coupon, onClose, onSaved, toast }) {
  const [c, setC] = useState({ ...blankCoupon, ...coupon })
  const [err, setErr] = useState('')
  const isNew = !coupon.code
  const set = (k, num) => (e) => setC({ ...c, [k]: num ? digits(e.target.value) : e.target.value })

  const save = async () => {
    if (!c.code.trim()) return setErr('کد را وارد کنید')
    try {
      await api(`coupons/${encodeURIComponent(c.code.trim())}`, { method: 'PUT', body: c, as: 'admin' })
      toast('کد تخفیف ذخیره شد')
      onSaved()
      onClose()
    } catch (e) {
      setErr(e.message)
    }
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="row2" data-stagger>
          <label className={`field ${err ? 'field--err' : ''}`}>
            <span>کد</span>
            <input
              value={c.code}
              onChange={(e) => setC({ ...c, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })}
              disabled={!isNew}
              className="ltr"
              placeholder="PET10"
            />
          </label>
          <label className="field">
            <span>عنوان داخلی</span>
            <input value={c.title} onChange={set('title')} placeholder="کمپین نوروز" />
          </label>
        </div>
        <div className="row2" data-stagger>
          <label className="field">
            <span>نوع</span>
            <select value={c.type} onChange={set('type')}>
              <option value="percent">درصدی</option>
              <option value="fixed">مبلغ ثابت</option>
            </select>
          </label>
          <label className="field">
            <span>{c.type === 'percent' ? 'درصد' : 'مبلغ (تومان)'}</span>
            <input value={c.value} onChange={set('value', true)} inputMode="numeric" className="ltr" />
          </label>
        </div>
        <div className="row2" data-stagger>
          <label className="field">
            <span>حداقل مبلغ سبد</span>
            <input value={c.minTotal} onChange={set('minTotal', true)} inputMode="numeric" className="ltr" placeholder="بدون حداقل" />
          </label>
          <label className="field">
            <span>سقف تخفیف</span>
            <input value={c.maxDiscount} onChange={set('maxDiscount', true)} inputMode="numeric" className="ltr" placeholder="بدون سقف" />
          </label>
        </div>
        <div className="row2" data-stagger>
          <label className="field">
            <span>ظرفیت استفاده</span>
            <input value={c.maxUses} onChange={set('maxUses', true)} inputMode="numeric" className="ltr" placeholder="نامحدود" />
          </label>
          <label className="field">
            <span>استفاده‌شده</span>
            <input value={toFa(c.used || 0)} disabled />
          </label>
        </div>
        <div className="row2" data-stagger>
          <label className="field">
            <span>شروع</span>
            <input type="datetime-local" value={toLocalInput(c.from)} onChange={(e) => setC({ ...c, from: fromLocalInput(e.target.value) })} />
          </label>
          <label className="field">
            <span>پایان</span>
            <input type="datetime-local" value={toLocalInput(c.until)} onChange={(e) => setC({ ...c, until: fromLocalInput(e.target.value) })} />
          </label>
        </div>
        <div data-stagger>
          <Switch label="فعال" checked={c.active !== false} onChange={(v) => setC({ ...c, active: v })} />
        </div>
        {err && <p className="field__err">{err}</p>}
      </div>
      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          انصراف
        </button>
        <button className="btn btn--dark" onClick={save}>
          <Icon name="check" size={17} />
          ذخیره
        </button>
      </div>
    </>
  )
}

function Coupons({ catalog, toast }) {
  const { data, loading, error, reload } = useApi('coupons', 'admin')
  const [edit, setEdit] = useState(null)
  const list = data?.items || []
  const now = Date.now()

  const remove = async (code) => {
    try {
      await api(`coupons/${encodeURIComponent(code)}`, { method: 'DELETE', as: 'admin' })
      toast('کد حذف شد')
      reload()
    } catch (e) {
      toast(e.message)
    }
  }

  return (
    <div className="panel">
      <div className="panel__head">
        <h3 className="display">کدهای تخفیف (کوپن)</h3>
        <button className="btn btn--dark btn--sm" onClick={() => setEdit({})}>
          <Icon name="plus" size={15} />
          کد جدید
        </button>
      </div>
      {loading && !data ? (
        <p className="muted">در حال خواندن…</p>
      ) : error ? (
        <p className="field__err">{error.message}</p>
      ) : list.length === 0 ? (
        <Empty icon="tag" title="کدی ساخته نشده" text="کد تخفیف را به مشتری‌ها بدهید تا در تسویه وارد کنند." />
      ) : (
        <div className="rows" style={{ marginTop: 0 }}>
          {list.map((c) => {
            const expired = (c.until && now > c.until) || (c.maxUses && c.used >= c.maxUses)
            return (
              <div className="row-item" key={c.code}>
                <span className="coupon-code ltr">{c.code}</span>
                <div className="row-item__main">
                  <b>
                    {c.type === 'percent' ? `٪${toFa(c.value)}` : `${price(c.value)} ${catalog.settings.currency}`}
                    {c.title ? ` — ${c.title}` : ''}
                  </b>
                  <span>
                    {toFa(c.used || 0)}
                    {c.maxUses ? ` از ${toFa(c.maxUses)}` : ''} استفاده
                    {c.minTotal ? ` · حداقل ${price(c.minTotal)}` : ''}
                    {c.until ? ` · تا ${fmtDay(c.until)}` : ''}
                  </span>
                </div>
                <span className={`pill ${c.active === false || expired ? 'pill--bad' : 'pill--ok'}`}>
                  {c.active === false ? 'غیرفعال' : expired ? 'تمام‌شده' : 'فعال'}
                </span>
                <div className="row-item__act">
                  <button className="iconbtn iconbtn--sm iconbtn--accent" onClick={() => setEdit(c)} aria-label="ویرایش">
                    <Icon name="edit" size={15} />
                  </button>
                  <button className="iconbtn iconbtn--sm" onClick={() => remove(c.code)} aria-label="حذف">
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.code ? `کد ${edit.code}` : 'کد تخفیف جدید'}>
        {edit && <CouponEditor coupon={edit} onClose={() => setEdit(null)} onSaved={reload} toast={toast} />}
      </Sheet>
    </div>
  )
}

export default function AdminDiscounts({ catalog, toast, admin }) {
  return (
    <>
      {can(admin.role, 'catalog') && (
        <>
          <BulkDiscount catalog={catalog} toast={toast} />
          <DiscountedList catalog={catalog} toast={toast} />
        </>
      )}
      {can(admin.role, 'coupons') && <Coupons catalog={catalog} toast={toast} />}
    </>
  )
}

