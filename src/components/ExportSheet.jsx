import { useState } from 'react'
import { download, toFa } from '../lib/format.js'
import { Icon } from './ui.jsx'

/* دریافت کاتالوگ — همان فهرستی که روی صفحه است (دسته و جست‌وجوی فعلی):
   PDF (با فهرست مطالب کلیک‌پذیر و بوکمارک)، CSV (برای اکسل/گوگل‌شیت/نرم‌افزار حسابداری)
   و اکسل قالب‌بندی‌شده. سازندهٔ CSV/اکسل فقط موقع کلیک بارگذاری می‌شود. */
export default function ExportSheet({ list, catalog, title, toast, onPdf }) {
  const [busy, setBusy] = useState('')
  const stamp = new Date().toISOString().slice(0, 10)
  const base = `${catalog.settings.storeName || 'catalog'}-${stamp}`

  const run = async (kind) => {
    setBusy(kind)
    try {
      const [ex, { downloadBlob }] = await Promise.all([import('../lib/exports.js'), import('../lib/xlsx.js')])
      if (kind === 'csv') {
        download(`${base}.csv`, ex.productsCsv(list, catalog), 'text/csv;charset=utf-8')
        toast(`فایل CSV با ${toFa(list.length)} کالا دانلود شد`)
      } else {
        downloadBlob(`${base}.xlsx`, ex.productsXlsx(list, catalog))
        toast(`فایل اکسل با ${toFa(list.length)} کالا دانلود شد`)
      }
    } catch (e) {
      console.warn(e)
      toast('ساخت فایل ناموفق بود')
    }
    setBusy('')
  }

  const options = [
    { id: 'pdf', icon: 'file', title: 'PDF کاتالوگ', text: 'تصویر و قیمت هر کالا، فهرست مطالب و بوکمارک کلیک‌پذیر — مناسب ارسال و چاپ', act: onPdf },
    { id: 'csv', icon: 'grid', title: 'CSV', text: 'فهرست ساده برای اکسل، گوگل‌شیت یا نرم‌افزار حسابداری', act: () => run('csv') },
    { id: 'xlsx', icon: 'chart', title: 'اکسل (xlsx)', text: 'جدول قالب‌بندی‌شده به تفکیک دسته با خلاصهٔ دسته‌ها', act: () => run('xlsx') },
  ]

  return (
    <div className="sheet__scroll">
      <p className="muted" data-stagger style={{ marginTop: 0 }}>
        {title ? <b>{title}</b> : 'همهٔ محصولات'} — <span className="num">{toFa(list.length)}</span> کالا. فایل از همان فهرستی ساخته می‌شود که الان روی صفحه
        می‌بینید.
      </p>
      <div className="exportlist" data-stagger>
        {options.map((o) => (
          <button key={o.id} className="exportopt" onClick={o.act} disabled={Boolean(busy) || !list.length}>
            <span className="exportopt__ic">
              <Icon name={o.icon} size={20} />
            </span>
            <span className="exportopt__txt">
              <b>{o.title}</b>
              <small>{busy === o.id ? 'در حال ساخت…' : o.text}</small>
            </span>
            <Icon name="save" size={17} />
          </button>
        ))}
      </div>
    </div>
  )
}
