import { lazy, Suspense } from 'react'
import { toFa } from '../lib/format.js'
import { Icon } from './ui.jsx'

// Leaflet فقط در همین فرم لازم است — جدا بارگذاری می‌شود تا کاتالوگ سبک بماند
const MapPicker = lazy(() => import('./MapPicker.jsx'))

export const emptyAddress = { label: '', text: '', plate: '', floor: '', unit: '', note: '', lat: null, lng: null }

export const addressLine = (a) =>
  [a.text, a.plate && `پلاک ${a.plate}`, a.floor && `طبقه ${a.floor}`, a.unit && `واحد ${a.unit}`].filter(Boolean).join('، ')

/** فرم نشانی + نقشه — مشترک بین تسویه و پنل مشتری */
export default function AddressForm({ value, onChange, errors = {}, tiles, withLabel }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })
  const geo = value.lat ? { lat: value.lat, lng: value.lng } : null

  return (
    <>
      {withLabel && (
        <label className="field" data-stagger>
          <span>عنوان نشانی</span>
          <input value={value.label} onChange={set('label')} placeholder="مثلاً فروشگاه، انبار، منزل" />
        </label>
      )}

      <div data-stagger>
        <Suspense fallback={<div className="sk" style={{ height: 312, borderRadius: 'var(--r-lg)' }} />}>
          <MapPicker value={geo} onChange={(g) => onChange({ ...value, ...g })} tiles={tiles} />
        </Suspense>
        {errors.geo && <span className="field__err">{errors.geo}</span>}
        {geo && (
          <p className="geoline">
            <Icon name="pin" size={12} />
            <span className="num">{toFa(geo.lat)}</span>، <span className="num">{toFa(geo.lng)}</span>
          </p>
        )}
      </div>

      <label className={`field ${errors.text ? 'field--err' : ''}`} data-stagger>
        <span>نشانی کامل</span>
        <textarea value={value.text} onChange={set('text')} placeholder="شهر، خیابان، کوچه…" style={{ minHeight: 84 }} />
        {errors.text && <span className="field__err">{errors.text}</span>}
      </label>

      <div className="row2" data-stagger>
        <label className="field">
          <span>پلاک</span>
          <input value={value.plate} onChange={set('plate')} inputMode="numeric" />
        </label>
        <label className="field">
          <span>طبقه</span>
          <input value={value.floor} onChange={set('floor')} inputMode="numeric" />
        </label>
        <label className="field">
          <span>واحد</span>
          <input value={value.unit} onChange={set('unit')} inputMode="numeric" />
        </label>
      </div>

      <label className="field" data-stagger>
        <span>توضیح برای پیک (اختیاری)</span>
        <input value={value.note} onChange={set('note')} placeholder="مثلاً زنگ دوم، تحویل به نگهبانی" />
      </label>
    </>
  )
}
