import { useEffect, useMemo, useState } from 'react'
import { api, useApi } from '../lib/api.js'
import { download, price, toFa } from '../lib/format.js'
import { ROLES } from '../lib/shared.js'
import { Empty, Icon, SkeletonRows } from './ui.jsx'

/* گزارش فعالیت مدیران — فقط مالک.
   هر ورود (موفق و ناموفق)، خروج و هر تغییری که مدیری داده، با زمان، IP و دستگاه.
   رکوردها روی سرور ثبت می‌شوند و از پنل قابل حذف یا ویرایش نیستند. */

export const ACTIONS = {
  'auth.login': ['ورود به پنل', 'lock', 'auth'],
  'auth.fail': ['ورود ناموفق', 'shield', 'auth'],
  'auth.logout': ['خروج از پنل', 'logout', 'auth'],
  'auth.password': ['تغییر رمز', 'lock', 'auth'],
  'auth.setup': ['راه‌اندازی پنل', 'shield', 'auth'],
  'catalog.update': ['ویرایش کاتالوگ', 'box', 'catalog'],
  'system.purge': ['پاک‌کردن کش کاربران', 'refresh', 'system'],
  'admin.create': ['ساخت مدیر', 'shield', 'admin'],
  'admin.update': ['ویرایش مدیر', 'shield', 'admin'],
  'admin.delete': ['حذف مدیر', 'trash', 'admin'],
  'admin.revoke': ['خروج اجباری مدیر', 'logout', 'admin'],
  'user.update': ['ویرایش مشتری', 'users', 'user'],
  'user.delete': ['حذف مشتری', 'trash', 'user'],
  'order.status': ['تغییر وضعیت سفارش', 'bag', 'order'],
  'order.delete': ['حذف سفارش', 'trash', 'order'],
  'coupon.save': ['ذخیرهٔ کوپن', 'percent', 'coupon'],
  'coupon.delete': ['حذف کوپن', 'trash', 'coupon'],
  'notify.send': ['ارسال اعلان', 'megaphone', 'notify'],
  'notify.edit': ['ویرایش اعلان', 'edit', 'notify'],
  'notify.delete': ['حذف اعلان', 'trash', 'notify'],
  'device.block': ['قطع اعلان دستگاه', 'bell', 'device'],
  'device.unblock': ['فعال‌سازی اعلان دستگاه', 'bell', 'device'],
  'device.delete': ['حذف دستگاه', 'trash', 'device'],
  'device.test': ['اعلان آزمایشی', 'bell', 'device'],
  'device.rename': ['نام‌گذاری دستگاه', 'edit', 'device'],
}
const GROUPS = {
  '': 'همه',
  auth: 'ورود و خروج',
  catalog: 'کاتالوگ',
  order: 'سفارش‌ها',
  user: 'مشتریان',
  admin: 'مدیران',
  notify: 'اعلان‌ها',
  device: 'دستگاه‌ها',
  coupon: 'کوپن',
  system: 'سیستم',
}
const RANGES = { 1: 'امروز', 7: '۷ روز', 30: '۳۰ روز', 0: 'همه' }
const PAGE = 60

const fmtDay = (ts) => new Intl.DateTimeFormat('fa-IR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ts))
const fmtTime = (ts) => new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(ts))
const fmtFull = (ts) => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts))
const labelOf = (a) => ACTIONS[a] || [a, 'file', 'system']
const startOf = (days) => (days ? new Date().setHours(0, 0, 0, 0) - (days - 1) * 86400000 : 0)

/** جزئیات قابل‌باز شدن: فهرست محصولات تغییرکرده با قیمت قبل/بعد و … */
function Meta({ meta }) {
  if (!meta) return null
  return (
    <div className="alog__meta">
      {meta.productsChanged?.map((p, i) => (
        <div key={i}>
          <b>{p.name}</b>: {p.fields.join('، ')}
          {p.price && (
            <span className="num">
              {' '}
              ({price(p.price[0])} ← {price(p.price[1])})
            </span>
          )}
          {p.stock && (
            <span className="num">
              {' '}
              (موجودی {toFa(p.stock[0] ?? '∞')} ← {toFa(p.stock[1] ?? '∞')})
            </span>
          )}
        </div>
      ))}
      {meta.productsAdded?.length > 0 && <div>تازه: {meta.productsAdded.join('، ')}</div>}
      {meta.productsRemoved?.length > 0 && <div className="bad">حذف: {meta.productsRemoved.join('، ')}</div>}
      {['categories', 'banners', 'popups'].map(
        (k) =>
          meta[k] && (
            <div key={k}>
              {{ categories: 'دسته‌ها', banners: 'بنرها', popups: 'پاپ‌آپ‌ها' }[k]}:{' '}
              {[meta[k].added.length && `تازه: ${meta[k].added.join('، ')}`, meta[k].removed.length && `حذف: ${meta[k].removed.join('، ')}`, meta[k].changed.length && `ویرایش: ${meta[k].changed.join('، ')}`]
                .filter(Boolean)
                .join(' — ') || 'تغییر ترتیب'}
            </div>
          ),
      )}
      {meta.settings && <div>تنظیمات: {meta.settings.join('، ')}</div>}
    </div>
  )
}

