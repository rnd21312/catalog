import { useState } from 'react'
import { api, setSession, useApi } from '../lib/api.js'
import { price, toFa } from '../lib/format.js'
import { can, fromLocalInput, ROLES, toLocalInput } from '../lib/shared.js'
import { addressLine } from './AddressForm.jsx'
import { fmtWhen, NOTIF_TYPES, PushToggle } from './Notifications.jsx'
import { ConfirmButton, Empty, Icon, Sheet, SkeletonRows, Switch } from './ui.jsx'

const fmtDay = (ts) => (ts ? new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(ts)) : '—')

async function run(fn, toast, ok) {
  try {
    await fn()
    if (ok) toast(ok)
    return true
  } catch (e) {
    toast(e.message)
    return false
  }
}

/* ================================================================ ارسال اعلان */
const DEVICE_LABEL = { mobile: 'گوشی', tablet: 'تبلت', desktop: 'کامپیوتر' }
const blankNotif = { title: '', body: '', type: 'news', audience: 'all', link: '', until: null, push: true, devices: ['mobile', 'tablet', 'desktop'] }

function Composer({ onSent, toast, users, preset, stats, onCancel }) {
  const [n, setN] = useState({ ...blankNotif, ...preset })
  const editing = Boolean(preset?.id)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setN({ ...n, [k]: e.target.value })
  const toggleDevice = (d) => setN({ ...n, devices: n.devices.includes(d) ? n.devices.filter((x) => x !== d) : [...n.devices, d] })

  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    let res = null
    const ok = await run(async () => {
      res = await api(editing ? `notifications/${n.id}` : 'notifications', { method: editing ? 'PATCH' : 'POST', body: n, as: 'admin' })
    }, toast)
    setBusy(false)
    if (ok) {
      const p = res?.item?.pushed
      toast(editing ? 'اعلان برای گیرنده‌ها اصلاح شد' : p?.targets ? `اعلان ارسال شد — به ${toFa(p.sent)} دستگاه رسید` : 'اعلان در مرکز اعلان منتشر شد')
      window.dispatchEvent(new Event('petnode:notifications'))
      setN({ ...blankNotif })
      onSent()
    }
  }

  return (
    <form className="panel" onSubmit={send}>
      <div className="panel__head">
        <h3 className="display">{editing ? 'ویرایش اعلان ارسال‌شده' : 'ارسال اعلان تازه'}</h3>
        <span>{editing ? 'اصلاح در مرکز اعلان اعمال می‌شود؛ Push قبلی روی دستگاه قابل پس‌گرفتن نیست. گیرنده ثابت می‌ماند.' : 'مرکز اعلان سایت + اعلان گوشی/کامپیوتر (حتی وقتی اپ بسته است)'}</span>
      </div>
      {stats && (
        <div className="stat stat--mini">
          <div>
            <b className="num">{toFa(stats.total)}</b>
            <span>دستگاه با اعلان فعال</span>
          </div>
          {Object.entries(DEVICE_LABEL).map(([k, v]) => (
            <div key={k}>
              <b className="num">{toFa(stats.devices?.[k] || 0)}</b>
              <span>{v}</span>
            </div>
          ))}
        </div>
      )}
      <div className="row2">
        <label className="field">
          <span>نوع</span>
          <select value={n.type} onChange={set('type')}>
            {Object.entries(NOTIF_TYPES)
              .filter(([k]) => k !== 'order' || editing)
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>گیرنده</span>
          <select value={n.audience} onChange={set('audience')} disabled={editing}>
            <option value="all">همه (حتی مهمان‌ها)</option>
            <option value="users">همهٔ مشتریان عضو</option>
            <option value="admins">مدیران</option>
            {editing && /^(user|admin):/.test(n.audience) && !users?.some((u) => `user:${u.id}` === n.audience) && <option value={n.audience}>گیرندهٔ اختصاصی</option>}
            {users?.map((u) => (
              <option key={u.id} value={`user:${u.id}`}>
                {u.firstName} {u.lastName} — {u.phone}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>عنوان</span>
        <input value={n.title} onChange={set('title')} placeholder="مثلاً ارسال رایگان تا آخر هفته" maxLength={120} required />
      </label>
      <label className="field">
        <span>متن</span>
        <textarea value={n.body} onChange={set('body')} maxLength={1000} style={{ minHeight: 80 }} />
      </label>
      <div className="row2">
        <label className="field">
          <span>لینک (اختیاری)</span>
          <input value={n.link} onChange={set('link')} className="ltr" placeholder="/terms یا https://…" />
        </label>
        <label className="field">
          <span>انقضا (اختیاری)</span>
          <input type="datetime-local" value={toLocalInput(n.until)} onChange={(e) => setN({ ...n, until: fromLocalInput(e.target.value) })} />
        </label>
      </div>
      <p className="muted">اعلان حداکثر تا ۳۰ روز پس از ارسال نگهداری می‌شود؛ می‌توانید انقضای زودتری تعیین کنید.</p>
      {!editing && <Switch label="ارسال به‌صورت اعلان روی دستگاه‌ها (Push)" checked={n.push} onChange={(v) => setN({ ...n, push: v })} />}
      {!editing && n.push && (
        <div className="devpick" role="group" aria-label="دستگاه‌های گیرنده">
          {Object.entries(DEVICE_LABEL).map(([k, v]) => (
            <button type="button" key={k} className={`chip ${n.devices.includes(k) ? 'chip--on' : ''}`} aria-pressed={n.devices.includes(k)} onClick={() => toggleDevice(k)}>
              <Icon name={k === 'desktop' ? 'grid' : 'phone'} size={14} />
              {v}
            </button>
          ))}
        </div>
      )}
      <button className="btn btn--dark btn--block" disabled={busy || !n.title.trim() || (!editing && n.push && !n.devices.length)}>
        <Icon name="megaphone" size={16} />
        {busy ? 'در حال ذخیره…' : editing ? 'ذخیره اصلاحات' : 'ارسال اعلان'}
      </button>
      {onCancel && <button type="button" className="btn btn--light btn--block" disabled={busy} onClick={onCancel}>انصراف</button>}
    </form>
  )
}

export function AdminNotify({ toast, admin }) {
  const { data, loading, error, reload } = useApi('notifications?manage=1', 'admin')
  const [edit, setEdit] = useState(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const users = useApi('users', 'admin', { enabled: can(admin.role, 'users') })
  const stats = useApi('push/stats', 'admin')
  const audLabel = (a) => {
    const user = users.data?.items?.find((u) => `user:${u.id}` === a)
    return ({ all: 'همه', users: 'مشتریان', admins: 'مدیران' })[a] || (user ? `${user.firstName} ${user.lastName} · ${user.phone}` : 'گیرندهٔ اختصاصی')
  }
  const list = (data?.items || []).filter((n) => (filter === 'all' || (filter === 'direct' ? /^(user|admin):/.test(n.audience) : !/^(user|admin):/.test(n.audience))) && `${n.title} ${n.body} ${audLabel(n.audience)}`.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <>
      <PushToggle />
      <Composer
        onSent={() => {
          reload()
          stats.reload()
        }}
        toast={toast}
        users={users.data?.items}
        stats={stats.data}
      />
      <div className="panel">
        <div className="panel__head">
          <h3 className="display">اعلان‌های ارسال‌شده</h3>
          <span className="num">{toFa(list.length)}</span>
        </div>
        <div className="toolbar">
          <div className="search"><Icon name="search" size={16} /><input aria-label="جست‌وجوی اعلان" placeholder="عنوان، متن یا گیرنده…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select aria-label="فیلتر گیرنده" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">همهٔ اعلان‌ها</option><option value="direct">اختصاصی</option><option value="group">گروهی</option></select>
          <button className="iconbtn" onClick={reload} aria-label="تازه‌سازی اعلان‌ها"><Icon name="refresh" size={17} /></button>
        </div>
        {error && <p className="field__err" role="alert">{error.message}</p>}
        {loading && !data && <SkeletonRows count={3} />}
        {list.length === 0 ? (
          <p className="muted">اعلانی در این فهرست نیست. اعلان‌های منقضی یا قدیمی‌تر از ۳۰ روز پاک می‌شوند.</p>
        ) : (
          list.map((n) => (
            <div className="row-item" key={n.id}>
              <span className={`notif__ic notif--${n.type}`}>
                <Icon name={NOTIF_TYPES[n.type]?.icon || 'bell'} size={16} />
              </span>
              <div className="row-item__main">
                <b>{n.title}</b>
                <p className="notif-preview">{n.body}</p>
                <span>
                  {fmtWhen(n.createdAt)} · {audLabel(n.audience)}
                  {n.until ? ` · تا ${fmtDay(n.until)}` : ''}
                  {n.pushed?.targets ? ` · Push به ${toFa(n.pushed.sent)} دستگاه` : ''}
                  {n.updatedAt ? ' · ویرایش‌شده' : ''}
                </span>
              </div>
              <div className="notif-manage-actions">
                <button className="btn btn--light btn--sm" onClick={() => setEdit(n)}><Icon name="edit" size={15} />ویرایش</button>
                <ConfirmButton label="حذف" block={false} question="اعلان از مرکز اعلان همهٔ گیرنده‌ها حذف شود؟" onConfirm={() => run(() => api(`notifications/${n.id}`, { method: 'DELETE', as: 'admin' }), toast, 'اعلان حذف شد').then((ok) => { if (ok) { reload(); window.dispatchEvent(new Event('petnode:notifications')) } })} />
              </div>
            </div>
          ))
        )}
      </div>
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title="اصلاح اعلان">
        {edit && <div className="sheet__scroll"><Composer key={edit.id} preset={edit} users={users.data?.items} toast={toast} onCancel={() => setEdit(null)} onSent={() => { setEdit(null); reload() }} /></div>}
      </Sheet>
    </>
  )
}

/* ================================================================ مشتریان */
function UserDetail({ user, onClose, onChanged, toast, canNotify }) {
  const [pw, setPw] = useState('')
  const [notify, setNotify] = useState(false)
  const [form, setForm] = useState(user)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const patch = async (body, message) => {
    if (busy) return false
    setBusy(true)
    const ok = await run(() => api(`users/${user.id}`, { method: 'PATCH', body, as: 'admin' }), toast, message)
    setBusy(false)
    if (ok) onChanged()
    return ok
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="infocard" data-stagger>
          <b>
            {user.firstName} {user.lastName}
          </b>
          <div className="muted num">
            {toFa(user.phone)}
            {user.company ? ` · ${user.company}` : ''}
            {user.city ? ` · ${user.city}` : ''}
          </div>
          {user.email && <div className="muted ltr">{user.email}</div>}
          <div className="specs" style={{ marginTop: 10 }}>
            <span className="spec">
              <b>عضویت:</b> {fmtDay(user.createdAt)}
            </span>
            <span className="spec">
              <b>آخرین ورود:</b> {fmtDay(user.lastLoginAt)}
            </span>
            <span className="spec">
              <b>سفارش:</b> <span className="num">{toFa(user.orders)}</span>
            </span>
            <span className="spec">
              <b>خرید:</b> <span className="num">{price(user.spent)}</span>
            </span>
          </div>
          <a className="btn btn--light btn--sm btn--block" style={{ marginTop: 12 }} href={`tel:${user.phone}`}>
            <Icon name="phone" size={15} />
            تماس
          </a>
        </div>

        <form className="panel" onSubmit={async (e) => {
          e.preventDefault()
          const { firstName, lastName, phone, company, city, email, addresses, defaultAddressId } = form
          await patch({ firstName, lastName, phone, company, city, email, addresses, defaultAddressId }, 'اطلاعات مشتری ذخیره شد')
        }}>
          <h3>ویرایش اطلاعات مشتری</h3>
          <div className="row2">{[['firstName', 'نام'], ['lastName', 'نام خانوادگی'], ['phone', 'شماره موبایل'], ['company', 'فروشگاه / شرکت'], ['city', 'شهر'], ['email', 'ایمیل']].map(([key, label]) => <label className="field" key={key}><span>{label}</span><input value={form[key] || ''} onChange={set(key)} required={['firstName', 'lastName', 'phone'].includes(key)} type={key === 'email' ? 'email' : 'text'} inputMode={key === 'phone' ? 'tel' : undefined} maxLength={key === 'email' ? 120 : 80} /></label>)}</div>
          <p className="muted">تغییر شماره، نشست‌های قبلی مشتری را می‌بندد. مشخصات سفارش‌های قبلی حفظ می‌شود.</p>
          {form.addresses?.map((a, index) => <fieldset className="box" key={a.id}>
            <legend>{a.label || 'نشانی'}</legend>
            {['label', 'text', 'plate', 'floor', 'unit', 'note'].map((key) => <label className="field" key={key}><span>{{ label: 'عنوان نشانی', text: 'نشانی کامل', plate: 'پلاک', floor: 'طبقه', unit: 'واحد', note: 'توضیح تحویل' }[key]}</span><input value={a[key] || ''} onChange={(e) => setForm({ ...form, addresses: form.addresses.map((x, i) => i === index ? { ...x, [key]: e.target.value } : x) })} required={key === 'text'} /></label>)}
            <button type="button" className="btn btn--light btn--sm" onClick={() => setForm({ ...form, addresses: form.addresses.filter((x) => x.id !== a.id), defaultAddressId: form.defaultAddressId === a.id ? null : form.defaultAddressId })}>حذف این نشانی از فرم</button>
          </fieldset>)}
          <button className="btn btn--dark btn--block" disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیره اطلاعات مشتری'}</button>
        </form>

        {user.addresses?.length > 0 && (
          <>
            <div className="steplabel" data-stagger>
              <span>
                <Icon name="pin" size={12} />
              </span>
              نشانی‌ها
            </div>
            {user.addresses.map((a) => (
              <div className="infocard" key={a.id} style={{ marginBottom: 8 }}>
                <b>{a.label}</b>
                <p style={{ margin: 0, fontSize: 12 }}>{addressLine(a)}</p>
              </div>
            ))}
          </>
        )}

        <div className="steplabel" data-stagger>
          <span>
            <Icon name="lock" size={12} />
          </span>
          دسترسی
        </div>
        <div data-stagger>
          <Switch label="حساب مسدود است" checked={Boolean(user.blocked)} onChange={(v) => patch({ blocked: v }, v ? 'حساب مسدود شد' : 'حساب آزاد شد')} />
          <div className="coupon" style={{ marginTop: 10 }}>
            <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="رمز تازه برای مشتری (حداقل ۶)" className="ltr" />
            <button
              className="btn btn--light btn--sm"
              disabled={busy || pw.length < 6}
              onClick={() => patch({ password: pw }, 'رمز تازه تنظیم شد؛ آن را به مشتری بگویید').then((ok) => ok && setPw(''))}
            >
              تنظیم رمز
            </button>
          </div>
        </div>

        {canNotify && (
          <div data-stagger style={{ marginTop: 16 }}>
            {notify ? (
              <Composer onSent={() => setNotify(false)} toast={toast} preset={{ audience: `user:${user.id}`, type: 'info' }} users={[user]} />
            ) : (
              <button className="btn btn--light btn--block btn--sm" onClick={() => setNotify(true)}>
                <Icon name="megaphone" size={15} />
                ارسال اعلان به این مشتری
              </button>
            )}
          </div>
        )}
        <div className="panel" style={{ marginTop: 16 }}>
          <p className="muted">با حذف حساب، امکان ورود مشتری و اعلان‌های اختصاصی او حذف می‌شود. سفارش‌ها و فاکتورهای قبلی باقی می‌مانند.</p>
          <ConfirmButton label="حذف حساب مشتری" question={`حساب ${user.firstName} ${user.lastName} حذف شود؟ این کار قابل بازگردانی نیست.`} onConfirm={() => run(() => api(`users/${user.id}`, { method: 'DELETE', as: 'admin' }), toast, 'حساب مشتری حذف شد').then((ok) => { if (ok) { onChanged(); onClose() } })} />
        </div>
      </div>
      <div className="sheet__foot">
        <button className="btn btn--dark" onClick={onClose}>
          بستن
        </button>
      </div>
    </>
  )
}

export function AdminUsers({ toast, admin }) {
  const { data, loading, error, reload } = useApi('users', 'admin')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState(null)
  const users = data?.items || []
  const term = q.trim().toLowerCase()
  const list = users.filter((u) => !term || `${u.firstName} ${u.lastName} ${u.phone} ${u.company}`.toLowerCase().includes(term))
  const current = users.find((u) => u.id === openId)

  if (loading && !data) return <SkeletonRows count={5} />
  if (error && !data) return <Empty icon="users" title="مشتریان خوانده نشد" text={error.message} />

  return (
    <>
      <div className="stat">
        <div>
          <b className="num">{toFa(users.length)}</b>
          <span>مشتری عضو</span>
        </div>
        <div>
          <b className="num">{toFa(users.filter((u) => u.orders > 0).length)}</b>
          <span>خرید کرده</span>
        </div>
        <div>
          <b className="num">{toFa(users.filter((u) => u.blocked).length)}</b>
          <span>مسدود</span>
        </div>
      </div>
      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={16} style={{ flex: 'none' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام، شماره یا فروشگاه…" aria-label="جست‌وجوی مشتری" />
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon="users" title="مشتری‌ای پیدا نشد" text="مشتریان با ثبت‌نام در سایت اینجا اضافه می‌شوند." />
      ) : (
        <div className="rows">
          {list.map((u) => (
            <button className={`row-item ${u.blocked ? 'row-item--off' : ''}`} key={u.id} onClick={() => setOpenId(u.id)} style={{ width: '100%' }}>
              <span className="avatar avatar--sm">{u.firstName?.[0]}</span>
              <div className="row-item__main">
                <b>
                  {u.firstName} {u.lastName}
                  {u.blocked && <span className="chip__n">مسدود</span>}
                </b>
                <span className="num">
                  {toFa(u.phone)}
                  {u.company ? ` · ${u.company}` : ''}
                </span>
              </div>
              <div style={{ textAlign: 'end', flex: 'none' }}>
                <div className="line__price num">{price(u.spent)}</div>
                <div className="muted num">{toFa(u.orders)} سفارش</div>
              </div>
            </button>
          ))}
        </div>
      )}
      <Sheet open={Boolean(current)} onClose={() => setOpenId(null)} title="مشتری">
        {current && <UserDetail key={current.id} user={current} onClose={() => setOpenId(null)} onChanged={reload} toast={toast} canNotify={can(admin.role, 'notify')} />}
      </Sheet>
    </>
  )
}

/* ================================================================ مدیران (فقط مالک) */
const roleHelp = {
  owner: 'همه‌چیز، از جمله ساخت و حذف مدیران',
  manager: 'همه‌چیز به‌جز مدیریت مدیران',
  editor: 'محصولات، دسته‌ها، تخفیف محصول، بنر، پاپ‌آپ و صفحه‌ها',
  support: 'سفارش‌ها، مشتریان و ارسال اعلان',
}

function AdminEditor({ item, me, onClose, onChanged, toast }) {
  const isNew = !item.id
  const [a, setA] = useState({ username: '', name: '', phone: '', role: 'editor', password: '', active: true, ...item })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setA({ ...a, [k]: e.target.value })

  const save = async () => {
    if (busy) return
    setBusy(true)
    const body = isNew ? a : { username: a.username, name: a.name, phone: a.phone || '', role: a.role, active: a.active, ...(a.password ? { password: a.password } : {}) }
    const ok = await run(
      async () => {
        const result = await api(isNew ? 'admins' : `admins/${a.id}`, { method: isNew ? 'POST' : 'PATCH', body, as: 'admin' })
        if (result.token) setSession('admin', result)
      },
      toast,
      isNew ? 'مدیر ساخته شد' : 'ذخیره شد',
    )
    setBusy(false)
    if (ok) {
      onChanged()
      onClose()
    }
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="row2" data-stagger>
          <label className="field">
            <span>نام کاربری</span>
            <input value={a.username} onChange={set('username')} className="ltr" autoCapitalize="none" maxLength={32} />
          </label>
          <label className="field">
            <span>نام نمایشی</span>
            <input value={a.name} onChange={set('name')} />
          </label>
        </div>
        <label className="field" data-stagger>
          <span>شمارهٔ موبایل (اختیاری)</span>
          <input value={a.phone || ''} onChange={set('phone')} inputMode="tel" className="ltr" placeholder="۰۹۱۲۱۲۳۴۵۶۷" />
          <span className="field__hint">با این شماره و رمز، مدیر از همان فرم «ورود» اپ هم وارد پنل می‌شود — بدون تایپ آدرس /admin.</span>
        </label>
        <fieldset className="box" data-stagger>
          <legend>نقش و دسترسی</legend>
          {Object.entries(ROLES).map(([k, r]) => (
            <label key={k} className={`radio ${a.role === k ? 'radio--on' : ''}`}>
              <input type="radio" name="role" checked={a.role === k} onChange={() => setA({ ...a, role: k })} />
              <span>
                <b>{r.label}</b>
                <small>{roleHelp[k]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="field" data-stagger>
          <span>{isNew ? 'رمز عبور' : 'رمز تازه (خالی = بدون تغییر)'}</span>
          <input type="password" value={a.password} onChange={set('password')} className="ltr" placeholder="۸ نویسه، حرف انگلیسی و عدد" autoComplete="new-password" />
          <span className="field__hint">با تغییر رمز یا نقش، این مدیر از همهٔ دستگاه‌ها خارج می‌شود.</span>
        </label>
        {!isNew && a.id !== me.id && (
          <div data-stagger>
            <Switch label="حساب فعال است" checked={a.active !== false} onChange={(v) => setA({ ...a, active: v })} />
            <div style={{ marginTop: 12 }}>
              <ConfirmButton
                label="حذف مدیر"
                question={`حساب «${a.username}» حذف شود؟`}
                onConfirm={() =>
                  run(() => api(`admins/${a.id}`, { method: 'DELETE', as: 'admin' }), toast, 'حذف شد').then((ok) => ok && (onChanged(), onClose()))
                }
              />
            </div>
          </div>
        )}
      </div>
      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          انصراف
        </button>
        <button className="btn btn--dark" onClick={save} disabled={busy || !a.username.trim()}>
          <Icon name="check" size={17} />
          {isNew ? 'ساخت مدیر' : 'ذخیره'}
        </button>
      </div>
    </>
  )
}

export function AdminAdmins({ toast, admin }) {
  const { data, loading, error, reload } = useApi('admins', 'admin')
  const [edit, setEdit] = useState(null)
  const list = data?.items || []

  if (loading && !data) return <SkeletonRows count={3} />
  if (error && !data) return <Empty icon="shield" title="فهرست مدیران خوانده نشد" text={error.message} />

  return (
    <>
      <div className="toolbar">
        <button className="btn btn--dark btn--sm" onClick={() => setEdit({})}>
          <Icon name="plus" size={16} />
          مدیر جدید
        </button>
      </div>
      <p className="muted">رمزها با scrypt هش می‌شوند و هیچ‌جا قابل مشاهده نیستند. هر مدیر فقط بخش‌هایی را می‌بیند که نقشش اجازه می‌دهد.</p>
      <div className="rows">
        {list.map((a) => (
          <button className={`row-item ${a.active === false ? 'row-item--off' : ''}`} key={a.id} onClick={() => setEdit(a)} style={{ width: '100%' }}>
            <span className="avatar avatar--sm">{(a.name || a.username)[0]}</span>
            <div className="row-item__main">
              <b>
                {a.name}
                {a.id === admin.id && <span className="chip__n">شما</span>}
              </b>
              <span>
                <span className="ltr">@{a.username}</span>
                {a.phone ? <span className="num"> · {toFa(a.phone)}</span> : null} · آخرین ورود {fmtDay(a.lastLoginAt)}
              </span>
            </div>
            <span className={`pill ${a.active === false ? 'pill--bad' : a.role === 'owner' ? 'pill--new' : 'pill--ok'}`}>
              {a.active === false ? 'غیرفعال' : ROLES[a.role]?.label}
            </span>
          </button>
        ))}
      </div>
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'ویرایش مدیر' : 'مدیر جدید'}>
        {edit && <AdminEditor key={edit.id || 'new'} item={edit} me={admin} onClose={() => setEdit(null)} onChanged={reload} toast={toast} />}
      </Sheet>
    </>
  )
}
