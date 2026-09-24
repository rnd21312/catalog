import { useState } from 'react'
import { actions, uid } from '../lib/store.js'
import { toFa } from '../lib/format.js'
import { fromLocalInput, inWindow, toLocalInput } from '../lib/shared.js'
import { ConfirmButton, Empty, Icon, Img, ImagePick, RichText, Sheet, Switch } from './ui.jsx'
import { ANIMS, BANNER_SIZES, BannerView, bannerOf, GRID_MODES, PLACEMENTS, SCOPES } from './Banners.jsx'

/* ================================================================ ابزار مشترک */

/** لینک مقصد: دسته، محصول، صفحهٔ داخلی یا آدرس بیرونی */
export function LinkField({ value = '', onChange, catalog }) {
  const kind = value.startsWith('cat:') ? 'cat' : value.startsWith('product:') ? 'product' : value.startsWith('/') ? 'page' : value ? 'url' : 'none'
  const setKind = (k) =>
    onChange(
      k === 'cat' ? `cat:${catalog.categories[0]?.id || ''}` : k === 'product' ? `product:${catalog.products[0]?.id || ''}` : k === 'page' ? '/terms' : k === 'url' ? 'https://' : '',
    )
  return (
    <div className="row2">
      <label className="field">
        <span>با کلیک برود به</span>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="none">هیچ‌جا</option>
          <option value="cat">یک دسته‌بندی</option>
          <option value="product">یک محصول</option>
          <option value="page">صفحهٔ داخلی</option>
          <option value="url">آدرس اینترنتی</option>
        </select>
      </label>
      {kind === 'cat' && (
        <label className="field">
          <span>دسته</span>
          <select value={value.slice(4)} onChange={(e) => onChange(`cat:${e.target.value}`)}>
            {catalog.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === 'product' && (
        <label className="field">
          <span>محصول</span>
          <select value={value.slice(8)} onChange={(e) => onChange(`product:${e.target.value}`)}>
            {catalog.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === 'page' && (
        <label className="field">
          <span>صفحه</span>
          <select value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="/terms">شرایط و قوانین</option>
            <option value="/account">حساب کاربری</option>
          </select>
        </label>
      )}
      {kind === 'url' && (
        <label className="field">
          <span>آدرس</span>
          <input value={value} onChange={(e) => onChange(e.target.value)} className="ltr" placeholder="https://…" />
        </label>
      )}
    </div>
  )
}

function Schedule({ value, onChange }) {
  return (
    <div className="row2">
      <label className="field">
        <span>نمایش از (اختیاری)</span>
        <input type="datetime-local" value={toLocalInput(value.from)} onChange={(e) => onChange({ ...value, from: fromLocalInput(e.target.value) })} />
      </label>
      <label className="field">
        <span>نمایش تا (اختیاری)</span>
        <input type="datetime-local" value={toLocalInput(value.until)} onChange={(e) => onChange({ ...value, until: fromLocalInput(e.target.value) })} />
      </label>
    </div>
  )
}

const stateOf = (x) => (x.active === false ? ['غیرفعال', 'bad'] : inWindow(x) ? ['در حال نمایش', 'ok'] : x.from > Date.now() ? ['زمان‌بندی‌شده', 'new'] : ['منقضی', 'bad'])

/** فهرست مرتب‌پذیر با ویرایشگر در شیت — مشترک بنر و پاپ‌آپ */
function ListManager({ items, listKey, blank, title, render, Editor, catalog, toast, emptyText }) {
  const [edit, setEdit] = useState(null)
  const save = (item) => {
    const exists = items.some((x) => x.id === item.id)
    actions.setList(listKey, exists ? items.map((x) => (x.id === item.id ? item : x)) : [...items, item])
    toast('ذخیره شد')
    setEdit(null)
  }
  const move = (i, d) => {
    const list = [...items]
    ;[list[i], list[i + d]] = [list[i + d], list[i]]
    actions.setList(listKey, list)
  }

  return (
    <>
      <div className="toolbar">
        <button className="btn btn--dark btn--sm" onClick={() => setEdit({ ...blank, id: uid(listKey[0]) })}>
          <Icon name="plus" size={16} />
          {title} جدید
        </button>
      </div>
      {items.length === 0 ? (
        <Empty icon="image" title={`${title}ی ساخته نشده`} text={emptyText} />
      ) : (
        <div className="rows">
          {items.map((x, i) => {
            const [label, tone] = stateOf(x)
            return (
              <div className="row-item" key={x.id}>
                <Img src={x.image} className="row-item__ic row-item__ic--wide" />
                <div className="row-item__main">{render(x)}</div>
                <span className={`pill pill--${tone}`}>{label}</span>
                <div className="row-item__act">
                  <button className="iconbtn iconbtn--sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="بالا">
                    <Icon name="up" size={15} />
                  </button>
                  <button className="iconbtn iconbtn--sm" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="پایین">
                    <Icon name="down" size={15} />
                  </button>
                  <button
                    className="iconbtn iconbtn--sm"
                    onClick={() => actions.setList(listKey, items.map((y) => (y.id === x.id ? { ...y, active: y.active === false } : y)))}
                    aria-label={x.active === false ? 'فعال کردن' : 'غیرفعال کردن'}
                    style={{ color: x.active === false ? 'var(--muted)' : '#1c7a4b' }}
                  >
                    <Icon name="eye" size={15} />
                  </button>
                  <button className="iconbtn iconbtn--sm iconbtn--accent" onClick={() => setEdit(x)} aria-label="ویرایش">
                    <Icon name="edit" size={15} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title={`ویرایش ${title}`}>
        {edit && (
          <Editor
            key={edit.id}
            item={edit}
            catalog={catalog}
            toast={toast}
            onClose={() => setEdit(null)}
            onSave={save}
            onDelete={() => {
              actions.setList(listKey, items.filter((y) => y.id !== edit.id))
              toast('حذف شد')
              setEdit(null)
            }}
          />
        )}
      </Sheet>
    </>
  )
}

function EditorShell({ children, onClose, onSave, onDelete, canSave = true }) {
  return (
    <>
      <div className="sheet__scroll">
        {children}
        <div data-stagger style={{ marginTop: 12 }}>
          <ConfirmButton label="حذف" question="برای همیشه حذف شود؟" onConfirm={onDelete} />
        </div>
      </div>
      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          انصراف
        </button>
        <button className="btn btn--dark" onClick={onSave} disabled={!canSave}>
          <Icon name="check" size={17} />
          ذخیره
        </button>
      </div>
    </>
  )
}

/* ================================================================ دسته‌بندی‌ها */
export function AdminCategories({ catalog, toast }) {
  const { categories, products } = catalog
  const [label, setLabel] = useState('')
  const [del, setDel] = useState(null)
  const [moveTo, setMoveTo] = useState('')
  const count = (id) => products.filter((p) => p.category === id).length

  const update = (id, patch) => actions.setList('categories', categories.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  const move = (i, d) => {
    const list = [...categories]
    ;[list[i], list[i + d]] = [list[i + d], list[i]]
    actions.setList('categories', list)
  }

  return (
    <>
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault()
          const l = label.trim()
          if (!l) return
          if (categories.some((c) => c.label === l)) return toast('این دسته وجود دارد')
          actions.setList('categories', [...categories, { id: uid('c'), label: l }])
          setLabel('')
          toast('دسته ساخته شد')
        }}
      >
        <div className="search">
          <Icon name="grid" size={16} style={{ flex: 'none' }} />
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="نام دستهٔ جدید…" aria-label="نام دستهٔ جدید" />
        </div>
        <button className="btn btn--dark btn--sm" disabled={!label.trim()}>
          <Icon name="plus" size={16} />
          افزودن
        </button>
      </form>

      <p className="muted">ترتیب همین‌جا ترتیب نمایش در فروشگاه، PDF و اکسل است. دستهٔ پنهان در فروشگاه دیده نمی‌شود ولی محصولاتش در «همه» می‌مانند.</p>

      <div className="rows">
        {categories.map((c, i) => (
          <div className={`row-item ${c.hidden ? 'row-item--off' : ''}`} key={c.id}>
            <span className="catcount num">{toFa(count(c.id))}</span>
            <div className="row-item__main">
              <input className="cell-input" value={c.label} onChange={(e) => update(c.id, { label: e.target.value })} aria-label="نام دسته" />
            </div>
            <div className="row-item__act">
              <button className="iconbtn iconbtn--sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="بالا">
                <Icon name="up" size={15} />
              </button>
              <button className="iconbtn iconbtn--sm" disabled={i === categories.length - 1} onClick={() => move(i, 1)} aria-label="پایین">
                <Icon name="down" size={15} />
              </button>
              <button
                className="iconbtn iconbtn--sm"
                onClick={() => update(c.id, { hidden: !c.hidden })}
                aria-label={c.hidden ? 'نمایش' : 'پنهان'}
                style={{ color: c.hidden ? 'var(--muted)' : '#1c7a4b' }}
              >
                <Icon name="eye" size={15} />
              </button>
              <button
                className="iconbtn iconbtn--sm"
                disabled={categories.length < 2}
                onClick={() => {
                  setDel(c)
                  setMoveTo(categories.find((x) => x.id !== c.id)?.id || '')
                }}
                aria-label="حذف"
              >
                <Icon name="trash" size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {del && (
        <div className="bulkbar" style={{ background: '#fdeaf0', marginTop: 14 }}>
          <p>
            دستهٔ «{del.label}» حذف شود؟ {count(del.id) > 0 && <>{toFa(count(del.id))} محصولش به این دسته منتقل می‌شوند:</>}
          </p>
          {count(del.id) > 0 && (
            <select className="cell-input cell-select" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              {categories
                .filter((x) => x.id !== del.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
            </select>
          )}
          <button
            className="btn btn--danger btn--sm"
            onClick={() => {
              actions.removeCategory(del.id, moveTo)
              toast('دسته حذف شد')
              setDel(null)
            }}
          >
            بله، حذف
          </button>
          <button className="btn btn--light btn--sm" onClick={() => setDel(null)}>
            انصراف
          </button>
        </div>
      )}
    </>
  )
}

/* ================================================================ بنرها */
const blankBanner = bannerOf({
  title: '',
  subtitle: '',
  cta: '',
  badge: '',
  image: '',
  alt: '',
  bg: '',
  link: '',
  active: true,
  from: null,
  until: null,
})

/** «کجا و چطور» یک بنر در یک خط — برای فهرست پنل */
const bannerWhere = (b, catalog) => {
  const x = bannerOf(b)
  const where =
    x.placement === 'grid'
      ? x.gridMode === 'every'
        ? `هر ${toFa(x.gridAt)} محصول`
        : x.gridMode === 'random'
          ? 'بین محصولات، جای تصادفی'
          : `بعد از محصول ${toFa(x.gridAt)}`
      : x.placement === 'floating'
        ? `شناور بعد از ${toFa(x.floatDelay)} ثانیه`
        : PLACEMENTS[x.placement]
  const scope = x.scope === 'cats' ? (x.cats || []).map((id) => catalog.categories.find((c) => c.id === id)?.label).filter(Boolean).join('، ') || 'هیچ دسته‌ای' : SCOPES[x.scope]
  return `${BANNER_SIZES[x.size]?.label} · ${where} · ${scope}`
}

function BannerEditor({ item, catalog, toast, onClose, onSave, onDelete }) {
  const [b, setB] = useState(() => bannerOf(item))
  const set = (k, num) => (e) => setB({ ...b, [k]: num ? Math.max(0, Number(e.target.value) || 0) : e.target.value })
  const size = BANNER_SIZES[b.size]
  const toggleCat = (id) => setB({ ...b, cats: b.cats.includes(id) ? b.cats.filter((x) => x !== id) : [...b.cats, id] })

  return (
    <EditorShell onClose={onClose} onSave={() => onSave(b)} onDelete={onDelete} canSave={Boolean(b.image || b.title)}>
      {/* پیش‌نمایش زنده — همان کامپوننتی که در فروشگاه رندر می‌شود */}
      <div className={`bnpreview bnpreview--${b.placement === 'floating' ? 'float' : b.size}`} data-stagger aria-hidden="true">
        {b.image || b.title ? (
          <BannerView b={b.placement === 'floating' ? { ...b, size: b.image && !b.title ? 'strip' : 'float' } : b} ctx={{}} reveal={false} />
        ) : (
          <span>پیش‌نمایش بنر اینجا دیده می‌شود</span>
        )}
      </div>

      <fieldset className="box" data-stagger>
        <legend>اندازه</legend>
        <div className="seg seg--sizes">
          {Object.entries(BANNER_SIZES).map(([k, v]) => (
            <button key={k} type="button" className={b.size === k ? 'on' : ''} onClick={() => setB({ ...b, size: k })} aria-pressed={b.size === k}>
              <span className={`szprev szprev--${k}`} />
              <b>{v.label}</b>
              <small>{v.hint}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <div data-stagger>
        <ImagePick
          value={b.image}
          onChange={(image) => setB((x) => ({ ...x, image }))}
          max={b.size === 'card' ? 900 : 1600}
          toast={toast}
          wide={b.size !== 'card'}
          label={`تصویر بنر (${size?.hint})`}
        />
      </div>

      <fieldset className="box" data-stagger>
        <legend>جای نمایش</legend>
        <div className="row2">
          <label className="field">
            <span>کجا</span>
            <select value={b.placement} onChange={set('placement')}>
              {Object.entries(PLACEMENTS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>در کدام صفحه‌ها</span>
            <select value={b.scope} onChange={set('scope')}>
              {Object.entries(SCOPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>

        {b.scope === 'cats' && (
          <div className="devpick" role="group" aria-label="دسته‌ها">
            {catalog.categories.map((c) => (
              <button type="button" key={c.id} className={`chip ${b.cats.includes(c.id) ? 'chip--on' : ''}`} aria-pressed={b.cats.includes(c.id)} onClick={() => toggleCat(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
        )}

        {b.placement === 'grid' && (
          <div className="row2">
            <label className="field">
              <span>چیدمان بین محصولات</span>
              <select value={b.gridMode} onChange={set('gridMode')}>
                {Object.entries(GRID_MODES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {b.gridMode !== 'random' && (
              <label className="field">
                <span>{b.gridMode === 'every' ? 'هر چند محصول' : 'بعد از محصول شمارهٔ'}</span>
                <input type="number" min={b.gridMode === 'every' ? 1 : 0} max="500" value={b.gridAt} onChange={set('gridAt', true)} className="ltr" />
              </label>
            )}
          </div>
        )}

        {b.placement === 'floating' && (
          <>
            <div className="row2">
              <label className="field">
                <span>ظاهر شدن بعد از (ثانیه)</span>
                <input type="number" min="0" max="300" value={b.floatDelay} onChange={set('floatDelay', true)} className="ltr" />
              </label>
              <label className="field">
                <span>بسته شدن خودکار (ثانیه، ۰ = دستی)</span>
                <input type="number" min="0" max="300" value={b.floatDuration} onChange={set('floatDuration', true)} className="ltr" />
              </label>
            </div>
            <label className="field">
              <span>تکرار</span>
              <select value={b.floatFreq} onChange={set('floatFreq')}>
                <option value="session">یک بار در هر بازدید</option>
                <option value="always">هر بار باز شدن صفحه</option>
              </select>
            </label>
          </>
        )}
        {b.placement === 'top' && b.size === 'hero' && <p className="field__hint">چند بنر «بزرگ» بالای صفحه با هم یک اسلایدر می‌شوند و هر ۵ ثانیه ورق می‌خورند.</p>}
      </fieldset>

      <fieldset className="box" data-stagger>
        <legend>متن روی بنر (اختیاری)</legend>
        <div className="row2">
          <label className="field">
            <span>تیتر</span>
            <input value={b.title} onChange={set('title')} placeholder="حراج پاییزه" />
          </label>
          <label className="field">
            <span>زیرتیتر</span>
            <input value={b.subtitle} onChange={set('subtitle')} placeholder="تا ٪۳۰ تخفیف" />
          </label>
        </div>
        <div className="row2">
          <label className="field">
            <span>متن دکمه</span>
            <input value={b.cta} onChange={set('cta')} placeholder="مشاهده" />
          </label>
          <label className="field">
            <span>برچسب کوچک</span>
            <input value={b.badge} onChange={set('badge')} placeholder="فقط این هفته" />
          </label>
        </div>
        <div className="row2">
          <label className="field">
            <span>رنگ متن</span>
            <select value={b.tone} onChange={set('tone')}>
              <option value="dark">تیره (روی زمینهٔ روشن)</option>
              <option value="light">سفید (روی تصویر/زمینهٔ تیره)</option>
            </select>
          </label>
          <label className="colorpick" style={{ alignSelf: 'end', marginBottom: 14 }}>
            <input type="color" value={b.bg || '#fde8ef'} onChange={set('bg')} />
            <span>رنگ زمینه</span>
          </label>
        </div>
        <label className="field">
          <span>متن جایگزین تصویر (برای نابینایان)</span>
          <input value={b.alt} onChange={set('alt')} placeholder="مثلاً ظرف غذای گربه با ٪۲۰ تخفیف" />
        </label>
      </fieldset>

      <div data-stagger>
        <label className="field">
          <span>انیمیشن ورود</span>
          <select value={b.anim} onChange={set('anim')}>
            {Object.entries(ANIMS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <LinkField value={b.link} onChange={(link) => setB({ ...b, link })} catalog={catalog} />
        <Schedule value={b} onChange={setB} />
        <Switch label="فعال" checked={b.active !== false} onChange={(v) => setB({ ...b, active: v })} />
      </div>
    </EditorShell>
  )
}

export function AdminBanners({ catalog, toast }) {
  return (
    <>
      <p className="muted">
        هر بنر اندازه و جای خودش را دارد: اسلایدر بزرگ بالای صفحه، نوار کم‌ارتفاع، هم‌اندازهٔ کارت محصول یا دو خانه بین محصولات، تمام‌صفحه، یا شناور با تایمر
        بالای نوار پایین. می‌توانید فقط در صفحهٔ اول، همه‌جا یا فقط در دسته‌های خاص نمایشش دهید.
      </p>
      <ListManager
        items={catalog.banners}
        listKey="banners"
        blank={blankBanner}
        title="بنر"
        Editor={BannerEditor}
        catalog={catalog}
        toast={toast}
        emptyText="برای کمپین‌ها و معرفی دسته‌ها بنر بسازید."
        render={(b) => (
          <>
            <b>{b.title || b.alt || 'بنر بدون تیتر'}</b>
            <span>{bannerWhere(b, catalog)}</span>
          </>
        )}
      />
    </>
  )
}

/* ================================================================ پاپ‌آپ */
const blankPopup = {
  image: '',
  alt: '',
  link: '',
  layout: 'center',
  trigger: 'delay',
  delay: 3,
  scrollPct: 40,
  duration: 0,
  frequency: 'session',
  audience: 'all',
  active: true,
  from: null,
  until: null,
}

const LAYOUTS = { center: 'وسط صفحه', sheet: 'کشویی از پایین', full: 'تمام‌صفحه', corner: 'گوشهٔ صفحه (کوچک)' }
const FREQ = { always: 'هر بار باز شدن سایت', session: 'یک بار در هر بازدید', daily: 'روزی یک بار', once: 'فقط یک بار برای همیشه' }
const AUD = { all: 'همه', guests: 'فقط مهمان‌ها', users: 'فقط مشتریان واردشده' }

function PopupEditor({ item, catalog, toast, onClose, onSave, onDelete }) {
  const [p, setP] = useState(item)
  const set = (k, num) => (e) => setP({ ...p, [k]: num ? Number(e.target.value) || 0 : e.target.value })
  return (
    <EditorShell onClose={onClose} onSave={() => onSave(p)} onDelete={onDelete} canSave={Boolean(p.image)}>
      <div data-stagger>
        <ImagePick value={p.image} onChange={(image) => setP((x) => ({ ...x, image }))} max={1100} toast={toast} label="تصویر پاپ‌آپ" />
        {!p.image && <p className="field__hint">بدون تصویر پاپ‌آپ نمایش داده نمی‌شود.</p>}
      </div>

      <label className="field" data-stagger>
        <span>متن جایگزین تصویر (برای دسترس‌پذیری)</span>
        <input value={p.alt} onChange={set('alt')} placeholder="مثلاً ٪۲۰ تخفیف همهٔ ظرف‌ها" />
      </label>

      <fieldset className="box" data-stagger>
        <legend>مدل نمایش</legend>
        <div className="seg">
          {Object.entries(LAYOUTS).map(([k, v]) => (
            <button key={k} type="button" className={p.layout === k ? 'on' : ''} onClick={() => setP({ ...p, layout: k })}>
              <span className={`seg__prev seg__prev--${k}`} />
              {v}
            </button>
          ))}
        </div>
        <label className="field" style={{ marginTop: 10 }}>
          <span>مدت نمایش (ثانیه، ۰ = تا کاربر ببندد)</span>
          <input type="number" min="0" max="120" value={p.duration} onChange={set('duration', true)} className="ltr" />
        </label>
      </fieldset>

      <fieldset className="box" data-stagger>
        <legend>شرط نمایش</legend>
        <div className="row2">
          <label className="field">
            <span>زمان ظاهر شدن</span>
            <select value={p.trigger} onChange={set('trigger')}>
              <option value="delay">چند ثانیه بعد از ورود</option>
              <option value="scroll">بعد از اسکرول صفحه</option>
            </select>
          </label>
          {p.trigger === 'scroll' ? (
            <label className="field">
              <span>درصد اسکرول</span>
              <input type="number" min="1" max="100" value={p.scrollPct} onChange={set('scrollPct', true)} className="ltr" />
            </label>
          ) : (
            <label className="field">
              <span>تأخیر (ثانیه)</span>
              <input type="number" min="0" max="120" value={p.delay} onChange={set('delay', true)} className="ltr" />
            </label>
          )}
        </div>
        <div className="row2">
          <label className="field">
            <span>تکرار</span>
            <select value={p.frequency} onChange={set('frequency')}>
              {Object.entries(FREQ).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>مخاطب</span>
            <select value={p.audience} onChange={set('audience')}>
              {Object.entries(AUD).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Schedule value={p} onChange={setP} />
      </fieldset>

      <div data-stagger>
        <LinkField value={p.link} onChange={(link) => setP({ ...p, link })} catalog={catalog} />
        <Switch label="فعال" checked={p.active !== false} onChange={(v) => setP({ ...p, active: v })} />
        <p className="field__hint">از چند پاپ‌آپ فعال، در هر بار باز شدن سایت فقط اولینِ واجد شرایط (به ترتیب فهرست) نمایش داده می‌شود.</p>
      </div>
    </EditorShell>
  )
}

export function AdminPopups({ catalog, toast }) {
  return (
    <ListManager
      items={catalog.popups}
      listKey="popups"
      blank={blankPopup}
      title="پاپ‌آپ"
      Editor={PopupEditor}
      catalog={catalog}
      toast={toast}
      emptyText="یک تصویر تبلیغاتی بسازید و زمان، مدل و شرط نمایشش را تعیین کنید."
      render={(p) => (
        <>
          <b>{p.alt || 'پاپ‌آپ تصویری'}</b>
          <span>
            {LAYOUTS[p.layout]} · {p.trigger === 'scroll' ? `اسکرول ٪${toFa(p.scrollPct)}` : `${toFa(p.delay)} ثانیه`} · {FREQ[p.frequency]} · {AUD[p.audience]}
          </span>
        </>
      )}
    />
  )
}

/* ================================================================ صفحهٔ شرایط */
export function AdminPages({ catalog, toast }) {
  const page = catalog.pages.terms
  const [d, setD] = useState({ title: page.title, body: page.body })
  const [tab, setTab] = useState('edit')
  const dirty = d.title !== page.title || d.body !== page.body

  return (
    <>
      <p className="muted">
        این متن در صفحهٔ «شرایط و قوانین خرید» (<span className="ltr">/terms</span>)، لینک صفحهٔ محصول و تأیید پیش از ثبت سفارش نمایش داده می‌شود. نحو ساده:
        <code> ## تیتر</code>، <code>- مورد فهرست</code>، <code>**پررنگ**</code> و یک خط خالی بین پاراگراف‌ها.
      </p>
      <label className="field">
        <span>عنوان صفحه</span>
        <input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      </label>
      <div className="viewtabs" role="group" style={{ marginBottom: 10 }}>
        <button aria-pressed={tab === 'edit'} onClick={() => setTab('edit')}>
          ویرایش
        </button>
        <button aria-pressed={tab === 'preview'} onClick={() => setTab('preview')}>
          پیش‌نمایش
        </button>
      </div>
      {tab === 'edit' ? (
        <textarea className="editor-area" value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
      ) : (
        <div className="page page--preview">
          <h1 className="display">{d.title}</h1>
          <RichText text={d.body} />
        </div>
      )}
      <div className="toolbar">
        <button
          className="btn btn--dark"
          disabled={!dirty || !d.title.trim()}
          onClick={() => {
            actions.setPage('terms', { title: d.title.trim(), body: d.body })
            toast('صفحهٔ شرایط منتشر شد')
          }}
        >
          <Icon name="check" size={17} />
          انتشار
        </button>
        <a className="btn btn--light" href="/terms" target="_blank" rel="noopener">
          مشاهده در سایت
        </a>
        {page.updatedAt > 0 && (
          <span className="muted">آخرین انتشار: {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(page.updatedAt))}</span>
        )}
      </div>
    </>
  )
}
