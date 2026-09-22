/* ساخت QR گرافیکی کاتالوگ.
   node scripts/make-qr.mjs [url] [out.svg]

   چرا دستی SVG می‌سازیم و از خروجی آمادهٔ qrcode استفاده نمی‌کنیم:
   آن خروجی مربع‌های تخت است. اینجا ماژول‌ها گرد، چشم‌ها سفارشی،
   رنگ گرادیان برند و وسطش لوگو نشسته — همه با همان توکن‌های رنگ اپ. */

import fs from 'node:fs'
import path from 'node:path'
import QRCode from 'qrcode'
import { DEFAULT_SETTINGS } from '../src/data/seed.js'

const URL_ = process.argv[2] || 'https://catalog-weld-mu.vercel.app'
const OUT = process.argv[3] || 'public/qr.svg'

const ACCENT = '#e6187a'
const DEEP = '#4d0f2c'
const INK = DEFAULT_SETTINGS.ink
const LOGO = 'public/icon-512.png'

/* ---------- ماتریس ---------- */
// سطح H یعنی ۳۰٪ داده قابل بازیابی است؛ همین اجازه می‌دهد وسط QR را
// برای لوگو خالی کنیم بدون اینکه اسکن نشود.
const qr = QRCode.create(URL_, { errorCorrectionLevel: 'H' })
const N = qr.modules.size
const bit = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? 0 : qr.modules.data[r * N + c])

/* ---------- هندسه ---------- */
const W = 1000
const H = 1300
const PLATE = { x: 90, y: 200, w: 820, h: 820, r: 56 }
const PAD = 62
const QZ = PLATE.w - PAD * 2 // ناحیهٔ خود کد
const M = QZ / N // اندازهٔ هر ماژول
const X0 = PLATE.x + PAD
const Y0 = PLATE.y + PAD

// سه چشم مکان‌یاب ۷×۷ + جداکنندهٔ یک‌ماژولی — خودمان می‌کشیم‌شان
const EYES = [
  [0, 0],
  [0, N - 7],
  [N - 7, 0],
]
const inEye = (r, c) => EYES.some(([er, ec]) => r >= er - 1 && r <= er + 7 && c >= ec - 1 && c <= ec + 7)

// پنجرهٔ لوگو — ۷ ماژول در وسط (≈۲۱٪ عرض، خیلی کمتر از سقف ۳۰٪)
const HOLE = 7
const h0 = Math.floor((N - HOLE) / 2)
const inHole = (r, c) => r >= h0 && r < h0 + HOLE && c >= h0 && c < h0 + HOLE

/* ---------- ماژول‌ها ---------- */
const dots = []
for (let r = 0; r < N; r++) {
  for (let c = 0; c < N; c++) {
    if (!bit(r, c) || inEye(r, c) || inHole(r, c)) continue
    const x = X0 + c * M
    const y = Y0 + r * M
    // شعاع نزدیک نصف = دایره؛ کمی کمتر تا کد جامدتر و خواناتر بماند
    dots.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(M)}" height="${f(M)}" rx="${f(M * 0.36)}"/>`)
  }
}

/* ---------- چشم‌ها ---------- */
const eye = (er, ec) => {
  const x = X0 + ec * M
  const y = Y0 + er * M
  const s = M * 7
  return `
    <!-- حلقهٔ بیرونی: stroke روی خط وسط کشیده می‌شود، پس نیم‌ماژول تو می‌بریم
         تا دقیقاً روی حلقهٔ ۷×۷ بنشیند و نسبت ۱:۱:۳:۱:۱ مکان‌یاب به‌هم نخورد -->
    <rect x="${f(x + M / 2)}" y="${f(y + M / 2)}" width="${f(s - M)}" height="${f(s - M)}" rx="${f(M * 1.8)}"
          fill="none" stroke="url(#g)" stroke-width="${f(M)}"/>
    <rect x="${f(x + M * 2)}" y="${f(y + M * 2)}" width="${f(M * 3)}" height="${f(M * 3)}"
          rx="${f(M * 1.05)}" fill="${ACCENT}"/>`
}

/* ---------- لوگو ---------- */
const logo64 = fs.readFileSync(LOGO).toString('base64')
const hx = X0 + h0 * M
const hy = Y0 + h0 * M
const hs = HOLE * M
// خود PNG حاشیه دارد، پس اینجا تقریباً صفر می‌گذاریم
const logoPad = hs * 0.02

