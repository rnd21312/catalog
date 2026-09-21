/* کاتالوگ روی دیتابیس ورسل (Upstash Redis از مارکت‌پلیس ورسل).
   قرارداد همانی است که src/lib/store.js انتظار دارد:
     GET  /api/catalog        → کل سند JSON
     PUT  /api/catalog        → ذخیرهٔ سند (فقط با کلید ادمین)
   بدون وابستگی — REST خود Upstash با fetch صدا زده می‌شود.

   ponytail: کل کاتالوگ یک کلید است، نه جدول. برای این حجم داده درست است؛
   اگر روزی هزاران محصول شد، به Postgres با یک ردیف در هر محصول مهاجرت کنید. */

const KEY = 'petnode:catalog'

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || ''
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || ''

const headers = { Authorization: `Bearer ${TOKEN}` }

async function readDoc() {
  const res = await fetch(`${URL_}/get/${KEY}`, { headers, cache: 'no-store' })
  if (!res.ok) throw new Error(`redis get ${res.status}`)
  const { result } = await res.json()
  if (!result) return null
  return typeof result === 'string' ? JSON.parse(result) : result
}

async function writeDoc(doc) {
  const res = await fetch(`${URL_}/set/${KEY}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(doc),
  })
  if (!res.ok) throw new Error(`redis set ${res.status}`)
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')

  // بدون دیتابیس، اپ لوکال-فرست کار می‌کند؛ کلاینت این پاسخ را بی‌صدا رد می‌کند
  if (!URL_ || !TOKEN) {
    return res.status(501).json({ error: 'دیتابیس وصل نیست — KV_REST_API_URL/TOKEN را ست کنید' })
  }

  try {
    if (req.method === 'GET') {
      return res.status(200).json((await readDoc()) || { rev: 0 })
    }

    if (req.method === 'PUT') {
      const key = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
      if (!process.env.ADMIN_KEY || key !== process.env.ADMIN_KEY) {
        return res.status(401).json({ error: 'کلید ادمین معتبر نیست' })
      }

      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
      if (!body || !Array.isArray(body.products)) {
        return res.status(400).json({ error: 'سند معتبر نیست' })
      }

      // نسخهٔ قدیمی‌تر نباید روی جدیدتر بنویسد (دو ادمین هم‌زمان)
      const cur = await readDoc()
      if (cur && Number(cur.rev) > Number(body.rev)) {
        return res.status(409).json({ error: 'نسخهٔ جدیدتری روی سرور هست', rev: cur.rev })
      }

      await writeDoc(body)
      return res.status(200).json({ ok: true, rev: body.rev })
    }

    res.setHeader('Allow', 'GET, PUT')
    return res.status(405).json({ error: 'متد پشتیبانی نمی‌شود' })
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) })
  }
}
