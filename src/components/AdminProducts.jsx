import { useMemo, useRef, useState } from 'react'
import { actions, isRemote } from '../lib/store.js'
import { download, price, toFa } from '../lib/format.js'
import { csvTemplate, csvToProducts, toCSV } from '../lib/csv.js'
import { byCategory, productsXlsx } from '../lib/exports.js'
import { downloadBlob } from '../lib/xlsx.js'
import { discountPercent, finalPrice, fromLocalInput, isAvailable, stockOf, toEn, toLocalInput } from '../lib/shared.js'
import { ConfirmButton, Icon, Img, ImagePick, Sheet, Switch } from './ui.jsx'

const stamp = () => new Date().toISOString().slice(0, 10)
const digits = (v) => toEn(v).replace(/[^\d]/g, '')

/* --------------------------------------------------------- ویرایشگر کامل */
function Editor({ product, categories, onClose, toast }) {
  const [d, setD] = useState({ ...product, discount: product.discount || null })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value })
  const disc = d.discount || { type: 'percent', value: '' }
  const setDisc = (patch) => setD({ ...d, discount: { ...disc, ...patch } })

  const save = () => {
    const name = d.name.trim()
    if (!name) return setErr('نام محصول را وارد کنید.')
    const value = Number(digits(disc.value)) || 0
    if (disc.type === 'percent' && value > 100) return setErr('درصد تخفیف حداکثر ۱۰۰ است.')
    actions.updateProduct(d.id, {
      ...d,
      name,
      price: Math.max(0, Number(digits(d.price)) || 0),
      pack: d.pack.trim() || 'تکی',
      priceUnit: (d.priceUnit || '').trim(),
      stock: d.stock === '' || d.stock == null ? null : Number(digits(d.stock)) || 0,
      discount: value ? { type: disc.type, value, from: disc.from || null, until: disc.until || null } : null,
    })
    toast('ذخیره شد')
    onClose()
  }

  const preview = finalPrice({ ...d, price: Number(digits(d.price)) || 0, discount: { ...disc, value: Number(digits(disc.value)) || 0 } })

  return (
    <>
      <div className="sheet__scroll">
        <div data-stagger>
          <ImagePick value={d.image} onChange={(image) => setD((cur) => ({ ...cur, image }))} toast={toast} />
        </div>

        <label className={`field ${err ? 'field--err' : ''}`} data-stagger>
          <span>نام محصول</span>
          <input
            value={d.name}
            onChange={(e) => {
              setD({ ...d, name: e.target.value })
              setErr('')
            }}
            placeholder="مثلاً برس با بخار سرد"
          />
          {err && <span className="field__err">{err}</span>}
        </label>

        <div className="row2" data-stagger>
          <label className="field">
            <span>دسته‌بندی</span>
            <select value={d.category} onChange={set('category')}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>بسته‌بندی</span>
            <input value={d.pack} onChange={set('pack')} placeholder="بسته ۱۲ تایی" />
          </label>
        </div>

        <div className="row2" data-stagger>
          <label className="field">
            <span>قیمت پایه (تومان)</span>
            <input value={d.price} onChange={(e) => setD({ ...d, price: digits(e.target.value) })} inputMode="numeric" className="ltr" />
          </label>
          <label className="field">
            <span>قیمت برای چیست؟</span>
            <input value={d.priceUnit || ''} onChange={set('priceUnit')} placeholder="هر باکس ۱۲ تایی" />
          </label>
        </div>

        <fieldset className="box" data-stagger>
          <legend>
            <Icon name="percent" size={14} /> تخفیف محصول
          </legend>
          <div className="row2">
            <label className="field">
              <span>نوع</span>
              <select value={disc.type} onChange={(e) => setDisc({ type: e.target.value })}>
                <option value="percent">درصدی</option>
                <option value="fixed">مبلغ ثابت</option>
              </select>
            </label>
            <label className="field">
              <span>{disc.type === 'percent' ? 'درصد' : 'مبلغ (تومان)'}</span>
              <input value={disc.value ?? ''} onChange={(e) => setDisc({ value: digits(e.target.value) })} inputMode="numeric" className="ltr" placeholder="خالی = بدون تخفیف" />
            </label>
          </div>
          <div className="row2">
            <label className="field">
              <span>از تاریخ (اختیاری)</span>
              <input type="datetime-local" value={toLocalInput(disc.from)} onChange={(e) => setDisc({ from: fromLocalInput(e.target.value) })} />
            </label>
            <label className="field">
              <span>تا تاریخ (اختیاری)</span>
              <input type="datetime-local" value={toLocalInput(disc.until)} onChange={(e) => setDisc({ until: fromLocalInput(e.target.value) })} />
            </label>
          </div>
          {Number(digits(disc.value)) > 0 && (
            <p className="muted" style={{ margin: 0 }}>
              قیمت نهایی: <b className="num">{price(preview)}</b> تومان
            </p>
          )}
        </fieldset>

        <fieldset className="box" data-stagger>
          <legend>
            <Icon name="box" size={14} /> موجودی
          </legend>
          <label className="field">
            <span>موجودی انبار (بسته)</span>
            <input
              value={d.stock ?? ''}
              onChange={(e) => setD({ ...d, stock: e.target.value === '' ? '' : digits(e.target.value) })}
              inputMode="numeric"
              className="ltr"
              placeholder="خالی = نامحدود"
            />
            <span className="field__hint">با هر سفارش خودکار کم و با لغو سفارش برگردانده می‌شود.</span>
          </label>
          <Switch label="قابل فروش (موجود)" checked={d.inStock !== false} onChange={(v) => setD({ ...d, inStock: v })} />
          <Switch label="نمایش در «پیشنهاد ما»" checked={Boolean(d.featured)} onChange={(v) => setD({ ...d, featured: v })} />
        </fieldset>

        <label className="field" data-stagger>
          <span>توضیحات</span>
          <textarea value={d.description} onChange={set('description')} placeholder="ویژگی‌ها و کاربرد محصول…" />
        </label>

        <div data-stagger style={{ marginTop: 8 }}>
          <ConfirmButton
            label="حذف محصول از کاتالوگ"
            question={`«${d.name}» برای همیشه حذف شود؟`}
            onConfirm={() => {
              actions.removeProduct(d.id)
              toast('محصول حذف شد')
              onClose()
            }}
          />
        </div>
      </div>

      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          انصراف
        </button>
        <button className="btn btn--dark" onClick={save}>
          <Icon name="check" size={17} />
          ذخیره تغییرات
        </button>
      </div>
    </>
  )
}