/* ---------- کمکی ---------- */
function f(n) {
  return Math.round(n * 100) / 100
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"
     aria-label="کد QR کاتالوگ ${DEFAULT_SETTINGS.storeName}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${ACCENT}"/>
      <stop offset="1" stop-color="${DEEP}"/>
    </linearGradient>
    <linearGradient id="card" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff7fb"/>
      <stop offset="1" stop-color="#ffe4ef"/>
    </linearGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="${INK}" flood-opacity="0.13"/>
    </filter>
    <pattern id="paws" width="118" height="118" patternUnits="userSpaceOnUse">
      <g fill="${ACCENT}" opacity="0.10">
        <ellipse cx="34" cy="44" rx="11" ry="8.5"/>
        <circle cx="19" cy="29" r="4.8"/><circle cx="30" cy="22" r="4.8"/>
        <circle cx="41" cy="23" r="4.8"/><circle cx="50" cy="31" r="4.8"/>
        <ellipse cx="88" cy="98" rx="8" ry="6.4" transform="rotate(22 88 98)"/>
        <circle cx="78" cy="87" r="3.5"/><circle cx="86" cy="82" r="3.5"/><circle cx="94" cy="84" r="3.5"/>
      </g>
    </pattern>
  </defs>

  <rect width="${W}" height="${H}" rx="72" fill="url(#card)"/>
  <rect width="${W}" height="${H}" rx="72" fill="url(#paws)"/>

  <!-- گربهٔ پشت پلاک -->
  <g fill="${ACCENT}" opacity="0.16" transform="translate(742 104) scale(1.5)">
    <path d="M29 40 24 17l21 12z"/><path d="M71 40 76 17 55 29z"/>
    <circle cx="50" cy="43" r="23"/>
    <path d="M32 60h36c6 13 8 23 8 31H24c0-8 2-18 8-31Z"/>
    <g fill="#fff"><circle cx="42" cy="42" r="3.4"/><circle cx="58" cy="42" r="3.4"/><path d="M46 50h8l-4 4-4-4Z"/></g>
  </g>

  <!-- سربرگ -->
  <text x="${W / 2}" y="118" text-anchor="middle" fill="${INK}"
        font-family="Cormorant Garamond, Georgia, 'Times New Roman', serif"
        font-size="62" letter-spacing="14">PETNODE</text>
  <text x="${W / 2}" y="166" text-anchor="middle" fill="${ACCENT}"
        font-family="Vazirmatn, Tahoma, 'Segoe UI', sans-serif" font-size="25"
        direction="rtl">${DEFAULT_SETTINGS.tagline}</text>

  <!-- پلاک سفید؛ ناحیهٔ ساکت QR -->
  <rect x="${PLATE.x}" y="${PLATE.y}" width="${PLATE.w}" height="${PLATE.h}" rx="${PLATE.r}"
        fill="#ffffff" filter="url(#soft)"/>

  <!-- ماژول‌ها -->
  <g fill="url(#g)">
    ${dots.join('\n    ')}
  </g>

  <!-- چشم‌های مکان‌یاب -->
  ${EYES.map(([r, c]) => eye(r, c)).join('')}

  <!-- لوگو در پنجرهٔ وسط -->
  <rect x="${f(hx - M * 0.35)}" y="${f(hy - M * 0.35)}" width="${f(hs + M * 0.7)}" height="${f(hs + M * 0.7)}"
        rx="${f(M * 1.6)}" fill="#ffffff"/>
  <image x="${f(hx + logoPad)}" y="${f(hy + logoPad)}" width="${f(hs - logoPad * 2)}" height="${f(hs - logoPad * 2)}"
         xlink:href="data:image/png;base64,${logo64}" preserveAspectRatio="xMidYMid meet"/>

  <!-- پابرگ -->
  <rect x="${W / 2 - 330}" y="1068" width="660" height="88" rx="44" fill="${INK}"/>
  <text x="${W / 2}" y="1122" text-anchor="middle" fill="#ffffff"
        font-family="ui-monospace, 'SF Mono', Consolas, monospace" font-size="27"
        letter-spacing="0.5">${URL_.replace(/^https?:\/\//, '')}</text>

  <text x="${W / 2}" y="1210" text-anchor="middle" fill="${INK}" opacity="0.62"
        font-family="Vazirmatn, Tahoma, 'Segoe UI', sans-serif" font-size="24" direction="rtl"
        >دوربین گوشی را روی کد بگیرید — کاتالوگ باز می‌شود</text>
</svg>
`

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, svg)
console.log(`${OUT} ساخته شد — ${N}×${N} ماژول، سطح خطا H، ${(svg.length / 1024).toFixed(0)}KB`)
