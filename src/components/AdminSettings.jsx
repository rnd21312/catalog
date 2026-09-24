import { useRef, useState } from 'react'
import { FONTS, PATTERNS } from '../data/seed.js'
import { actions, purgeAllClients } from '../lib/store.js'
import { download } from '../lib/format.js'
import { hardRefresh } from '../lib/pwa.js'
import { can } from '../lib/shared.js'
import { Accordion, ConfirmButton, Icon, ImagePick, Switch } from './ui.jsx'

const DEFAULT_LOOK = { font: 'vazirmatn', accent: '#e85887', ink: '#251c20', bg: '#fff9fb', pattern: 'paws', cats: true }

/** پاک‌کردن کش مرورگر همهٔ کاربران تا آخرین نسخهٔ سایت به دستشان برسد */
function CachePanel({ purgeAt, toast }) {
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const when = purgeAt ? new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(purgeAt)) : null

  const purge = async () => {
    setBusy(true)
    try {
      await purgeAllClients()
      toast('دستور پاک‌کردن کش فرستاده شد؛ هر دستگاه در چند ثانیه نسخهٔ تازه را می‌گیرد')
      setAsk(false)
    } catch (e) {
      toast(e.message)
    }
    setBusy(false)
  }

  return (
    <div className="panel">
      <div className="panel__head">
        <h3 className="display">به‌روزرسانی و کش</h3>
        {when && <span>آخرین پاک‌سازی: {when}</span>}
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        نسخهٔ جدید سایت خودکار به کاربران می‌رسد. اگر کسی هنوز نسخهٔ قدیمی (تصویر، قیمت یا ظاهر کهنه) می‌بیند، این دکمه کش مرورگر و اپ نصب‌شدهٔ
        <b> همهٔ کاربران </b>
        را پاک می‌کند و صفحه‌شان را با آخرین نسخه دوباره بار می‌کند. سبد خرید و ورود کاربران دست نمی‌خورد.
      </p>
      {ask ? (
        <div className="confirm">
          <p>کش همهٔ کاربران پاک شود؟ صفحهٔ باز آن‌ها یک بار دوباره بار می‌شود.</p>
          <div>
            <button type="button" className="btn btn--danger btn--sm" onClick={purge} disabled={busy}>
              {busy ? '…' : 'بله، پاک کن'}
            </button>
            <button type="button" className="btn btn--light btn--sm" onClick={() => setAsk(false)}>
              انصراف
            </button>
          </div>
        </div>
      ) : (
        <div className="toolbar" style={{ marginTop: 0 }}>
          <button className="btn btn--dark btn--sm" onClick={() => setAsk(true)}>
            <Icon name="refresh" size={15} />
            پاک‌کردن کش همهٔ کاربران
          </button>
          <button className="btn btn--light btn--sm" onClick={hardRefresh}>
            فقط همین دستگاه
          </button>
        </div>
      )}
    </div>
  )
}

