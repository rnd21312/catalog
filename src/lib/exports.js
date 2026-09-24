// خروجی‌های اکسل «پریمیوم» و CSV برای پنل مدیریت
import { discountPercent, finalPrice, isAvailable, ORDER_STATUS, stockOf } from './shared.js'
import { workbook } from './xlsx.js'

const today = () => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' }).format(new Date())
const fmtDate = (ts) => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts))

/** محصولات را دسته‌به‌دسته گروه می‌کند (به ترتیب دسته‌ها در پنل) */
export function byCategory(products, categories) {
  const known = new Set(categories.map((c) => c.id))
  return [
    ...categories.map((c) => ({ label: c.label, rows: products.filter((p) => p.category === c.id) })),
    { label: 'سایر', rows: products.filter((p) => !known.has(p.category)) },
  ].filter((g) => g.rows.length)
}

export function productsXlsx(products, { categories, settings }) {
  const site = location.origin
  const cats = byCategory(products, categories)
  const groups = cats.map((g) => ({
    label: `${g.label}  (${g.rows.length} کالا)`,
    rows: g.rows.map((p) => {
      const stock = stockOf(p)
      return {
        id: p.id,
        name: p.name,
        pack: p.pack,
        unit: p.priceUnit,
        price: p.price,
        off: discountPercent(p) || '',
        final: finalPrice(p),
        stock: stock ?? '',
        status: { text: isAvailable(p) ? 'موجود' : 'ناموجود', ok: isAvailable(p) },
        featured: p.featured ? 'ویژه' : '',
        desc: p.description,
        link: { url: `${site}/?p=${encodeURIComponent(p.id)}`, text: 'مشاهده' },
      }
    }),
  }))

  return workbook({
    theme: { accent: settings.accent, ink: settings.ink },
    sheets: [
      {
        name: 'کاتالوگ',
        title: `${settings.storeName} — کاتالوگ محصولات`,
        subtitle: `${settings.tagline} · ${today()} · ${products.length} کالا · قیمت‌ها به ${settings.currency}`,
        columns: [
          { header: 'کد', key: 'id', width: 16 },
          { header: 'نام کالا', key: 'name', width: 34 },
          { header: 'بسته‌بندی', key: 'pack', width: 15 },
          { header: 'قیمت برای', key: 'unit', width: 17 },
          { header: 'قیمت پایه', key: 'price', type: 'money', width: 15 },
          { header: 'تخفیف', key: 'off', type: 'pct', width: 9 },
          { header: 'قیمت نهایی', key: 'final', type: 'money', width: 15 },
          { header: 'موجودی انبار', key: 'stock', type: 'int', width: 12, total: 'sum' },
          { header: 'وضعیت', key: 'status', type: 'status', width: 11 },
          { header: 'ویژه', key: 'featured', width: 8 },
          { header: 'توضیحات', key: 'desc', width: 52 },
          { header: 'سفارش آنلاین', key: 'link', type: 'link', width: 13 },
        ],
        groups,
        footer: settings.note,
      },
      {
        name: 'خلاصهٔ دسته‌ها',
        title: 'خلاصه به تفکیک دسته',
        subtitle: today(),
        columns: [
          { header: 'دسته', key: 'label', width: 26 },
          { header: 'تعداد کالا', key: 'count', type: 'int', width: 12, total: 'sum' },
          { header: 'موجود', key: 'inStock', type: 'int', width: 10, total: 'sum' },
          { header: 'ناموجود', key: 'out', type: 'int', width: 10, total: 'sum' },
          { header: 'تخفیف‌دار', key: 'sale', type: 'int', width: 11, total: 'sum' },
          { header: 'کمترین قیمت', key: 'min', type: 'money', width: 15 },
          { header: 'بیشترین قیمت', key: 'max', type: 'money', width: 15 },
        ],
        groups: [
          {
            label: '',
            rows: cats.map((g) => {
              const prices = g.rows.map((p) => finalPrice(p))
              const ok = g.rows.filter(isAvailable).length
              return {
                label: g.label,
                count: g.rows.length,
                inStock: ok,
                out: g.rows.length - ok,
                sale: g.rows.filter((p) => discountPercent(p) > 0).length,
                min: Math.min(...prices),
                max: Math.max(...prices),
              }
            }),
          },
        ],
      },
    ],
  })
}

const statusLabel = (id) => ORDER_STATUS.find((s) => s.id === id)?.label || id

