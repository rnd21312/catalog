import { useMemo, useRef, useState } from 'react'
import { CATEGORIES, FONTS, PATTERNS } from '../data/seed.js'
import { actions, auth, isRemote } from '../lib/store.js'
import { download, fileToImage, price, toFa } from '../lib/format.js'
import { csvTemplate, csvToProducts, toCSV } from '../lib/csv.js'
import { Accordion, Icon, Img, Sheet, Switch } from './ui.jsx'
import AdminOrders from './AdminOrders.jsx'

const CATS = CATEGORIES.filter((c) => c.id !== 'all')

/* --------------------------------------------------------- جدول */
function ProductTable({ list, filtered, settings, onEdit }) {
  return (
    <div className="tablewrap">
      <table className="ptable">
        <thead>
          <tr>
            <th style={{ width: 52 }}>تصویر</th>
            <th>نام محصول</th>
            <th>دسته‌بندی</th>
            <th>بسته‌بندی</th>
            <th style={{ width: 130 }}>قیمت برای</th>
            <th style={{ width: 130 }}>قیمت ({settings.currency})</th>
            <th style={{ width: 70 }}>موجود</th>
            <th style={{ width: 70 }}>ویژه</th>
            <th style={{ width: 100 }} />
          </tr>
        </thead>
        <tbody>
          {list.map((p, i) => (
            <tr key={p.id} className={p.inStock ? '' : 'is-off'}>
              <td>
                <Img src={p.image} className="ptable__thumb" />
              </td>
              <td className="ptable__name">
                <input
                  className="cell-input"
                  value={p.name}
                  onChange={(e) => actions.updateProduct(p.id, { name: e.target.value })}
                  aria-label={`نام ${p.name}`}
                />
              </td>
              <td>
                <select
                  className="cell-input cell-select"
                  value={p.category}
                  onChange={(e) => actions.updateProduct(p.id, { category: e.target.value })}
                  aria-label={`دسته‌بندی ${p.name}`}
                >
                  {CATS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <input
                  className="cell-input"
                  value={p.pack}
                  onChange={(e) => actions.updateProduct(p.id, { pack: e.target.value })}
                  aria-label={`بسته‌بندی ${p.name}`}
                />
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
                  onChange={(e) =>
                    actions.updateProduct(p.id, { price: Number(e.target.value.replace(/\D/g, '')) || 0 })
                  }
                  aria-label={`قیمت ${p.name}`}
                />
              </td>
              <td>
                <button
                  className="iconbtn iconbtn--sm"
                  style={{ color: p.inStock ? '#1c7a4b' : 'var(--muted)' }}
                  onClick={() => actions.toggleStock(p.id)}
                  aria-label={p.inStock ? `ناموجود کردن ${p.name}` : `موجود کردن ${p.name}`}
                >
                  <Icon name={p.inStock ? 'check' : 'x'} size={17} />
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
                  <button
                    className="iconbtn iconbtn--sm"
                    onClick={() => actions.move(p.id, -1)}
                    disabled={filtered || i === 0}
                    aria-label="انتقال به بالا"
                  >
                    <Icon name="up" size={15} />
                  </button>
                  <button
                    className="iconbtn iconbtn--sm"
                    onClick={() => actions.move(p.id, 1)}
                    disabled={filtered || i === list.length - 1}
                    aria-label="انتقال به پایین"
                  >
                    <Icon name="down" size={15} />
                  </button>
                  <button
                    className="iconbtn iconbtn--sm iconbtn--accent"
                    onClick={() => onEdit(p.id)}
                    aria-label={`ویرایش کامل ${p.name}`}
                  >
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

/* --------------------------------------------------------- ورود */
function Login({ onDone, toast }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')

  const submit = (e) => {
    e.preventDefault()
    if (auth.login(pw)) {
      toast('خوش آمدید')
      onDone()
    } else {
      setErr('رمز عبور اشتباه است.')
      setPw('')
    }
  }

  return (
    <form onSubmit={submit} style={{ maxWidth: 360, margin: '6vh auto 0' }}>
      <div className="hero-card" style={{ textAlign: 'center' }}>
        <div className="avatar" style={{ margin: '0 auto' }}>
          <Icon name="lock" size={22} />
        </div>
        <h2 className="display">ورود مدیر</h2>
        <p>برای ویرایش کاتالوگ، تغییر قیمت و موجودی وارد شوید.</p>
      </div>

      <div style={{ marginTop: 18 }}>
        <label className={`field ${err ? 'field--err' : ''}`}>
          <span>رمز عبور</span>
          <input
            type="password"
            value={pw}
            onChange={(e) => {
              setPw(e.target.value)
              setErr('')
            }}
            placeholder="••••••••"
            autoComplete="current-password"
            autoFocus
          />
          {err && <span className="field__err">{err}</span>}
        </label>

        <button className="btn btn--dark btn--block" type="submit">
          ورود به پنل
        </button>
        <p className="note" style={{ margin: '14px 0 0' }}>
          رمز پیش‌فرض: <b style={{ direction: 'ltr', display: 'inline-block' }}>petnode</b> — بعد از ورود تغییرش
          دهید.
        </p>
      </div>
    </form>
  )
}

/* --------------------------------------------------------- ویرایشگر */
function Editor({ product, onClose, toast }) {
  const [d, setD] = useState(product)
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [err, setErr] = useState('')
  const file = useRef(null)
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value })

  const pickImage = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setBusy(true)
    try {
      const image = await fileToImage(f)
      setD((cur) => ({ ...cur, image }))
    } catch (ex) {
      toast(ex.message)
    }
    setBusy(false)
  }

  const save = () => {
    const name = d.name.trim()
    if (!name) return setErr('نام محصول را وارد کنید.')
    actions.updateProduct(d.id, {
      ...d,
      name,
      price: Math.max(0, Number(d.price) || 0),
      pack: d.pack.trim() || 'تکی',
      priceUnit: (d.priceUnit || '').trim(),
    })
    toast('ذخیره شد')
    onClose()
  }

  return (
    <>
      <div className="sheet__scroll">
        <div style={{ display: 'flex', gap: 14, marginBottom: 20 }} data-stagger>
          <div
            style={{
              width: 96,
              height: 110,
              borderRadius: 'var(--r-md)',
              overflow: 'hidden',
              background: 'var(--tile)',
              flex: 'none',
              padding: 8,
            }}
          >
            {busy ? <div className="sk" style={{ width: '100%', height: '100%' }} /> : <Img src={d.image} />}
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center' }}>
            <button className="btn btn--light btn--sm" onClick={() => file.current.click()} disabled={busy}>
              <Icon name="image" size={16} />
              {busy ? 'در حال پردازش…' : 'انتخاب تصویر'}
            </button>
            {d.image && !busy && (
              <button className="btn btn--light btn--sm" onClick={() => setD({ ...d, image: '' })}>
                حذف تصویر
              </button>
            )}
            <input ref={file} type="file" accept="image/*" hidden onChange={pickImage} />
          </div>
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
            <span>قیمت (تومان)</span>
            <input
              value={d.price}
              onChange={(e) => setD({ ...d, price: e.target.value.replace(/\D/g, '') })}
              inputMode="numeric"
              style={{ direction: 'ltr', textAlign: 'right' }}
            />
          </label>
          <label className="field">
            <span>بسته‌بندی</span>
            <input value={d.pack} onChange={set('pack')} placeholder="بسته ۱۲ تایی" />
          </label>
        </div>

        <label className="field" data-stagger>
          <span>قیمت برای چیست؟</span>
          <input
            value={d.priceUnit || ''}
            onChange={set('priceUnit')}
            placeholder="مثلاً هر باکس ۱۲ تایی / هر جفت / هر عدد"
          />
          <span className="field__err" style={{ color: 'var(--muted)' }}>
            همین متن کنار قیمت به مشتری نشان داده می‌شود.
          </span>
        </label>

        <label className="field" data-stagger>
          <span>دسته‌بندی</span>
          <select value={d.category} onChange={set('category')}>
            {CATS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field" data-stagger>
          <span>توضیحات</span>
          <textarea value={d.description} onChange={set('description')} placeholder="ویژگی‌ها و کاربرد محصول…" />
        </label>

        <div data-stagger>
          <Switch label="موجود در انبار" checked={d.inStock} onChange={(v) => setD({ ...d, inStock: v })} />
          <Switch label="نمایش در «ویژه»" checked={d.featured} onChange={(v) => setD({ ...d, featured: v })} />
        </div>

        {/* حذف دو مرحله‌ای — confirm() در وب‌ویوی PWA بلاک می‌شود */}
        <div data-stagger style={{ marginTop: 8 }}>
          {confirmDel ? (
            <div style={{ padding: 14, borderRadius: 'var(--r-md)', background: '#fdeaf0' }}>
              <p style={{ margin: '0 0 12px', fontSize: 12.5, fontWeight: 600 }}>«{d.name}» برای همیشه حذف شود؟</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn--danger btn--sm"
                  style={{ flex: 1 }}
                  onClick={() => {
                    actions.removeProduct(d.id)
                    toast('محصول حذف شد')
                    onClose()
                  }}
                >
                  بله، حذف کن
                </button>
                <button className="btn btn--light btn--sm" style={{ flex: 1 }} onClick={() => setConfirmDel(false)}>
                  انصراف
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn--danger btn--block btn--sm" onClick={() => setConfirmDel(true)}>
              <Icon name="trash" size={16} />
              حذف محصول از کاتالوگ
            </button>
          )}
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

/* --------------------------------------------------------- تنظیمات */
function Settings({ settings, onClose, toast }) {
  const [s, setS] = useState(settings)
  const [confirmReset, setConfirmReset] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const importer = useRef(null)
  const logoFile = useRef(null)
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value })

  const pickLogo = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setLogoBusy(true)
    try {
      // opaque=false تا لوگوی PNG شفاف روی نوار، کادر سفید نگیرد
      const logo = await fileToImage(file, 400, false)
      setS((cur) => ({ ...cur, logo }))
    } catch (ex) {
      toast(ex.message)
    }
    setLogoBusy(false)
  }

  const doImport = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      actions.replaceAll(JSON.parse(await f.text()))
      toast('کاتالوگ جایگزین شد')
      onClose()
    } catch (ex) {
      toast(ex.message || 'فایل معتبر نیست')
    }
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="row2" data-stagger>
          <label className="field">
            <span>نام فروشگاه</span>
            <input value={s.storeName} onChange={set('storeName')} />
          </label>
          <label className="field">
            <span>واحد پول</span>
            <input value={s.currency} onChange={set('currency')} />
          </label>
        </div>

        <div className="field" data-stagger>
          <span>لوگوی فروشگاه</span>
          <div className="logopick">
            <div className="logopick__prev">
              {logoBusy ? <div className="sk" style={{ width: '100%', height: '100%' }} /> : <Img src={s.logo} />}
            </div>
            <div className="logopick__act">
              <button className="btn btn--light btn--sm" onClick={() => logoFile.current.click()} disabled={logoBusy}>
                <Icon name="image" size={16} />
                {logoBusy ? 'در حال پردازش…' : 'انتخاب لوگو'}
              </button>
              {s.logo && !logoBusy && (
                <button className="btn btn--light btn--sm" onClick={() => setS({ ...s, logo: '' })}>
                  حذف لوگو
                </button>
              )}
              <input ref={logoFile} type="file" accept="image/*" hidden onChange={pickLogo} />
            </div>
          </div>
          <span className="field__err" style={{ color: 'var(--muted)' }}>
            اگر لوگو نگذارید، نام فروشگاه نوشته می‌شود.
          </span>
        </div>

        <label className="field" data-stagger>
          <span>توضیح فروشگاه (زیرعنوان)</span>
          <input value={s.tagline} onChange={set('tagline')} placeholder="کاتالوگ عمده اکسسوری پت" />
        </label>

        <div className="row2" data-stagger>
          <label className="field">
            <span>شماره تماس</span>
            <input value={s.phone} onChange={set('phone')} style={{ direction: 'ltr', textAlign: 'right' }} />
          </label>
          <label className="field">
            <span>واتساپ (با کد کشور)</span>
            <input value={s.whatsapp} onChange={set('whatsapp')} style={{ direction: 'ltr', textAlign: 'right' }} />
          </label>
        </div>

        <div className="row2" data-stagger>
          <label className="field">
            <span>آیدی تلگرام</span>
            <input value={s.telegram} onChange={set('telegram')} style={{ direction: 'ltr', textAlign: 'right' }} />
          </label>
          <label className="field">
            <span>آیدی اینستاگرام</span>
            <input value={s.instagram} onChange={set('instagram')} style={{ direction: 'ltr', textAlign: 'right' }} />
          </label>
        </div>

        <label className="field" data-stagger>
          <span>یادداشت پایین کاتالوگ</span>
          <input value={s.note} onChange={set('note')} />
        </label>

        <label className="field" data-stagger>
          <span>رمز عبور پنل مدیریت</span>
          <input
            value={s.adminPassword}
            onChange={set('adminPassword')}
            style={{ direction: 'ltr', textAlign: 'right' }}
          />
        </label>

        <label className="field" data-stagger>
          <span>آدرس کاشی‌های نقشه</span>
          <input
            value={s.mapTiles || ''}
            onChange={set('mapTiles')}
            placeholder="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            style={{ direction: 'ltr', textAlign: 'right', fontSize: 11 }}
          />
          <span className="field__err" style={{ color: 'var(--muted)' }}>
            اگر OpenStreetMap کند بود، آدرس سرویس نقشهٔ دیگری را اینجا بگذارید.
          </span>
        </label>

        <div className="acc" data-stagger style={{ marginTop: 10 }}>
          <Accordion title="ظاهر و رنگ‌بندی">
            <label className="field">
              <span>فونت فروشگاه</span>
              <select value={s.font || 'vazirmatn'} onChange={set('font')}>
                {FONTS.map((ft) => (
                  <option key={ft.id} value={ft.id}>
                    {ft.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="colorrow">
              <label className="colorpick">
                <input type="color" value={s.accent} onChange={set('accent')} />
                <span>رنگ برند</span>
              </label>
              <label className="colorpick">
                <input type="color" value={s.ink} onChange={set('ink')} />
                <span>رنگ متن</span>
              </label>
              <label className="colorpick">
                <input type="color" value={s.bg} onChange={set('bg')} />
                <span>پس‌زمینه</span>
              </label>
            </div>

            <label className="field">
              <span>پترن پس‌زمینه</span>
              <select value={s.pattern || 'paws'} onChange={set('pattern')}>
                {PATTERNS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <Switch
              label="استیکرهای گربه در پس‌زمینه"
              checked={s.cats !== false}
              onChange={(v) => setS({ ...s, cats: v })}
            />

            <button
              className="btn btn--light btn--sm"
              style={{ marginTop: 8 }}
              onClick={() =>
                setS({ ...s, ...{ font: 'vazirmatn', accent: '#e85887', ink: '#251c20', bg: '#fff9fb', pattern: 'paws', cats: true } })
              }
            >
              <Icon name="refresh" size={15} />
              بازگشت به ظاهر پیش‌فرض
            </button>
          </Accordion>

          <Accordion title="پشتیبان‌گیری و بازنشانی">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <button
                className="btn btn--light btn--sm"
                onClick={() => {
                  download(`petnode-${new Date().toISOString().slice(0, 10)}.json`, actions.exportJSON())
                  toast('فایل خروجی ساخته شد')
                }}
              >
                <Icon name="save" size={16} />
                خروجی JSON
              </button>
              <button className="btn btn--light btn--sm" onClick={() => importer.current.click()}>
                <Icon name="upload" size={16} />
                بازیابی از فایل
              </button>
              <input ref={importer} type="file" accept="application/json" hidden onChange={doImport} />
            </div>

            {confirmReset ? (
              <div style={{ padding: 14, borderRadius: 'var(--r-md)', background: '#fdeaf0' }}>
                <p style={{ margin: '0 0 12px', fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
                  همه تغییرات پاک و کاتالوگ به نسخه اولیه PDF برگردد؟
                </p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn--danger btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      actions.resetToSeed()
                      toast('به حالت اولیه برگشت')
                      onClose()
                    }}
                  >
                    بله، بازنشانی کن
                  </button>
                  <button
                    className="btn btn--light btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => setConfirmReset(false)}
                  >
                    انصراف
                  </button>
                </div>
              </div>
            ) : (
              <button className="btn btn--light btn--sm" onClick={() => setConfirmReset(true)}>
                <Icon name="refresh" size={16} />
                بازنشانی کاتالوگ
              </button>
            )}
          </Accordion>
        </div>

        <button
          className="btn btn--light btn--block"
          style={{ marginTop: 18 }}
          onClick={() => {
            auth.logout()
            toast('از پنل خارج شدید')
            onClose()
          }}
          data-stagger
        >
          <Icon name="logout" size={17} />
          خروج از حساب مدیر
        </button>
      </div>

      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          انصراف
        </button>
        <button
          className="btn btn--dark"
          onClick={() => {
            actions.updateSettings(s)
            toast('تنظیمات ذخیره شد')
            onClose()
          }}
        >
          <Icon name="check" size={17} />
          ذخیره
        </button>
      </div>
    </>
  )
}

/* --------------------------------------------------------- پنل */
export default function Admin({ products, orders = [], settings, toast }) {
  const [, force] = useState(0)
  const [section, setSection] = useState('orders')
  const [editing, setEditing] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [q, setQ] = useState('')
  const [view, setView] = useState(() => localStorage.getItem('petnode.adminView') || 'list')
  const [csvReport, setCsvReport] = useState(null)
  const csvInput = useRef(null)

  const term = q.trim().toLowerCase()
  const list = useMemo(
    () => (term ? products.filter((p) => p.name.toLowerCase().includes(term)) : products),
    [products, term],
  )

  if (!auth.isAdmin()) return <Login onDone={() => force((n) => n + 1)} toast={toast} />

  const stock = products.filter((p) => p.inStock).length
  const current = products.find((p) => p.id === editing) || null
  const value = products.reduce((s, p) => s + p.price, 0)
  const newOrders = orders.filter((o) => o.status === 'new').length

  const pickView = (v) => {
    setView(v)
    try {
      localStorage.setItem('petnode.adminView', v)
    } catch {
      /* حافظه در دسترس نیست — انتخاب فقط در همین نشست می‌ماند */
    }
  }

  const exportCSV = () => {
    download(`petnode-products-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(products), 'text/csv;charset=utf-8')
    toast('فایل CSV ساخته شد')
  }

  const importCSV = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const { rows, errors } = csvToProducts(await f.text(), products)
      if (!rows.length) {
        setCsvReport({ bad: true, errors, text: 'هیچ سطر معتبری در فایل نبود.' })
        return
      }
      const { added, updated } = actions.upsertMany(rows)
      setCsvReport({
        errors,
        text: `${toFa(updated)} محصول به‌روزرسانی و ${toFa(added)} محصول اضافه شد.`,
      })
      toast('CSV اعمال شد')
    } catch (ex) {
      setCsvReport({ bad: true, errors: [], text: ex.message || 'فایل معتبر نیست' })
    }
  }

  return (
    <>
      <div className="hero-card">
        <div className="avatar">P</div>
        <h2 className="display">پنل مدیریت</h2>
        <p>{settings.storeName} — کاتالوگ عمده</p>
      </div>

      <div className="viewtabs" style={{ display: 'flex', marginTop: 16, width: '100%' }} role="group">
        <button
          style={{ flex: 1, justifyContent: 'center' }}
          aria-pressed={section === 'orders'}
          onClick={() => setSection('orders')}
        >
          <Icon name="bag" size={15} />
          سفارش‌ها
          {newOrders > 0 && <span className="chip__n num">{toFa(newOrders)}</span>}
        </button>
        <button
          style={{ flex: 1, justifyContent: 'center' }}
          aria-pressed={section === 'products'}
          onClick={() => setSection('products')}
        >
          <Icon name="house" size={15} />
          محصولات
        </button>
      </div>

      {section === 'orders' ? (
        <>
          <AdminOrders orders={orders} settings={settings} toast={toast} />
          <button
            className="btn btn--light btn--block"
            style={{ marginTop: 20 }}
            onClick={() => setShowSettings(true)}
          >
            <Icon name="gear" size={17} />
            تنظیمات فروشگاه
          </button>
          <Sheet open={showSettings} onClose={() => setShowSettings(false)} title="تنظیمات">
            <Settings settings={settings} onClose={() => setShowSettings(false)} toast={toast} />
          </Sheet>
        </>
      ) : (
      <>
      <div className="dark-card">
        <div>
          <small>ارزش کاتالوگ</small>
          <strong className="num">{price(value)}</strong>
          <em>
            مجموع قیمت <span className="num">{toFa(products.length)}</span> کد کالا
          </em>
        </div>
        <Icon name="live" size={20} style={{ opacity: 0.6, flex: 'none' }} />
      </div>

      <div className="stat">
        <div>
          <b className="num">{toFa(products.length)}</b>
          <span>کل محصولات</span>
        </div>
        <div>
          <b className="num" style={{ color: '#1c7a4b' }}>
            {toFa(stock)}
          </b>
          <span>موجود</span>
        </div>
        <div>
          <b className="num" style={{ color: 'var(--muted)' }}>
            {toFa(products.length - stock)}
          </b>
          <span>ناموجود</span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 16, alignItems: 'center' }}>
        <button
          className="btn btn--dark btn--sm"
          onClick={() => {
            const id = actions.addProduct({})
            setQ('')
            toast('محصول جدید ساخته شد')
            setTimeout(() => setEditing(id), 50)
          }}
          style={{ flex: 'none' }}
        >
          <Icon name="plus" size={16} />
          محصول جدید
        </button>
        <div className="search" style={{ flex: 1, padding: '9px 14px' }}>
          <Icon name="search" size={16} style={{ flex: 'none' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو…" aria-label="جست‌وجوی محصول" />
        </div>
        <button className="iconbtn iconbtn--tint" onClick={() => setShowSettings(true)} aria-label="تنظیمات فروشگاه">
          <Icon name="gear" size={18} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="viewtabs" role="group" aria-label="حالت نمایش">
          <button aria-pressed={view === 'list'} onClick={() => pickView('list')}>
            <Icon name="house" size={14} />
            فهرست
          </button>
          <button aria-pressed={view === 'table'} onClick={() => pickView('table')}>
            <Icon name="sliders" size={14} />
            جدول
          </button>
        </div>

        <button className="ghost-pill" onClick={exportCSV}>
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
            download('petnode-template.csv', csvTemplate(), 'text/csv;charset=utf-8')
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

      <p className="note" style={{ textAlign: 'start', margin: '12px 2px 4px' }}>
        <Icon name="live" size={12} style={{ verticalAlign: '-2px', marginLeft: 4, color: 'var(--accent)' }} />
        {isRemote()
          ? 'همگام‌سازی با سرور فعال است — تغییرات روی همه دستگاه‌ها لحظه‌ای اعمال می‌شود.'
          : 'تغییرات بلافاصله ذخیره و در همه تب‌های باز لحظه‌ای اعمال می‌شود.'}
      </p>

      {view === 'table' ? (
        list.length === 0 ? (
          <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 12.5, padding: '30px 0' }}>
            محصولی با این نام پیدا نشد.
          </p>
        ) : (
          <ProductTable list={list} filtered={Boolean(term)} settings={settings} onEdit={setEditing} />
        )
      ) : (
      <div className="rows">
        {list.length === 0 && (
          <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 12.5, padding: '30px 0' }}>
            محصولی با این نام پیدا نشد.
          </p>
        )}

        {list.map((p, i) => (
          <div className={`row-item ${p.inStock ? '' : 'row-item--off'}`} key={p.id}>
            <Img
              src={p.image}
              className="row-item__ic"
              style={{ objectFit: 'contain', padding: 4, background: 'var(--tile)' }}
            />
            <div className="row-item__main">
              <b>
                {p.featured && (
                  <Icon name="star" size={11} style={{ color: 'var(--accent)', verticalAlign: '-1px', marginLeft: 3 }} />
                )}
                {p.name}
              </b>
              <span>
                <span className="num">{price(p.price)}</span>
                <span className="sep">·</span>
                {p.priceUnit || p.pack}
              </span>
            </div>
            <div className="row-item__act">
              {/* ترتیب فقط روی لیست کامل معنی دارد */}
              <button
                className="iconbtn iconbtn--sm"
                onClick={() => actions.move(p.id, -1)}
                disabled={Boolean(term) || i === 0}
                aria-label="انتقال به بالا"
              >
                <Icon name="up" size={16} />
              </button>
              <button
                className="iconbtn iconbtn--sm"
                onClick={() => actions.move(p.id, 1)}
                disabled={Boolean(term) || i === list.length - 1}
                aria-label="انتقال به پایین"
              >
                <Icon name="down" size={16} />
              </button>
              <button
                className="iconbtn iconbtn--sm"
                style={{ color: p.inStock ? '#1c7a4b' : 'var(--muted)' }}
                onClick={() => actions.toggleStock(p.id)}
                aria-label={p.inStock ? 'ناموجود کردن' : 'موجود کردن'}
              >
                <Icon name={p.inStock ? 'check' : 'x'} size={17} />
              </button>
              <button
                className="iconbtn iconbtn--sm iconbtn--accent"
                onClick={() => setEditing(p.id)}
                aria-label={`ویرایش ${p.name}`}
              >
                <Icon name="edit" size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
      )}

      <Sheet open={Boolean(current)} onClose={() => setEditing(null)} title="ویرایش محصول">
        {current && <Editor key={current.id} product={current} onClose={() => setEditing(null)} toast={toast} />}
      </Sheet>

      <Sheet open={showSettings} onClose={() => setShowSettings(false)} title="تنظیمات">
        <Settings settings={settings} onClose={() => setShowSettings(false)} toast={toast} />
      </Sheet>
      </>
      )}
    </>
  )
}