export default function AdminSettings({ catalog, toast, admin }) {
  const [s, setS] = useState(catalog.settings)
  const importer = useRef(null)
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value })
  const dirty = JSON.stringify(s) !== JSON.stringify(catalog.settings)

  const doImport = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      actions.replaceAll(JSON.parse(await f.text()))
      toast('کاتالوگ از فایل بازیابی شد')
    } catch (ex) {
      toast(ex.message || 'فایل معتبر نیست')
    }
  }

  return (
    <div className="settings">
      <CachePanel purgeAt={catalog.purgeAt} toast={toast} />

      <div className="panel">
        <div className="panel__head">
          <h3 className="display">هویت فروشگاه</h3>
        </div>
        <div className="row2">
          <label className="field">
            <span>نام فروشگاه</span>
            <input value={s.storeName} onChange={set('storeName')} />
          </label>
          <label className="field">
            <span>واحد پول</span>
            <input value={s.currency} onChange={set('currency')} />
          </label>
        </div>
        <div className="field">
          <span>لوگوی فروشگاه (اگر نگذارید، نام فروشگاه نوشته می‌شود)</span>
          <ImagePick value={s.logo} onChange={(logo) => setS((x) => ({ ...x, logo }))} max={400} opaque={false} toast={toast} label="انتخاب لوگو" />
        </div>
        <label className="field">
          <span>توضیح فروشگاه (زیرعنوان)</span>
          <input value={s.tagline} onChange={set('tagline')} />
        </label>
        <label className="field">
          <span>یادداشت پایین کاتالوگ</span>
          <input value={s.note} onChange={set('note')} />
        </label>
        <label className="field">
          <span>متن «دربارهٔ کاتالوگ» در PDF</span>
          <textarea value={s.pdfIntro || ''} onChange={set('pdfIntro')} style={{ minHeight: 80 }} />
        </label>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h3 className="display">تماس و شبکه‌ها</h3>
        </div>
        <div className="row2">
          <label className="field">
            <span>شماره تماس</span>
            <input value={s.phone} onChange={set('phone')} className="ltr" />
          </label>
          <label className="field">
            <span>واتساپ (با کد کشور)</span>
            <input value={s.whatsapp} onChange={set('whatsapp')} className="ltr" />
          </label>
        </div>
        <div className="row2">
          <label className="field">
            <span>آیدی تلگرام</span>
            <input value={s.telegram} onChange={set('telegram')} className="ltr" />
          </label>
          <label className="field">
            <span>آیدی اینستاگرام</span>
            <input value={s.instagram} onChange={set('instagram')} className="ltr" />
          </label>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h3 className="display">انبار و نقشه</h3>
        </div>
        <div className="row2">
          <label className="field">
            <span>آستانهٔ هشدار موجودی کم</span>
            <input type="number" min="0" value={s.lowStock ?? 5} onChange={(e) => setS({ ...s, lowStock: Number(e.target.value) || 0 })} className="ltr" />
          </label>
          <label className="field">
            <span>آدرس کاشی‌های نقشه</span>
            <input value={s.mapTiles || ''} onChange={set('mapTiles')} className="ltr" style={{ fontSize: 11 }} />
          </label>
        </div>
      </div>

      <div className="acc panel">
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
          <Switch label="استیکرهای گربه در پس‌زمینه" checked={s.cats !== false} onChange={(v) => setS({ ...s, cats: v })} />
          <button className="btn btn--light btn--sm" style={{ marginTop: 8 }} onClick={() => setS({ ...s, ...DEFAULT_LOOK })}>
            <Icon name="refresh" size={15} />
            بازگشت به ظاهر پیش‌فرض
          </button>
        </Accordion>

        {can(admin.role, 'catalog') && (
          <Accordion title="پشتیبان‌گیری و بازنشانی کاتالوگ">
            <p className="muted">فایل پشتیبان شامل محصولات، دسته‌ها، بنرها، پاپ‌آپ‌ها، صفحه‌ها و تنظیمات است؛ سفارش‌ها و حساب‌ها روی سرور جدا نگه داشته می‌شوند.</p>
            <div className="toolbar" style={{ marginTop: 0 }}>
              <button
                className="btn btn--light btn--sm"
                onClick={() => {
                  download(`petnode-${new Date().toISOString().slice(0, 10)}.json`, actions.exportJSON())
                  toast('فایل پشتیبان ساخته شد')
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
            <ConfirmButton
              label="بازنشانی کاتالوگ به نسخهٔ اولیه"
              question="محصولات، دسته‌ها و تنظیمات به نسخهٔ اولیه برگردد؟"
              onConfirm={() => {
                actions.resetToSeed()
                toast('به حالت اولیه برگشت')
              }}
            />
          </Accordion>
        )}
      </div>

      <div className="savebar">
        <button className="btn btn--light" disabled={!dirty} onClick={() => setS(catalog.settings)}>
          بازگردانی
        </button>
        <button
          className="btn btn--dark"
          disabled={!dirty}
          onClick={() => {
            actions.updateSettings(s)
            toast('تنظیمات ذخیره شد')
          }}
        >
          <Icon name="check" size={17} />
          ذخیره تنظیمات
        </button>
      </div>
    </div>
  )
}
