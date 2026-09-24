import { useEffect, useMemo, useState } from 'react'
import { api, useApi } from '../lib/api.js'
import { toFa } from '../lib/format.js'
import { enablePush, notifPermission } from '../lib/pwa.js'
import { ConfirmButton, Empty, Icon, Sheet, SkeletonRows } from './ui.jsx'

/* دستگاه‌های متصل برای دریافت اعلان (اشتراک‌های Web Push).
   هر دستگاه = یک مرورگر/اپ نصب‌شده روی یک گوشی، تبلت یا کامپیوتر؛ اگر مشتری یا مدیری
   روی آن وارد شده باشد، به حسابش وصل است. مدیر می‌تواند اعلان آزمایشی بفرستد، دستگاه را
   نام‌گذاری کند، ارسال به آن را قطع کند (با ثبت دوباره از طرف اپ هم قطع می‌ماند) یا حذفش کند. */

const TYPE = { mobile: ['گوشی', 'phone'], tablet: ['تبلت', 'layers'], desktop: ['کامپیوتر', 'grid'] }
const FILTERS = { all: 'همه', user: 'مشتری', admin: 'مدیر', guest: 'مهمان', blocked: 'قطع‌شده', failing: 'با خطا' }
const ONLINE_MS = 10 * 60 * 1000

const ago = (ts) => {
  if (!ts) return '—'
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 1) return 'همین حالا'
  if (m < 60) return `${toFa(m)} دقیقه پیش`
  const h = Math.round(m / 60)
  if (h < 48) return `${toFa(h)} ساعت پیش`
  return `${toFa(Math.round(h / 24))} روز پیش`
}

/** شناسهٔ اشتراک همین دستگاه (همان هش سرور) تا «این دستگاه» مشخص شود */
async function myDeviceId() {
  try {
    if (notifPermission() !== 'granted') return null
    const reg = await navigator.serviceWorker?.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return null
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint))
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32)
  } catch {
    return null
  }
}

function DeviceCard({ d, mine, onChanged, toast, onRename }) {
  const [busy, setBusy] = useState('')
  const [label, icon] = TYPE[d.device] || TYPE.desktop
  const failing = d.fails > 0 && d.lastError
  const online = d.seenAt && Date.now() - d.seenAt < ONLINE_MS

  const act = async (kind, fn, ok) => {
    setBusy(kind)
    try {
      await fn()
      if (ok) toast(ok)
      onChanged()
    } catch (e) {
      toast(e.message)
    }
    setBusy('')
  }

  return (
    <article className={`dev ${d.blocked ? 'dev--off' : ''}`}>
      <div className="dev__main">
        <span className={`dev__ic ${online ? 'dev__ic--on' : ''}`} title={online ? 'آنلاین' : undefined}>
          <Icon name={icon} size={19} />
        </span>
        <div className="dev__txt">
          <b>
            {d.label || d.browser}
            {mine && <span className="chip__n">همین دستگاه</span>}
          </b>
          <span className="dev__owner">
            {d.user ? (
              <>
                <Icon name="user" size={12} /> {d.user.name} · <span className="num">{toFa(d.user.phone)}</span>
              </>
            ) : null}
            {d.admin ? (
              <>
                {d.user ? ' — ' : ''}
                <Icon name="shield" size={12} /> {d.admin.name}
              </>
            ) : null}
            {!d.user && !d.admin && 'مهمان (بدون حساب)'}
          </span>
          <div className="ncard__tags">
            <span className="pill pill--done">{label}</span>
            {d.label && <span className="pill pill--done">{d.browser}</span>}
            {d.blocked && <span className="pill pill--bad">ارسال قطع است</span>}
            {failing && <span className="pill pill--bad">خطا: {d.lastError}</span>}
            {online && <span className="pill pill--ok">آنلاین</span>}
          </div>
          <small className="muted">
            ثبت: {ago(d.createdAt)} · آخرین بازدید: {ago(d.seenAt)} · آخرین اعلان موفق: {ago(d.lastOkAt)} · {toFa(d.sent || 0)} اعلان رسیده · {d.service}
          </small>
        </div>
      </div>
      <div className="ncard__act">
        <button className="btn btn--light btn--sm" disabled={Boolean(busy) || d.blocked} onClick={() => act('test', () => api(`push/devices/${d.id}/test`, { method: 'POST', body: {}, as: 'admin' }), 'اعلان آزمایشی فرستاده شد')}>
          <Icon name="bell" size={15} />
          {busy === 'test' ? '…' : 'آزمایش'}
        </button>
        <button
          className="btn btn--light btn--sm"
          disabled={Boolean(busy)}
          onClick={() => act('block', () => api(`push/devices/${d.id}`, { method: 'PATCH', body: { blocked: !d.blocked }, as: 'admin' }), d.blocked ? 'ارسال به این دستگاه دوباره فعال شد' : 'ارسال به این دستگاه قطع شد')}
        >
          <Icon name="eye" size={15} />
          {d.blocked ? 'فعال‌سازی' : 'قطع ارسال'}
        </button>
        <button className="btn btn--light btn--sm" disabled={Boolean(busy)} onClick={() => onRename(d)}>
          <Icon name="edit" size={15} />
          نام
        </button>
        <ConfirmButton
          label="حذف"
          block={false}
          question="اشتراک این دستگاه حذف شود؟ اگر اپ دوباره باز شود و اجازهٔ اعلان داده باشد، دوباره ثبت می‌شود؛ برای قطع دائمی «قطع ارسال» را بزنید."
          onConfirm={() => act('del', () => api(`push/devices/${d.id}`, { method: 'DELETE', as: 'admin' }), 'دستگاه حذف شد')}
        />
      </div>
    </article>
  )
}