export function ordersXlsx(orders, { settings }) {
  const groups = ORDER_STATUS.map((s) => {
    const rows = orders.filter((o) => o.status === s.id)
    return {
      label: `${s.label}  (${rows.length} سفارش)`,
      rows: rows.map((o) => ({
        code: o.code,
        date: fmtDate(o.createdAt),
        name: `${o.customer.firstName} ${o.customer.lastName}`,
        phone: o.customer.phone,
        type: o.userId ? 'عضو' : 'مهمان',
        address: [o.address.text, o.address.plate && `پلاک ${o.address.plate}`, o.address.unit && `واحد ${o.address.unit}`]
          .filter(Boolean)
          .join('، '),
        items: o.items.length,
        packs: o.items.reduce((n, i) => n + i.qty, 0),
        subtotal: o.subtotal ?? o.total,
        discount: o.discount || 0,
        total: o.total,
        map: o.address.lat ? { url: `https://www.google.com/maps?q=${o.address.lat},${o.address.lng}`, text: 'نقشه' } : '',
      })),
    }
  }).filter((g) => g.rows.length)

  const lines = orders.flatMap((o) =>
    o.items.map((i) => ({
      code: o.code,
      date: fmtDate(o.createdAt),
      status: statusLabel(o.status),
      name: i.name,
      unit: i.priceUnit || i.pack,
      qty: i.qty,
      price: i.price,
      sum: i.price * i.qty,
    })),
  )

  return workbook({
    theme: { accent: settings.accent, ink: settings.ink },
    sheets: [
      {
        name: 'سفارش‌ها',
        title: `${settings.storeName} — گزارش سفارش‌ها`,
        subtitle: `${today()} · ${orders.length} سفارش · مبالغ به ${settings.currency}`,
        columns: [
          { header: 'کد', key: 'code', width: 10 },
          { header: 'تاریخ', key: 'date', width: 17 },
          { header: 'مشتری', key: 'name', width: 20 },
          { header: 'موبایل', key: 'phone', width: 14 },
          { header: 'نوع', key: 'type', width: 8 },
          { header: 'نشانی', key: 'address', width: 44 },
          { header: 'اقلام', key: 'items', type: 'int', width: 8 },
          { header: 'بسته', key: 'packs', type: 'int', width: 8, total: 'sum' },
          { header: 'جمع کالا', key: 'subtotal', type: 'money', width: 15, total: 'sum' },
          { header: 'تخفیف', key: 'discount', type: 'money', width: 12, total: 'sum' },
          { header: 'مبلغ نهایی', key: 'total', type: 'money', width: 15, total: 'sum' },
          { header: 'موقعیت', key: 'map', type: 'link', width: 9 },
        ],
        groups,
      },
      {
        name: 'اقلام فروش',
        title: 'ریز اقلام سفارش‌ها',
        subtitle: today(),
        columns: [
          { header: 'کد سفارش', key: 'code', width: 11 },
          { header: 'تاریخ', key: 'date', width: 17 },
          { header: 'وضعیت', key: 'status', width: 12 },
          { header: 'کالا', key: 'name', width: 34 },
          { header: 'قیمت برای', key: 'unit', width: 16 },
          { header: 'تعداد', key: 'qty', type: 'int', width: 8, total: 'sum' },
          { header: 'قیمت واحد', key: 'price', type: 'money', width: 14 },
          { header: 'جمع', key: 'sum', type: 'money', width: 15, total: 'sum' },
        ],
        groups: [{ label: '', rows: lines }],
      },
    ],
  })
}

const esc = (v) => {
  const s = v == null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV کاتالوگ برای مشتری — همان فهرستی که روی صفحه است، به ترتیب دسته‌ها، با BOM برای اکسل */
export function productsCsv(products, { categories, settings }) {
  const site = location.origin
  const head = ['کد کالا', 'نام کالا', 'دسته', 'بسته‌بندی', 'قیمت برای', 'قیمت پایه', 'تخفیف ٪', 'قیمت نهایی', 'واحد پول', 'وضعیت', 'توضیحات', 'لینک سفارش']
  const rows = byCategory(products, categories).flatMap((g) =>
    g.rows.map((p) =>
      [
        p.id.toUpperCase(),
        p.name,
        g.label,
        p.pack,
        p.priceUnit,
        p.price,
        discountPercent(p) || '',
        finalPrice(p),
        settings.currency,
        isAvailable(p) ? 'موجود' : 'ناموجود',
        p.description,
        `${site}/?p=${encodeURIComponent(p.id)}`,
      ]
        .map(esc)
        .join(','),
    ),
  )
  return '﻿' + [head.map(esc).join(','), ...rows].join('\r\n')
}

/** CSV سفارش‌ها با BOM (بدون BOM اکسل فارسی را به‌هم می‌ریزد) */
export function ordersCsv(orders) {
  const head = ['کد', 'تاریخ', 'وضعیت', 'نام', 'شماره', 'نشانی', 'پلاک', 'طبقه', 'واحد', 'lat', 'lng', 'اقلام', 'جمع کالا', 'تخفیف', 'مبلغ نهایی']
  const rows = orders.map((o) =>
    [
      o.code,
      fmtDate(o.createdAt),
      statusLabel(o.status),
      `${o.customer.firstName} ${o.customer.lastName}`,
      o.customer.phone,
      o.address.text,
      o.address.plate,
      o.address.floor,
      o.address.unit,
      o.address.lat,
      o.address.lng,
      o.items.map((i) => `${i.name} × ${i.qty}`).join(' | '),
      o.subtotal ?? o.total,
      o.discount || 0,
      o.total,
    ]
      .map(esc)
      .join(','),
  )
  return '﻿' + [head.map(esc).join(','), ...rows].join('\r\n')
}
