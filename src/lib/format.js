const FA = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

export const toFa = (v) => String(v).replace(/\d/g, (d) => FA[+d])

export const price = (n) =>
  n > 0 ? toFa(new Intl.NumberFormat('en-US').format(n)) : '—'

/** فشرده‌سازی و تبدیل فایل تصویر به data-URL برای ذخیره در کاتالوگ */
export function fileToImage(file, max = 900, opaque = true) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('فایل تصویر معتبر نیست'))
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * scale)
        c.height = Math.round(img.height * scale)
        const ctx = c.getContext('2d')
        // لوگو با opaque=false شفافیتش را نگه می‌دارد
        if (opaque) {
          ctx.fillStyle = '#fff'
          ctx.fillRect(0, 0, c.width, c.height)
        }
        ctx.drawImage(img, 0, 0, c.width, c.height)
        resolve(c.toDataURL('image/webp', 0.82))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function download(name, text, type = 'application/json;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