export default function AdminDevices({ toast }) {
  const { data, loading, error, reload } = useApi('push/devices', 'admin')
  const [filter, setFilter] = useState('all')
  const [type, setType] = useState('')
  const [q, setQ] = useState('')
  const [mine, setMine] = useState(null)
  const [rename, setRename] = useState(null)
  const [name, setName] = useState('')

  useEffect(() => {
    myDeviceId().then(setMine)
  }, [data])

  const all = data?.items || []
  const term = q.trim().toLowerCase()
  const list = all.filter((d) => {
    if (filter === 'user' && !d.user) return false
    if (filter === 'admin' && !d.admin) return false
    if (filter === 'guest' && (d.user || d.admin)) return false
    if (filter === 'blocked' && !d.blocked) return false
    if (filter === 'failing' && !(d.fails > 0)) return false
    if (type && d.device !== type) return false
    return !term || `${d.label} ${d.browser} ${d.user?.name} ${d.user?.phone} ${d.admin?.name} ${d.service}`.toLowerCase().includes(term)
  })

  const stats = useMemo(
    () => ({
      active: all.filter((d) => !d.blocked).length,
      online: all.filter((d) => d.seenAt && Date.now() - d.seenAt < ONLINE_MS).length,
      failing: all.filter((d) => d.fails > 0).length,
      byType: Object.fromEntries(Object.keys(TYPE).map((k) => [k, all.filter((d) => d.device === k).length])),
    }),
    [all],
  )

  const saveName = async () => {
    try {
      await api(`push/devices/${rename.id}`, { method: 'PATCH', body: { label: name }, as: 'admin' })
      toast('نام دستگاه ذخیره شد')
      setRename(null)
      reload()
    } catch (e) {
      toast(e.message)
    }
  }

  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        هر مرورگر یا اپ نصب‌شده‌ای که اجازهٔ اعلان داده، اینجا یک دستگاه است. اعلان‌ها حتی وقتی اپ بسته است به این دستگاه‌ها می‌رسد. دستگاهی که
        سه ماه باز نشود یا اجازه را پس بگیرد، با اولین ارسال ناموفق خودکار پاک می‌شود.
      </p>

      <div className="stat stat--mini">
        <div>
          <b className="num">{toFa(stats.active)}</b>
          <span>دستگاه فعال</span>
        </div>
        <div>
          <b className="num">{toFa(stats.online)}</b>
          <span>آنلاین (۱۰ دقیقه)</span>
        </div>
        {Object.entries(TYPE).map(([k, [label]]) => (
          <div key={k}>
            <b className="num">{toFa(stats.byType[k])}</b>
            <span>{label}</span>
          </div>
        ))}
        <div className={stats.failing ? 'stat--warn' : ''}>
          <b className="num">{toFa(stats.failing)}</b>
          <span>با خطا</span>
        </div>
      </div>

      {!mine && notifPermission() !== 'denied' && (
        <div className="bulkbar pushbar" style={{ marginBottom: 12 }}>
          <Icon name="bell" size={18} />
          <p>این دستگاه هنوز اعلان پنل را نمی‌گیرد.</p>
          <button className="btn btn--dark btn--sm" onClick={() => enablePush().then((r) => (r.ok ? (toast('اعلان این دستگاه فعال شد'), reload()) : toast('اجازهٔ اعلان داده نشد')))}>
            فعال‌سازی
          </button>
        </div>
      )}

      <div className="panel">
        <div className="toolbar" style={{ marginTop: 0 }}>
          <div className="search">
            <Icon name="search" size={16} style={{ flex: 'none' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام، شماره، مرورگر…" aria-label="جست‌وجوی دستگاه" />
          </div>
          <select className="pillselect" value={type} onChange={(e) => setType(e.target.value)} aria-label="نوع دستگاه">
            <option value="">همهٔ انواع</option>
            {Object.entries(TYPE).map(([k, [v]]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="iconbtn iconbtn--sm" onClick={reload} aria-label="تازه‌سازی">
            <Icon name="refresh" size={15} />
          </button>
        </div>
        <div className="chips-row" role="group" aria-label="فیلتر دستگاه‌ها">
          {Object.entries(FILTERS).map(([k, v]) => (
            <button key={k} className={`chip ${filter === k ? 'chip--on' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {v}
            </button>
          ))}
        </div>

        {error && <p className="field__err">{error.message}</p>}
        {loading && !data ? (
          <SkeletonRows count={4} />
        ) : !list.length ? (
          <Empty icon="bell" title="دستگاهی نیست" text="وقتی کسی اجازهٔ اعلان بدهد، دستگاهش اینجا ظاهر می‌شود." />
        ) : (
          <div className="nlist">
            {list.map((d) => (
              <DeviceCard
                key={d.id}
                d={d}
                mine={d.id === mine}
                toast={toast}
                onChanged={reload}
                onRename={(x) => {
                  setName(x.label || '')
                  setRename(x)
                }}
              />
            ))}
          </div>
        )}
      </div>

      <Sheet open={Boolean(rename)} onClose={() => setRename(null)} title="نام دستگاه">
        {rename && (
          <>
            <div className="sheet__scroll">
              <label className="field">
                <span>یک نام آشنا (مثلاً «گوشی انبار» یا «لپ‌تاپ دفتر»)</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus placeholder={rename.browser} />
              </label>
            </div>
            <div className="sheet__foot">
              <button className="btn btn--light" onClick={() => setRename(null)}>
                انصراف
              </button>
              <button className="btn btn--dark" onClick={saveName}>
                <Icon name="check" size={16} />
                ذخیره
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}
