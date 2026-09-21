// بررسی سریع پارسر CSV:  node src/lib/csv.test.mjs
import assert from 'node:assert/strict'
import { parseCSV, toCSV, toEn, csvToProducts } from './csv.js'

/* --- پارسر --- */
assert.deepEqual(parseCSV('a,b\n1,2'), [['a', 'b'], ['1', '2']])

// کاما داخل نقل‌قول نباید فیلد را بشکند
assert.deepEqual(parseCSV('a,b\n"x,y",2'), [['a', 'b'], ['x,y', '2']])

// نقل‌قول فرار ("")
assert.deepEqual(parseCSV('a\n"say ""hi"""'), [['a'], ['say "hi"']])

// خط جدید داخل فیلد نقل‌قول‌شده
assert.deepEqual(parseCSV('a,b\n"line1\nline2",2'), [['a', 'b'], ['line1\nline2', '2']])

// CRLF و سطر خالی انتهایی
assert.deepEqual(parseCSV('a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']])

/* --- ارقام --- */
assert.equal(toEn('۲,۰۵۰,۰۰۰'), '2,050,000')
assert.equal(toEn('٤٥٦'), '456')

/* --- رفت و برگشت --- */
const products = [
  { id: 'p1', name: 'برس، با بخار', category: 'grooming', pack: 'بسته ۶ تایی', price: 1500000, inStock: true, featured: false, description: 'خط ۱\nخط ۲', image: '/a.webp' },
  { id: 'p2', name: 'ظرف "ساده"', category: 'bowl', pack: 'تکی', price: 700000, inStock: false, featured: true, description: '', image: '' },
]
const csv = toCSV(products)
assert.ok(csv.startsWith('﻿'), 'BOM برای اکسل لازم است')

const { rows, errors } = csvToProducts(csv, products)
assert.equal(errors.length, 0)
assert.equal(rows.length, 2)
assert.equal(rows[0].isNew, false)
assert.equal(rows[0].patch.name, 'برس، با بخار')
assert.equal(rows[0].patch.price, 1500000)
assert.equal(rows[0].patch.inStock, true)
assert.equal(rows[1].patch.name, 'ظرف "ساده"')
assert.equal(rows[1].patch.inStock, false)
assert.equal(rows[1].patch.featured, true)

/* --- سطر جدید + قیمت فارسی + دسته با برچسب --- */
const added = csvToProducts(
  '﻿کد,نام,دسته,قیمت\r\n,محصول تازه,اسباب‌بازی,"۹۹۰,۰۰۰"',
  products,
)
assert.equal(added.errors.length, 0)
assert.equal(added.rows[0].isNew, true)
assert.equal(added.rows[0].patch.price, 990000)
assert.equal(added.rows[0].patch.category, 'toy')

/* --- خطاها --- */
const bad = csvToProducts('نام,دسته\r\n,فلان\r\nمحصول,دستهٔ ناموجود', products)
assert.equal(bad.rows.length, 0)
assert.equal(bad.errors.length, 2)

assert.throws(() => csvToProducts('کد,قیمت\r\n1,2', products), /نام/)

console.log('csv: همه بررسی‌ها گذشت ✓')
