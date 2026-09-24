// آیکون تک‌رنگ نوار وضعیت اندروید برای اعلان‌ها (رد پنجهٔ سفید روی زمینهٔ شفاف).
// اندروید فقط کانال آلفای badge را می‌خواند؛ آیکون رنگی به مربع سفید تبدیل می‌شد.
//   node scripts/make-badge.mjs  →  public/badge-96.png
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const S = 96
// بیضی‌ها: [cx, cy, rx, ry, چرخش]
const shapes = [
  [48, 62, 21, 17, 0], // کف پنجه
  [22, 38, 8.5, 11, -0.35],
  [38, 24, 9, 12, -0.1],
  [58, 24, 9, 12, 0.1],
  [74, 38, 8.5, 11, 0.35],
]
const inside = (x, y) =>
  shapes.some(([cx, cy, rx, ry, a]) => {
    const dx = x - cx
    const dy = y - cy
    const u = dx * Math.cos(a) + dy * Math.sin(a)
    const v = -dx * Math.sin(a) + dy * Math.cos(a)
    return (u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1
  })

const raw = Buffer.alloc(S * (S * 4 + 1))
for (let y = 0; y < S; y++) {
  raw[y * (S * 4 + 1)] = 0 // فیلتر None
  for (let x = 0; x < S; x++) {
    // ۴×۴ نمونه برای لبهٔ نرم
    let hit = 0
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) hit += inside(x + (i + 0.5) / 4, y + (j + 0.5) / 4)
    const o = y * (S * 4 + 1) + 1 + x * 4
    raw[o] = raw[o + 1] = raw[o + 2] = 255
    raw[o + 3] = Math.round((hit / 16) * 255)
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4)
  c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(S, 0)
ihdr.writeUInt32BE(S, 4)
ihdr[8] = 8 // عمق بیت
ihdr[9] = 6 // RGBA
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
])
writeFileSync(new URL('../public/badge-96.png', import.meta.url), png)
console.log('public/badge-96.png', png.length, 'bytes')
