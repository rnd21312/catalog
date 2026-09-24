// نویسندهٔ مینیمال XLSX بدون وابستگی — برای خروجی «پریمیوم» اکسل.
// CSV ذاتاً رنگ و قالب ندارد؛ این فایل همان داده را با سربرگ رنگی، ردیف دسته‌بندی،
// قالب عدد، جمع با فرمول، فیلتر، سطر ثابت، نمای راست‌به‌چپ، لینک قابل کلیک
// و تنظیم چاپ A4 می‌سازد. zip با روش store (بدون فشرده‌سازی) — فایل‌ها کوچک‌اند.

const enc = new TextEncoder()

/* ---------------- zip (store) ---------------- */
const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
const crc32 = (buf) => {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function zip(files) {
  const parts = []
  const central = []
  let offset = 0
  for (const [name, text] of files) {
    const data = typeof text === 'string' ? enc.encode(text) : text
    const nameB = enc.encode(name)
    const crc = crc32(data)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // نام UTF-8
    local.setUint32(14, crc, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, data.length, true)
    local.setUint16(26, nameB.length, true)
    parts.push(new Uint8Array(local.buffer), nameB, data)

    const cd = new DataView(new ArrayBuffer(46))
    cd.setUint32(0, 0x02014b50, true)
    cd.setUint16(4, 20, true)
    cd.setUint16(6, 20, true)
    cd.setUint16(8, 0x0800, true)
    cd.setUint32(16, crc, true)
    cd.setUint32(20, data.length, true)
    cd.setUint32(24, data.length, true)
    cd.setUint16(28, nameB.length, true)
    cd.setUint32(42, offset, true)
    central.push(new Uint8Array(cd.buffer), nameB)
    offset += 30 + nameB.length + data.length
  }
  const cdSize = central.reduce((s, b) => s + b.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, cdSize, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

/* ---------------- استایل‌ها ---------------- */
const x = (s) =>
  String(s ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const argb = (hex) => 'FF' + String(hex || '#000000').replace('#', '').toUpperCase().padStart(6, '0').slice(-6)

/** رجیستری استایل: توصیف → اندیس cellXfs، با حذف تکراری */
function styleRegistry(fontName) {
  const fonts = [`<font><sz val="10"/><name val="${x(fontName)}"/></font>`]
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
  const numFmts = []
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']
  const cache = new Map()
  const idx = (list, item) => {
    const i = list.indexOf(item)
    return i >= 0 ? i : list.push(item) - 1
  }
  const fmtId = (code) => {
    const builtIn = { General: 0, '0': 1, '#,##0': 3 }
    if (code in builtIn) return builtIn[code]
    const i = numFmts.findIndex((f) => f.code === code)
    if (i >= 0) return numFmts[i].id
    const id = 164 + numFmts.length
    numFmts.push({ id, code })
    return id
  }

  function style({ bold, italic, size = 10, color = '#251C20', fill, fmt = 'General', align = 'right', wrap, border = true, underline } = {}) {
    const key = JSON.stringify(arguments[0] || {})
    if (cache.has(key)) return cache.get(key)
    const font = `<font>${bold ? '<b/>' : ''}${italic ? '<i/>' : ''}${underline ? '<u/>' : ''}<sz val="${size}"/><color rgb="${argb(color)}"/><name val="${x(fontName)}"/></font>`
    const fontId = idx(fonts, font)
    const fillId = fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(fill)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0
    const xf =
      `<xf numFmtId="${fmtId(fmt)}" fontId="${fontId}" fillId="${fillId}" borderId="${border ? 1 : 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1">` +
      `<alignment horizontal="${align}" vertical="center" readingOrder="2"${wrap ? ' wrapText="1"' : ''}/></xf>`
    const id = xfs.push(xf) - 1
    cache.set(key, id)
    return id
  }

  const xml = () =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    (numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.map((f) => `<numFmt numFmtId="${f.id}" formatCode="${x(f.code)}"/>`).join('')}</numFmts>` : '') +
    `<fonts count="${fonts.length}">${fonts.join('')}</fonts>` +
    `<fills count="${fills.length}">${fills.join('')}</fills>` +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border><left style="thin"><color rgb="FFEEDDE4"/></left><right style="thin"><color rgb="FFEEDDE4"/></right><top style="thin"><color rgb="FFEEDDE4"/></top><bottom style="thin"><color rgb="FFEEDDE4"/></bottom><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

  return { style, xml }
}

export const colName = (i) => {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/* ---------------- کتاب کار ---------------- */
/**
 * sheets: [{
 *   name, title, subtitle,
 *   columns: [{ header, key, width, type: 'text'|'money'|'int'|'pct'|'link'|'status', total?: 'sum'|'count' }],
 *   groups: [{ label, rows: [obj] }]   ← ردیف‌ها دسته‌بندی‌شده؛ برای بی‌دسته یک گروه با label خالی
 *   footer
 * }]
 * row[key] برای ستون link: { url, text }؛ برای status: { text, ok }
 */
export function workbook({ sheets, theme = {} }) {
  const accent = theme.accent || '#E85887'
  const ink = theme.ink || '#251C20'
  const soft = theme.soft || '#FDE8EF'
  const zebra = '#FFF7FA'
  const { style, xml: stylesXml } = styleRegistry(theme.font || 'Tahoma')

  const S = {
    title: style({ bold: true, size: 18, color: '#FFFFFF', fill: accent, border: false }),
    sub: style({ size: 10, color: '#75666C', fill: soft, border: false }),
    head: style({ bold: true, color: '#FFFFFF', fill: ink, align: 'center', wrap: true }),
    group: style({ bold: true, size: 11, color: ink, fill: soft }),
    totalL: style({ bold: true, fill: '#F3E9EE' }),
    foot: style({ italic: true, size: 9, color: '#75666C', border: false }),
  }
  const cellStyle = (type, z, ok) => {
    const fill = z ? zebra : undefined
    if (type === 'money') return style({ fmt: '#,##0', fill, align: 'left' })
    if (type === 'int') return style({ fmt: '#,##0', fill, align: 'center' })
    if (type === 'pct') return style({ fmt: '0"٪"', fill, align: 'center', color: accent, bold: true })
    if (type === 'link') return style({ fill, color: '#1F5FBF', underline: true, align: 'center' })
    if (type === 'status') return style({ fill, align: 'center', bold: true, color: ok ? '#1C7A4B' : '#C2334D' })
    return style({ fill, wrap: true })
  }
  const totalStyle = (type) => style({ bold: true, fill: '#F3E9EE', fmt: type === 'money' || type === 'int' ? '#,##0' : 'General', align: type === 'money' ? 'left' : 'center' })

  const sheetXml = (sh) => {
    const cols = sh.columns
    const last = colName(cols.length - 1)
    const rows = []
    let r = 0
    const merges = []
    const row = (cells, ht) => {
      r++
      rows.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells.join('')}</row>`)
      return r
    }
    const txt = (c, v, s) => `<c r="${colName(c)}${r + 1}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`
    const num = (c, v, s) => `<c r="${colName(c)}${r + 1}" s="${s}"><v>${Number(v) || 0}</v></c>`
    const fx = (c, f, s) => `<c r="${colName(c)}${r + 1}" s="${s}"><f>${x(f)}</f></c>`
    const blank = (c, s) => `<c r="${colName(c)}${r + 1}" s="${s}"/>`

    // سربرگ
    row([txt(0, sh.title, S.title), ...cols.slice(1).map((_, i) => blank(i + 1, S.title))], 36)
    merges.push(`A1:${last}1`)
    row([txt(0, sh.subtitle || '', S.sub), ...cols.slice(1).map((_, i) => blank(i + 1, S.sub))], 22)
    merges.push(`A2:${last}2`)
    const headRow = row(cols.map((c, i) => txt(i, c.header, S.head)), 28)

    const firstData = headRow + 1
    let z = false
    for (const g of sh.groups) {
      if (g.label) {
        row([txt(0, g.label, S.group), ...cols.slice(1).map((_, i) => blank(i + 1, S.group))], 24)
        merges.push(`A${r}:${last}${r}`)
      }
      for (const o of g.rows) {
        z = !z
        row(
          cols.map((c, i) => {
            const v = o[c.key]
            const s = cellStyle(c.type, z, v?.ok)
            if (v == null || v === '') return blank(i, s)
            if (c.type === 'money' || c.type === 'int' || c.type === 'pct') return num(i, v, s)
            if (c.type === 'link') return fx(i, `HYPERLINK("${String(v.url).replace(/"/g, '""')}","${String(v.text).replace(/"/g, '""')}")`, s)
            if (c.type === 'status') return txt(i, v.text, s)
            return txt(i, v, s)
          }),
          20,
        )
      }
    }
    const lastData = r

    // جمع با فرمول تا اگر کسی در اکسل عددی را عوض کرد، جمع هم درست بماند
    if (cols.some((c) => c.total)) {
      row(
        cols.map((c, i) => {
          const L = colName(i)
          if (c.total === 'sum') return fx(i, `SUBTOTAL(109,${L}${firstData}:${L}${lastData})`, totalStyle(c.type))
          if (c.total === 'count') return fx(i, `SUBTOTAL(103,${L}${firstData}:${L}${lastData})`, totalStyle('int'))
          return i === 0 ? txt(i, 'جمع', S.totalL) : blank(i, S.totalL)
        }),
        24,
      )
    }
    if (sh.footer) {
      r++ // یک سطر فاصله
      const fr = row([txt(0, sh.footer, S.foot)])
      merges.push(`A${fr}:${last}${fr}`)
    }

    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
      `<dimension ref="A1:${last}${r}"/>` +
      `<sheetViews><sheetView rightToLeft="1" workbookViewId="0" zoomScale="110"><pane ySplit="${headRow}" topLeftCell="A${headRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<sheetFormatPr defaultRowHeight="18"/>` +
      `<cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width || 14}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData>${rows.join('')}</sheetData>` +
      `<autoFilter ref="A${headRow}:${last}${lastData}"/>` +
      (merges.length && cols.length > 1 ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '') +
      `<printOptions horizontalCentered="1"/>` +
      `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/>` +
      `<pageSetup paperSize="9" orientation="${cols.length > 7 ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>` +
      `<headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter>` +
      `</worksheet>`
    )
  }

  const safeName = (n, i) => (String(n || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Sheet${i + 1}`)
  const names = sheets.map((s, i) => safeName(s.name, i))
  const headRowOf = 3

  const files = [
    [
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join('')}</Types>`,
    ],
    [
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${names
        .map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('')}</sheets><definedNames>${names
        .map((n, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${x(n.replace(/'/g, "''"))}'!$${headRowOf}:$${headRowOf}</definedName>`)
        .join('')}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]
  // styles بعد از ساخت شیت‌ها — رجیستری حالا کامل است
  files.push(['xl/styles.xml', stylesXml()])
  return zip(files)
}

export function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
