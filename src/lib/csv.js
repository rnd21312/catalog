// CSV برای مدیریت انبوه کاتالوگ.
// بدون وابستگی — پارسر کامل نقل‌قول/کاما/خط‌جدید در همین فایل است.

import { CATEGORIES } from '../data/seed.js'
import { toFa } from './format.js'

export const CSV_COLUMNS = ['id', 'name', 'category', 'pack', 'priceUnit', 'price', 'inStock', 'featured', 'description', 'image']

const HEADERS_FA = {
  id: 'کد',
  name: 'نام',
  category: 'دسته',
  pack: 'بسته‌بندی',
  priceUnit: 'قیمت برای',
  price: 'قیمت',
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
export function toCSV(products) {
  const head = CSV_COLUMNS.map((c) => esc(HEADERS_FA[c])).join(',')
  const rows = products.map((p) =>
    CSV_COLUMNS.map((c) => {
      if (c === 'inStock' || c === 'featured') return p[c] ? '1' : '0'
      // برچسب فارسی در اکسل قابل ویرایش‌تر از شناسه است؛ ورودی هر دو را می‌پذیرد
      if (c === 'category') return esc(CATEGORIES.find((x) => x.id === p.category)?.label || p.category)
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

/** ارقام فارسی و عربی را به لاتین تبدیل می‌کند */
export const toEn = (s) =>
  String(s)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

const truthy = (v) => {
  const s = toEn(v).trim().toLowerCase()
  return ['1', 'true', 'yes', 'بله', 'دارد', 'موجود', 'y'].includes(s)
}

const catId = (v) => {
  const s = String(v).trim()
  const byId = CATEGORIES.find((c) => c.id === s && c.id !== 'all')
  if (byId) return byId.id
  const byLabel = CATEGORIES.find((c) => c.label === s && c.id !== 'all')
  return byLabel ? byLabel.id : null
}

/**
 * CSV را به تغییرات کاتالوگ تبدیل می‌کند.
 * سطرهایی که `id` آن‌ها در کاتالوگ هست به‌روزرسانی، بقیه اضافه می‌شوند.
 * برمی‌گرداند: { rows, errors } تا صدا زننده بتواند گزارش بدهد.
 */
export function csvToProducts(text, existing) {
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

    const category = index.category != null && get('category') ? catId(get('category')) : null
    if (index.category != null && get('category') && !category) {
      errors.push(`سطر ${toFa(line)}: دسته‌بندی «${get('category')}» شناخته نشد`)
      return
    }

    rows.push({
      id: id || null,
      isNew: !prev,
      patch: {
        name,
        category: category || prev?.category || 'grooming',
        pack: get('pack') || prev?.pack || 'تکی',
        priceUnit: get('priceUnit') || prev?.priceUnit || '',
        price: rawPrice ? Number(rawPrice) : (prev?.price ?? 0),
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
export const csvTemplate = () =>
  toCSV([
    {
      id: '',
      name: 'نام محصول',
      category: 'نظافت و گرومینگ',
      pack: 'بسته ۱۲ تایی',
      priceUnit: 'هر بسته ۱۲ تایی',
      price: 1200000,
      inStock: true,
      featured: false,
      description: 'توضیح کوتاه محصول',
      image: '/products/lint-roller.webp',
    },
  ])
