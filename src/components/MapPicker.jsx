import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { lastPosition } from '../lib/pwa.js'
import { Icon } from './ui.jsx'

/* انتخاب موقعیت با الگوی «سنجاق ثابت وسط»:
   نقشه حرکت می‌کند و سنجاق سر جایش می‌ماند. روی موبایل از کشیدن
   یک مارکر خیلی دقیق‌تر و راحت‌تر است. */
const TEHRAN = [35.6892, 51.389]

export default function MapPicker({ value, onChange, tiles }) {
  const box = useRef(null)
  const map = useRef(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (map.current || !box.current) return

    // موقعیتی که کاربر در شروع اجازه داده، نقطهٔ شروع نقشه است
    const near = lastPosition()
    const start = value?.lat ? [value.lat, value.lng] : near ? [near.lat, near.lng] : TEHRAN
    const m = L.map(box.current, {
      center: start,
      zoom: value?.lat || near ? 16 : 12,
      zoomControl: false,
      attributionControl: true,
    })
    L.tileLayer(tiles || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(m)
    L.control.zoom({ position: 'topleft' }).addTo(m)

    const report = () => {
      const c = m.getCenter()
      onChange({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) })
    }
    m.on('moveend', report)
    map.current = m

    // اندازهٔ کانتینر وقتی داخل شیت باز می‌شود هنوز صفر است
    const t = setTimeout(() => m.invalidateSize(), 250)
    return () => {
      clearTimeout(t)
      m.off('moveend', report)
      m.remove()
      map.current = null
    }
    // فقط یک بار ساخته می‌شود؛ onChange در ref نگه داشته نمی‌شود چون
    // فقط روی moveend صدا زده می‌شود و مقدار تازه را از نقشه می‌خواند
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const locate = () => {
    if (!navigator.geolocation) return setErr('مرورگر شما موقعیت‌یابی ندارد.')
    setBusy(true)
    setErr('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false)
        map.current?.setView([pos.coords.latitude, pos.coords.longitude], 17)
      },
      () => {
        setBusy(false)
        setErr('دسترسی به موقعیت داده نشد — روی نقشه دستی انتخاب کنید.')
      },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  return (
    <div className="mapwrap">
      <div ref={box} className="mapbox" />
      <div className="mappin" aria-hidden="true">
        <svg width="34" height="44" viewBox="0 0 34 44" fill="none">
          <path
            d="M17 43s13-14.4 13-25A13 13 0 1 0 4 18c0 10.6 13 25 13 25Z"
            fill="#e85887"
            stroke="#fff"
            strokeWidth="2.5"
          />
          <circle cx="17" cy="17.5" r="4.6" fill="#fff" />
        </svg>
      </div>

      <button type="button" className="maplocate" onClick={locate} disabled={busy}>
        <Icon name="live" size={15} />
        {busy ? 'در حال یافتن…' : 'موقعیت فعلی من'}
      </button>

      <div className="mapfoot">
        {err ? (
          <span style={{ color: '#c2185b' }}>{err}</span>
        ) : (
          <span>سنجاق را با حرکت‌دادن نقشه روی محل تحویل تنظیم کنید.</span>
        )}
      </div>
    </div>
  )
}
