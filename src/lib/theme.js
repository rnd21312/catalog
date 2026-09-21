// ظاهر فروشگاه از تنظیمات ادمین: رنگ‌ها و فونت روی :root نوشته می‌شوند
// و بقیهٔ استایل‌شیت که همین توکن‌ها را مصرف می‌کند خودش به‌روز می‌شود.

import { useEffect } from 'react'
import { FONTS } from '../data/seed.js'

/** #e85887 → "232 88 135" برای rgb(var(--x) / a) */
const rgb = (hex) => {
  const h = String(hex || '').replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return Number.isNaN(n) ? null : `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`
}

const FONT_LINK_ID = 'petnode-font'

export function useTheme(settings) {
  const { accent, ink, bg, font } = settings

  useEffect(() => {
    const root = document.documentElement.style
    const set = (k, v) => (v ? root.setProperty(k, v) : root.removeProperty(k))

    set('--accent', accent)
    set('--ink', ink)
    set('--bg', bg)
    set('--accent-rgb', rgb(accent))
    set('--ink-rgb', rgb(ink))
    // مشتق‌ها با color-mix — نیازی به محاسبهٔ دستی سایه‌روشن نیست
    set('--accent-soft', accent && `color-mix(in srgb, ${accent} 14%, #fff)`)
    set('--tile', accent && `color-mix(in srgb, ${accent} 8%, #fff)`)
    set('--line', accent && `color-mix(in srgb, ${accent} 16%, #fff)`)
    set('--muted', ink && `color-mix(in srgb, ${ink} 62%, #fff)`)

    // نوار وضعیت موبایل همرنگ پس‌زمینه بماند
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta && bg) meta.setAttribute('content', bg)
  }, [accent, ink, bg])

  useEffect(() => {
    const pick = FONTS.find((f) => f.id === font) || FONTS[0]
    const root = document.documentElement.style
    root.setProperty('--font-ui', `'${pick.family}', Vazirmatn, system-ui, sans-serif`)
    // تیترها هم همین فونت را بگیرند؛ سریف لاتین فقط برای گلیف‌های انگلیسی می‌ماند
    root.setProperty('--font-display', `'Cormorant Garamond', '${pick.family}', Vazirmatn, serif`)

    if (!pick.gf) return
    let link = document.getElementById(FONT_LINK_ID)
    if (!link) {
      link = document.createElement('link')
      link.id = FONT_LINK_ID
      link.rel = 'stylesheet'
      document.head.appendChild(link)
    }
    link.href = `https://fonts.googleapis.com/css2?family=${pick.gf}&display=swap`
  }, [font])
}