/* --------------------------------------------------------- عملیات گروهی */
function BulkBar({ ids, categories, onClear, toast }) {
  const [mode, setMode] = useState(null)
  const [val, setVal] = useState('')
  const n = ids.length

  const apply = () => {
    const v = Number(digits(val))
    if (mode === 'price') {
      // تغییر درصدی قیمت پایه (مثبت = افزایش، منفی = کاهش)
      const pct = Number(toEn(val).replace(/[^\d.-]/g, ''))
      if (!pct) return toast('درصد را وارد کنید')
      actions.updateMany(ids, (p) => ({ price: Math.max(0, Math.round((p.price * (100 + pct)) / 100 / 1000) * 1000) }))
      toast(`قیمت ${toFa(n)} کالا ${pct > 0 ? 'افزایش' : 'کاهش'} یافت`)
    } else if (mode === 'discount') {
      if (!v || v > 100) return toast('درصدی بین ۱ تا ۱۰۰ وارد کنید')
      actions.updateMany(ids, { discount: { type: 'percent', value: v } })
      toast(`٪${toFa(v)} تخفیف روی ${toFa(n)} کالا`)
    } else if (mode === 'stock') {
      actions.updateMany(ids, { stock: val === '' ? null : v })
      toast('موجودی تنظیم شد')
    } else if (mode === 'category') {
      actions.updateMany(ids, { category: val })
      toast('دسته عوض شد')
    }
    setMode(null)
    setVal('')
  }

  return (
    <div className="bulk">
      <div className="bulk__row">
        <b className="num">{toFa(n)} انتخاب‌شده</b>
        <button className="ghost-pill" onClick={() => (setMode('price'), setVal(''))}>
          تغییر قیمت ٪
        </button>
        <button className="ghost-pill" onClick={() => (setMode('discount'), setVal(''))}>
          تخفیف
        </button>
        <button className="ghost-pill" onClick={() => (actions.updateMany(ids, { discount: null }), toast('تخفیف‌ها حذف شد'))}>
          حذف تخفیف
        </button>
        <button className="ghost-pill" onClick={() => (setMode('stock'), setVal(''))}>
          موجودی
        </button>
        <button className="ghost-pill" onClick={() => (setMode('category'), setVal(categories[0]?.id || ''))}>
          دسته
        </button>
        <button className="ghost-pill" onClick={() => (actions.updateMany(ids, { inStock: true }), toast('موجود شد'))}>
          موجود
        </button>
        <button className="ghost-pill" onClick={() => (actions.updateMany(ids, { inStock: false }), toast('ناموجود شد'))}>
          ناموجود
        </button>
        <button className="ghost-pill" onClick={() => (actions.updateMany(ids, (p) => ({ featured: !p.featured })), toast('ویژه‌ها عوض شد'))}>
          ویژه ⇄
        </button>
        <button className="ghost-pill ghost-pill--danger" onClick={() => setMode('delete')}>
          حذف
        </button>
        <button className="iconbtn iconbtn--sm" onClick={onClear} aria-label="لغو انتخاب">
          <Icon name="x" size={15} />
        </button>
      </div>

      {mode && mode !== 'delete' && (
        <div className="bulk__row">
          {mode === 'category' ? (
            <select value={val} onChange={(e) => setVal(e.target.value)} className="cell-input cell-select">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="cell-input ltr"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={{ price: 'مثلاً 10 یا -5', discount: 'درصد تخفیف', stock: 'خالی = نامحدود' }[mode]}
              inputMode="numeric"
              autoFocus
            />
          )}
          <button className="btn btn--dark btn--sm" onClick={apply}>
            اعمال
          </button>
          <button className="btn btn--light btn--sm" onClick={() => setMode(null)}>
            انصراف
          </button>
        </div>
      )}
      {mode === 'delete' && (
        <div className="bulk__row">
          <span>{toFa(n)} محصول برای همیشه حذف شود؟</span>
          <button
            className="btn btn--danger btn--sm"
            onClick={() => {
              actions.removeMany(ids)
              onClear()
              toast('حذف شد')
            }}
          >
            بله، حذف
          </button>
          <button className="btn btn--light btn--sm" onClick={() => setMode(null)}>
            انصراف
          </button>
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------- جدول */
function ProductTable({ list, categories, settings, sel, toggle, onEdit, canMove }) {
  return (
    <div className="tablewrap">
      <table className="ptable">
        <thead>
          <tr>
            <th style={{ width: 34 }} />
            <th style={{ width: 52 }}>تصویر</th>
            <th>نام محصول</th>
            <th>دسته‌بندی</th>
            <th>بسته‌بندی</th>
            <th style={{ width: 120 }}>قیمت برای</th>
            <th style={{ width: 120 }}>قیمت ({settings.currency})</th>
            <th style={{ width: 70 }}>تخفیف٪</th>
            <th style={{ width: 80 }}>موجودی</th>
            <th style={{ width: 60 }}>فعال</th>
            <th style={{ width: 60 }}>ویژه</th>
            <th style={{ width: 96 }} />
          </tr>
        </thead>
        <tbody>
          {list.map((p, i) => (
            <tr key={p.id} className={isAvailable(p) ? '' : 'is-off'}>
              <td>
                <input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} aria-label={`انتخاب ${p.name}`} />
              </td>
              <td>
                <Img src={p.image} className="ptable__thumb" />
              </td>
              <td className="ptable__name">
                <input className="cell-input" value={p.name} onChange={(e) => actions.updateProduct(p.id, { name: e.target.value })} aria-label={`نام ${p.name}`} />
              </td>
              <td>
                <select
                  className="cell-input cell-select"
                  value={p.category}
                  onChange={(e) => actions.updateProduct(p.id, { category: e.target.value })}
                  aria-label={`دسته‌بندی ${p.name}`}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <input className="cell-input" value={p.pack} onChange={(e) => actions.updateProduct(p.id, { pack: e.target.value })} aria-label={`بسته‌بندی ${p.name}`} />
              </td>
              <td>
                <input
                  className="cell-input"
                  value={p.priceUnit || ''}
                  placeholder="هر باکس"
                  onChange={(e) => actions.updateProduct(p.id, { priceUnit: e.target.value })}
                  aria-label={`قیمت برای ${p.name}`}
                />
              </td>
              <td>
                <input
                  className="cell-input cell-input--num"
                  value={p.price}
                  inputMode="numeric"
                  onChange={(e) => actions.updateProduct(p.id, { price: Number(digits(e.target.value)) || 0 })}
                  aria-label={`قیمت ${p.name}`}
                />
              </td>
              <td>
                <input
                  className="cell-input cell-input--num"
                  value={p.discount?.type === 'percent' ? p.discount.value : p.discount ? '≈' + discountPercent(p) : ''}
                  inputMode="numeric"
                  placeholder="—"
                  onChange={(e) => {
                    const v = Math.min(100, Number(digits(e.target.value)) || 0)
                    actions.updateProduct(p.id, { discount: v ? { ...(p.discount || {}), type: 'percent', value: v } : null })
                  }}
                  aria-label={`تخفیف ${p.name}`}
                />
              </td>
              <td>
                <input
                  className="cell-input cell-input--num"
                  value={p.stock ?? ''}
                  inputMode="numeric"
                  placeholder="∞"
                  onChange={(e) => actions.updateProduct(p.id, { stock: e.target.value === '' ? null : Number(digits(e.target.value)) || 0 })}
                  aria-label={`موجودی ${p.name}`}
                />
              </td>
              <td>
                <button
                  className="iconbtn iconbtn--sm"
                  style={{ color: p.inStock !== false ? '#1c7a4b' : 'var(--muted)' }}
                  onClick={() => actions.toggleStock(p.id)}
                  aria-label={p.inStock !== false ? `ناموجود کردن ${p.name}` : `موجود کردن ${p.name}`}
                >
                  <Icon name={p.inStock !== false ? 'check' : 'x'} size={17} />
                </button>
              </td>
              <td>
                <button
                  className="iconbtn iconbtn--sm"
                  style={{ color: p.featured ? 'var(--accent)' : 'var(--muted)' }}
                  onClick={() => actions.toggleFeatured(p.id)}
                  aria-label={p.featured ? `حذف ${p.name} از ویژه` : `افزودن ${p.name} به ویژه`}
                >
                  <Icon name="star" size={16} />
                </button>
              </td>
              <td>
                <div className="ptable__act">
                  <button className="iconbtn iconbtn--sm" onClick={() => actions.move(p.id, -1)} disabled={!canMove || i === 0} aria-label="انتقال به بالا">
                    <Icon name="up" size={15} />
                  </button>
                  <button className="iconbtn iconbtn--sm" onClick={() => actions.move(p.id, 1)} disabled={!canMove || i === list.length - 1} aria-label="انتقال به پایین">
                    <Icon name="down" size={15} />
                  </button>
                  <button className="iconbtn iconbtn--sm iconbtn--accent" onClick={() => onEdit(p.id)} aria-label={`ویرایش کامل ${p.name}`}>
                    <Icon name="edit" size={15} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* --------------------------------------------------------- بخش محصولات */
export default function AdminProducts({ catalog, toast }) {
  const { products, categories, settings } = catalog
  const [editing, setEditing] = useState(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [stockF, setStockF] = useState('all')
  const [view, setView] = useState(() => localStorage.getItem('petnode.adminView') || 'list')
  const [sel, setSel] = useState(() => new Set())
  const [csvReport, setCsvReport] = useState(null)
  const csvInput = useRef(null)

  const low = Number(settings.lowStock) || 0
  const term = q.trim().toLowerCase()
  const list = useMemo(
    () =>
      products.filter((p) => {
        if (cat !== 'all' && p.category !== cat) return false
        if (term && !`${p.name} ${p.id}`.toLowerCase().includes(term)) return false
        if (stockF === 'out') return !isAvailable(p)
        if (stockF === 'low') return isAvailable(p) && stockOf(p) !== null && stockOf(p) <= low
        if (stockF === 'sale') return discountPercent(p) > 0
        if (stockF === 'featured') return p.featured
        return true
      }),
    [products, cat, term, stockF, low],
  )
  const filtered = list.length !== products.length
  const current = products.find((p) => p.id === editing) || null

  const available = products.filter(isAvailable).length
  const value = products.reduce((s, p) => s + finalPrice(p) * (stockOf(p) ?? 0), 0)
  const selIds = [...sel].filter((id) => products.some((p) => p.id === id))

  const toggle = (id) =>
    setSel((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  const allOn = list.length > 0 && list.every((p) => sel.has(p.id))

  const pickView = (v) => {
    setView(v)
    try {
      localStorage.setItem('petnode.adminView', v)
    } catch {}
  }

  const importCSV = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const { rows, errors } = csvToProducts(await f.text(), products, categories)
      if (!rows.length) return setCsvReport({ bad: true, errors, text: 'هیچ سطر معتبری در فایل نبود.' })
      const { added, updated } = actions.upsertMany(rows)
      setCsvReport({ errors, text: `${toFa(updated)} محصول به‌روزرسانی و ${toFa(added)} محصول اضافه شد.` })
      toast('CSV اعمال شد')
    } catch (ex) {
      setCsvReport({ bad: true, errors: [], text: ex.message || 'فایل معتبر نیست' })
    }
  }

  const sorted = byCategory(products, categories).flatMap((g) => g.rows)

  return (
    <>
      <div className="stat">
        <div>
          <b className="num">{toFa(products.length)}</b>
          <span>کل محصولات</span>
        </div>
        <div>
          <b className="num" style={{ color: '#1c7a4b' }}>
            {toFa(available)}
          </b>
          <span>قابل فروش</span>
        </div>
        <div>
          <b className="num" style={{ color: 'var(--muted)' }}>
            {toFa(products.length - available)}
          </b>
          <span>ناموجود</span>
        </div>
        <div>
          <b className="num" style={{ color: 'var(--accent)' }}>
            {toFa(products.filter((p) => discountPercent(p) > 0).length)}
          </b>
          <span>تخفیف‌دار</span>
        </div>
      </div>
      {value > 0 && (
        <p className="muted" style={{ margin: '8px 2px 0' }}>
          ارزش موجودی شمارش‌شده در انبار: <b className="num">{price(value)}</b> {settings.currency}
        </p>
      )}

      <div className="toolbar">
        <button
          className="btn btn--dark btn--sm"
          onClick={() => {
            const id = actions.addProduct({ category: cat !== 'all' ? cat : categories[0]?.id })
            setQ('')
            toast('محصول جدید ساخته شد')
            setTimeout(() => setEditing(id), 50)
          }}
          style={{ flex: 'none' }}
        >
          <Icon name="plus" size={16} />
          محصول جدید
        </button>
        <div className="search">
          <Icon name="search" size={16} style={{ flex: 'none' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام یا کد…" aria-label="جست‌وجوی محصول" />
        </div>
      </div>

      <div className="toolbar">
        <select className="cell-input cell-select pillselect" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="فیلتر دسته">
          <option value="all">همهٔ دسته‌ها</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <select className="cell-input cell-select pillselect" value={stockF} onChange={(e) => setStockF(e.target.value)} aria-label="فیلتر وضعیت">
          <option value="all">همهٔ وضعیت‌ها</option>
          <option value="out">ناموجود</option>
          <option value="low">موجودی کم (≤ {toFa(low)})</option>
          <option value="sale">تخفیف‌دار</option>
          <option value="featured">ویژه</option>
        </select>
        <div className="viewtabs" role="group" aria-label="حالت نمایش">
          <button aria-pressed={view === 'list'} onClick={() => pickView('list')}>
            فهرست
          </button>
          <button aria-pressed={view === 'table'} onClick={() => pickView('table')}>
            جدول
          </button>
        </div>
      </div>

      <div className="toolbar">
        <button
          className="ghost-pill ghost-pill--accent"
          onClick={() => {
            downloadBlob(`${settings.storeName}-catalog-${stamp()}.xlsx`, productsXlsx(filtered ? list : products, catalog))
            toast('فایل اکسل پریمیوم ساخته شد')
          }}
        >
          <Icon name="table" size={14} />
          اکسل پریمیوم
        </button>
        <button
          className="ghost-pill"
          onClick={() => {
            download(`${settings.storeName}-products-${stamp()}.csv`, toCSV(filtered ? list : sorted, categories), 'text/csv;charset=utf-8')
            toast('فایل CSV ساخته شد')
          }}
        >
          <Icon name="save" size={14} />
          خروجی CSV
        </button>
        <button className="ghost-pill" onClick={() => csvInput.current.click()}>
          <Icon name="upload" size={14} />
          ورود CSV
        </button>
        <button
          className="ghost-pill"
          onClick={() => {
            download('petnode-template.csv', csvTemplate(categories), 'text/csv;charset=utf-8')
            toast('قالب نمونه دانلود شد')
          }}
        >
          قالب نمونه
        </button>
        <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={importCSV} />
      </div>

      {csvReport && (
        <div className="bulkbar" style={csvReport.bad ? { background: '#fdeaf0' } : undefined}>
          <p>
            <b>{csvReport.text}</b>
            {csvReport.errors?.length > 0 && (
              <>
                <br />
                {toFa(csvReport.errors.length)} سطر نادیده گرفته شد:
                <br />
                {csvReport.errors.slice(0, 5).join(' — ')}
                {csvReport.errors.length > 5 ? ' …' : ''}
              </>
            )}
          </p>
          <button className="btn btn--light btn--sm" onClick={() => setCsvReport(null)}>
            باشه
          </button>
        </div>
      )}

      {selIds.length > 0 && <BulkBar ids={selIds} categories={categories} onClear={() => setSel(new Set())} toast={toast} />}

      <div className="listhead">
        <label className="check">
          <input
            type="checkbox"
            checked={allOn}
            onChange={() => setSel(allOn ? new Set() : new Set(list.map((p) => p.id)))}
          />
          انتخاب همه ({toFa(list.length)})
        </label>
        <span className="muted">
          <Icon name="live" size={12} style={{ verticalAlign: '-2px', marginLeft: 4, color: 'var(--accent)' }} />
          {isRemote() ? 'تغییرات لحظه‌ای روی سرور و همهٔ دستگاه‌ها ذخیره می‌شود.' : 'تغییرات در همین مرورگر ذخیره می‌شود.'}
        </span>
      </div>

      {list.length === 0 ? (
        <p className="muted" style={{ textAlign: 'center', padding: '30px 0' }}>
          محصولی با این فیلتر پیدا نشد.
        </p>
      ) : view === 'table' ? (
        <ProductTable list={list} categories={categories} settings={settings} sel={sel} toggle={toggle} onEdit={setEditing} canMove={!filtered} />
      ) : (
        <div className="rows">
          {list.map((p, i) => {
            const stock = stockOf(p)
            const pct = discountPercent(p)
            return (
              <div className={`row-item ${isAvailable(p) ? '' : 'row-item--off'}`} key={p.id}>
                <input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} aria-label={`انتخاب ${p.name}`} />
                <Img src={p.image} className="row-item__ic" style={{ objectFit: 'contain', padding: 4, background: 'var(--tile)' }} />
                <div className="row-item__main">
                  <b>
                    {p.featured && <Icon name="star" size={11} style={{ color: 'var(--accent)', verticalAlign: '-1px', marginLeft: 3 }} />}
                    {p.name}
                  </b>
                  <span>
                    {pct > 0 && <s className="num" style={{ opacity: 0.55, marginLeft: 4 }}>{price(p.price)}</s>}
                    <span className="num">{price(finalPrice(p))}</span>
                    {pct > 0 && <span className="chip__n num">٪{toFa(pct)}</span>}
                    <span className="sep">·</span>
                    {stock === null ? 'موجودی نامحدود' : <span className={stock <= low ? 'warn' : ''}>موجودی {toFa(stock)}</span>}
                  </span>
                </div>
                <div className="row-item__act">
                  <button className="iconbtn iconbtn--sm" onClick={() => actions.move(p.id, -1)} disabled={filtered || i === 0} aria-label="انتقال به بالا">
                    <Icon name="up" size={16} />
                  </button>
                  <button className="iconbtn iconbtn--sm" onClick={() => actions.move(p.id, 1)} disabled={filtered || i === list.length - 1} aria-label="انتقال به پایین">
                    <Icon name="down" size={16} />
                  </button>
                  <button
                    className="iconbtn iconbtn--sm"
                    style={{ color: p.inStock !== false ? '#1c7a4b' : 'var(--muted)' }}
                    onClick={() => actions.toggleStock(p.id)}
                    aria-label={p.inStock !== false ? 'ناموجود کردن' : 'موجود کردن'}
                  >
                    <Icon name={p.inStock !== false ? 'check' : 'x'} size={17} />
                  </button>
                  <button className="iconbtn iconbtn--sm iconbtn--accent" onClick={() => setEditing(p.id)} aria-label={`ویرایش ${p.name}`}>
                    <Icon name="edit" size={16} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Sheet open={Boolean(current)} onClose={() => setEditing(null)} title="ویرایش محصول">
        {current && <Editor key={current.id} product={current} categories={categories} onClose={() => setEditing(null)} toast={toast} />}
      </Sheet>
    </>
  )
}