function Entry({ e }) {
  const [open, setOpen] = useState(false)
  const [label, icon] = labelOf(e.action)
  const hasMeta = e.meta && Object.keys(e.meta).length > 0
  return (
    <article className={`alog__item ${e.ok === false ? 'alog__item--bad' : ''}`}>
      <span className="alog__ic">
        <Icon name={icon} size={16} />
      </span>
      <div className="alog__body">
        <div className="alog__top">
          <b>{e.admin || e.username || 'ناشناس'}</b>
          <span className="alog__act">{label}</span>
          {e.target && <span className="alog__target">{toFa(e.target)}</span>}
          <time className="num">{fmtTime(e.at)}</time>
        </div>
        {e.summary && <p>{toFa(e.summary)}</p>}
        <div className="alog__foot">
          {e.role && <span>{ROLES[e.role]?.label}</span>}
          {e.device && <span>{e.device}</span>}
          {e.ip && (
            <span dir="ltr" className="num">
              {e.ip}
            </span>
          )}
          {hasMeta && (
            <button className="link-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? 'بستن جزئیات' : 'جزئیات'}
            </button>
          )}
        </div>
        {open && <Meta meta={e.meta} />}
      </div>
    </article>
  )
}

export default function AdminAudit({ toast, preset }) {
  const admins = useApi('admins', 'admin')
  const [who, setWho] = useState(preset?.admin || '')
  const [group, setGroup] = useState('')
  const [range, setRange] = useState('7')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  // جست‌وجو با مکث کوتاه، نه با هر حرف
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350)
    return () => clearTimeout(t)
  }, [q])

  const query = (offset, limit = PAGE) => {
    const p = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    if (who) p.set('admin', who)
    if (group) p.set('action', group)
    if (term) p.set('q', term)
    const from = startOf(Number(range))
    if (from) p.set('from', String(from))
    return `audit?${p}`
  }

  const load = async (more = false) => {
    setBusy(true)
    setErr('')
    try {
      const r = await api(query(more ? items.length : 0), { as: 'admin' })
      setItems(more ? [...items, ...r.items] : r.items)
      setTotal(r.total)
    } catch (e) {
      setErr(e.message)
    }
    setBusy(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who, group, range, term])

  /* آمار بالای صفحه از همین فهرست بارگذاری‌شده */
  const stats = useMemo(() => {
    const today = startOf(1)
    return {
      today: items.filter((e) => e.at >= today && e.ok !== false).length,
      fails: items.filter((e) => e.action === 'auth.fail').length,
      people: new Set(items.filter((e) => e.adminId).map((e) => e.adminId)).size,
    }
  }, [items])

  // گروه‌بندی بر اساس روز
  const days = useMemo(() => {
    const out = []
    for (const e of items) {
      const key = new Date(e.at).toDateString()
      if (out.at(-1)?.key !== key) out.push({ key, at: e.at, list: [] })
      out.at(-1).list.push(e)
    }
    return out
  }, [items])

  const exportCsv = async () => {
    try {
      const r = await api(query(0, 500), { as: 'admin' })
      const esc = (v) => {
        const s = v == null ? '' : String(v)
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const rows = r.items.map((e) => [fmtFull(e.at), e.admin || e.username, ROLES[e.role]?.label || '', labelOf(e.action)[0], e.target, e.summary, e.ok === false ? 'ناموفق' : 'موفق', e.ip, e.device].map(esc).join(','))
      const head = ['زمان', 'مدیر', 'نقش', 'کار', 'مورد', 'شرح', 'نتیجه', 'IP', 'دستگاه'].join(',')
      download(`activity-${new Date().toISOString().slice(0, 10)}.csv`, '﻿' + [head, ...rows].join('\r\n'), 'text/csv;charset=utf-8')
      toast(`${toFa(r.items.length)} رکورد خروجی گرفته شد`)
    } catch (e) {
      toast(e.message)
    }
  }

  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        هر ورود و خروج، هر ورود ناموفق، و هر تغییری که مدیران در کاتالوگ، سفارش‌ها، مشتریان، اعلان‌ها و تنظیمات می‌دهند، با زمان، IP و دستگاه اینجا
        ثبت می‌شود. رکوردها قابل حذف یا ویرایش نیستند (۵٬۰۰۰ رکورد آخر نگه داشته می‌شود).
      </p>

      <div className="stat stat--mini">
        <div>
          <b className="num">{toFa(total)}</b>
          <span>رکورد در این فیلتر</span>
        </div>
        <div>
          <b className="num">{toFa(stats.today)}</b>
          <span>کار امروز</span>
        </div>
        <div>
          <b className="num">{toFa(stats.people)}</b>
          <span>مدیر فعال</span>
        </div>
        <div className={stats.fails ? 'stat--warn' : ''}>
          <b className="num">{toFa(stats.fails)}</b>
          <span>ورود ناموفق</span>
        </div>
      </div>

      <div className="panel">
        <div className="toolbar" style={{ marginTop: 0 }}>
          <div className="search">
            <Icon name="search" size={16} style={{ flex: 'none' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="محصول، سفارش، IP…" aria-label="جست‌وجو در گزارش" />
          </div>
          <select className="pillselect" value={who} onChange={(e) => setWho(e.target.value)} aria-label="مدیر">
            <option value="">همهٔ مدیران</option>
            {admins.data?.items.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} (@{a.username})
              </option>
            ))}
            <option value="unknown">ناشناس (ورود ناموفق)</option>
          </select>
          <button className="btn btn--light btn--sm" onClick={exportCsv}>
            <Icon name="save" size={15} />
            CSV
          </button>
        </div>
        <div className="chips-row" role="group" aria-label="بازهٔ زمانی">
          {Object.entries(RANGES).map(([k, v]) => (
            <button key={k} className={`chip ${range === k ? 'chip--on' : ''}`} aria-pressed={range === k} onClick={() => setRange(k)}>
              {v}
            </button>
          ))}
        </div>
        <div className="chips-row" role="group" aria-label="نوع کار" style={{ marginTop: -4 }}>
          {Object.entries(GROUPS).map(([k, v]) => (
            <button key={k} className={`chip ${group === k ? 'chip--on' : ''}`} aria-pressed={group === k} onClick={() => setGroup(k)}>
              {v}
            </button>
          ))}
        </div>

        {err && <p className="field__err">{err}</p>}
        {busy && !items.length ? (
          <SkeletonRows count={5} />
        ) : !items.length ? (
          <Empty icon="file" title="رکوردی نیست" text="با این فیلترها فعالیتی ثبت نشده است." />
        ) : (
          <div className="alog">
            {days.map((d) => (
              <section key={d.key}>
                <h4 className="alog__day">{fmtDay(d.at)}</h4>
                {d.list.map((e) => (
                  <Entry key={e.id} e={e} />
                ))}
              </section>
            ))}
            {items.length < total && (
              <button className="btn btn--light btn--block" onClick={() => load(true)} disabled={busy}>
                {busy ? '…' : `نمایش بیشتر (${toFa(total - items.length)} رکورد دیگر)`}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

/** چند فعالیت آخر برای داشبورد مالک */
export function RecentActivity({ go }) {
  const { data } = useApi('audit?limit=6', 'admin')
  if (!data?.items?.length) return null
  return (
    <div className="panel">
      <div className="panel__head">
        <h3 className="display">آخرین فعالیت مدیران</h3>
        <button className="link-btn" onClick={() => go('audit')}>
          گزارش کامل
        </button>
      </div>
      {data.items.map((e) => {
        const [label, icon] = labelOf(e.action)
        return (
          <div className={`mini-row alog__mini ${e.ok === false ? 'bad' : ''}`} key={e.id}>
            <Icon name={icon} size={14} />
            <b>{e.admin || e.username || 'ناشناس'}</b>
            <span>
              {label}
              {e.target ? ` — ${toFa(e.target)}` : ''}
            </span>
            <time className="num">{fmtTime(e.at)}</time>
          </div>
        )
      })}
    </div>
  )
}
