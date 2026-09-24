// CSV برای مدیریت انبوه کاتالوگ.
// بدون وابستگی — پارسر کامل نقل‌قول/کاما/خط‌جدید در همین فایل است.

import { DEFAULT_CATEGORIES } from '../data/seed.js'
import { toFa } from './format.js'
import { toEn } from './shared.js'

export { toEn }

export const CSV_COLUMNS = ['id', 'name', 'category', 'pack', 'priceUnit', 'price', 'discount', 'stock', 'inStock', 'featured', 'description', 'image']

const HEADERS_FA = {
  id: 'کد',
  name: 'نام',
  category: 'دسته',
  pack: 'بسته‌بندی',
  priceUnit: 'قیمت برای',
  price: 'قیمت',
  discount: 'تخفیف٪',
  stock: 'موجودی انبار',
  inStock: 'موجود',
  featured: 'ویژه',
  description: 'توضیحات',
  image: 'تصویر',
}

const esc = (v) => {
  const s = v == null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** خروجی CSV با BOM — بدون BOM اکسل فارسی را به‌هم می‌ریزد. */
export function toCSV(products, categories = DEFAULT_CATEGORIES) {
  const head = CSV_COLUMNS.map((c) => esc(HEADERS_FA[c])).join(',')
  const rows = products.map((p) =>
    CSV_COLUMNS.map((c) => {
      if (c === 'inStock' || c === 'featured') return p[c] ? '1' : '0'
      // برچسب فارسی در اکسل قابل ویرایش‌تر از شناسه است؛ ورودی هر دو را می‌پذیرد
      if (c === 'category') return esc(categories.find((x) => x.id === p.category)?.label || p.category)
      // فقط تخفیف درصدی در CSV رفت‌وبرگشت دارد؛ تخفیف مبلغی از پنل تنظیم می‌شود
      if (c === 'discount') return p.discount?.type === 'percent' ? esc(p.discount.value) : ''
      if (c === 'stock') return p.stock == null || p.stock === '' ? '' : esc(p.stock)
      return esc(p[c])
    }).join(','),
  )
  return '﻿' + [head, ...rows].join('\r\n')
}

/** پارس CSV به آرایه‌ای از آرایه‌ها. از نقل‌قول و "" پشتیبانی می‌کند. */
export function parseCSV(text) {
  const src = text.replace(/^﻿/, '')
  const rows = []
  let row = []
  let field = ''
  let quoted = false

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]

    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      quoted = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      // \r\n به‌صورت یک پایان‌خط شمرده می‌شود
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const truthy = (v) => {
  const s = toEn(v).trim().toLowerCase()
  return ['1', 'true', 'yes', 'بله', 'دارد', 'موجود', 'y'].includes(s)
}

const catId = (v, categories) => {
  const s = String(v).trim()
  const hit = categories.find((c) => c.id === s) || categories.find((c) => c.label === s)
  return hit ? hit.id : null
}

/**
 * CSV را به تغییرات کاتالوگ تبدیل می‌کند.
 * سطرهایی که `id` آن‌ها در کاتالوگ هست به‌روزرسانی، بقیه اضافه می‌شوند.
 * برمی‌گرداند: { rows, errors } تا صدا زننده بتواند گزارش بدهد.
 */
export function csvToProducts(text, existing, categories = DEFAULT_CATEGORIES) {
  const table = parseCSV(text)
  if (!table.length) throw new Error('فایل خالی است')

  const header = table[0].map((h) => h.trim())
  // ستون‌ها با نام انگلیسی یا فارسی شناسایی می‌شوند
  const index = {}
  CSV_COLUMNS.forEach((key) => {
    let i = header.indexOf(key)
    if (i < 0) i = header.indexOf(HEADERS_FA[key])
    if (i >= 0) index[key] = i
  })

  if (index.name == null) throw new Error('ستون «نام» در فایل پیدا نشد')

  const known = new Map(existing.map((p) => [p.id, p]))
  const rows = []
  const errors = []

  table.slice(1).forEach((cells, n) => {
    const line = n + 2
    const get = (k) => (index[k] == null ? '' : (cells[index[k]] ?? '').trim())

    const name = get('name')
    if (!name) {
      errors.push(`سطر ${toFa(line)}: نام خالی است`)
      return
    }

    const rawPrice = toEn(get('price')).replace(/[^\d]/g, '')
    if (index.price != null && get('price') && !rawPrice) {
      errors.push(`سطر ${toFa(line)}: قیمت نامعتبر است`)
      return
    }

    const id = get('id')
    const prev = id ? known.get(id) : null

    const category = index.category != null && get('category') ? catId(get('category'), categories) : null
    if (index.category != null && get('category') && !category) {
      errors.push(`سطر ${toFa(line)}: دسته‌بندی «${get('category')}» شناخته نشد`)
      return
    }

    const rawDisc = toEn(get('discount')).replace(/[^\d.]/g, '')
    const rawStock = toEn(get('stock')).replace(/[^\d]/g, '')

    rows.push({
      id: id || null,
      isNew: !prev,
      patch: {
        name,
        category: category || prev?.category || categories[0]?.id || 'misc',
        pack: get('pack') || prev?.pack || 'تکی',
        priceUnit: get('priceUnit') || prev?.priceUnit || '',
        price: rawPrice ? Number(rawPrice) : (prev?.price ?? 0),
        discount:
          index.discount == null
            ? (prev?.discount ?? null)
            : Number(rawDisc) > 0
              ? { type: 'percent', value: Math.min(100, Number(rawDisc)) }
              : null,
        stock: index.stock == null ? (prev?.stock ?? null) : rawStock === '' ? null : Number(rawStock),
        inStock: index.inStock != null ? truthy(get('inStock')) : (prev?.inStock ?? true),
        featured: index.featured != null ? truthy(get('featured')) : (prev?.featured ?? false),
        description: index.description != null ? get('description') : (prev?.description ?? ''),
        image: index.image != null && get('image') ? get('image') : (prev?.image ?? ''),
      },
    })
  })

  return { rows, errors }
}

/** قالب نمونه برای کسی که از صفر شروع می‌کند */
export const csvTemplate = (categories = DEFAULT_CATEGORIES) =>
  toCSV([
    {
      id: '',
      name: 'نام محصول',
      category: categories[0]?.id || 'grooming',
      pack: 'بسته ۱۲ تایی',
      priceUnit: 'هر بسته ۱۲ تایی',
      price: 1200000,
      discount: { type: 'percent', value: 10 },
      stock: 40,
      inStock: true,
      featured: false,
      description: 'توضیح کوتاه محصول',
      image: '/products/lint-roller.webp',
    },
  ], categories)
