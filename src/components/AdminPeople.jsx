import { useState } from 'react'
import { api, setSession, useApi } from '../lib/api.js'
import { price, toFa } from '../lib/format.js'
import { can, fromLocalInput, ROLES, toLocalInput } from '../lib/shared.js'
import { addressLine } from './AddressForm.jsx'
import { fmtWhen, mediaOf, NOTIF_TYPES, NotifContent, PushToggle } from './Notifications.jsx'
import { LinkField } from './AdminContent.jsx'
import { ConfirmButton, Empty, Icon, Img, ImagePick, Sheet, SkeletonRows, Switch } from './ui.jsx'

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

/* ================================================================ اعلان‌ها */
const DEVICE_LABEL = { mobile: 'گوشی', tablet: 'تبلت', desktop: 'کامپیوتر' }
const blankNotif = {
  title: '',
  body: '',
  type: 'news',
  audience: 'all',
  link: '',
  image: '',
  media: '',
  actions: [],
  until: null,
  push: true,
  devices: ['mobile', 'tablet', 'desktop'],
}
const MEDIA_LABEL = { video: 'فایل ویدیو', audio: 'فایل صوتی', embed: 'ویدیوی یوتیوب/آپارات' }
const audLabelOf = (a, users) => {
  const u = users?.find((x) => `user:${x.id}` === a)
  return { all: 'همه (حتی مهمان‌ها)', users: 'همهٔ مشتریان عضو', admins: 'مدیران' }[a] || (u ? `${u.firstName} ${u.lastName} · ${toFa(u.phone)}` : /^admin:/.test(a) ? 'یک مدیر' : 'یک مشتری')
}

/** پیش‌نمایش زنده: همان کارت داخل اپ + شکل تقریبی اعلان روی گوشی */
function NotifPreview({ n, storeName }) {
  const [tab, setTab] = useState('app')
  const t = NOTIF_TYPES[n.type] || NOTIF_TYPES.info
  const actions = (n.actions || []).filter((a) => a.label)
  return (
    <div className="npreview">
      <div className="viewtabs npreview__tabs" role="group" aria-label="نوع پیش‌نمایش">
        <button type="button" aria-pressed={tab === 'app'} onClick={() => setTab('app')}>
          داخل اپ
        </button>
        <button type="button" aria-pressed={tab === 'push'} onClick={() => setTab('push')}>
          روی گوشی
        </button>
      </div>
      {tab === 'app' ? (
        <article className={`notif notif--${n.type} notif--new`}>
          <span className="notif__ic">
            <Icon name={t.icon} size={17} />
          </span>
          <NotifContent n={{ ...n, createdAt: Date.now(), updatedAt: null, actions: actions.map((a) => ({ ...a, link: a.link || '#' })) }} onLink={() => {}} />
        </article>
      ) : (
        <div className="pushmock">
          <div className="pushmock__head">
            <img src="/icon-192.png" alt="" />
            <span>{storeName}</span>
            <span>· اکنون</span>
          </div>
          <b>{n.title || 'عنوان اعلان'}</b>
          {n.body && <p>{n.body}</p>}
          {n.image && <Img src={n.image} alt="" className="pushmock__img" />}
          {actions.length > 0 && (
            <div className="pushmock__actions">
              {actions.map((a, i) => (
                <span key={i}>{a.label}</span>
              ))}
            </div>
          )}
          <small>{mediaOf(n.media) ? 'ویدیو/صدا فقط داخل اپ پخش می‌شود.' : 'روی آیفون تصویر و دکمه‌ها نشان داده نمی‌شوند.'}</small>
        </div>
      )}
    </div>
  )
}

/**
 * سازندهٔ اعلان (تازه یا ویرایش) — داخل شیت با پیش‌نمایش زنده.
 * preset.id یعنی ویرایش اعلانِ ارسال‌شده: گیرنده ثابت می‌ماند و Push دوباره نمی‌رود.
 */
function Composer({ onSent, onCancel, toast, users, preset, catalog }) {
  const editing = Boolean(preset?.id)
  const [n, setN] = useState(() => ({ ...blankNotif, ...preset, actions: preset?.actions ? [...preset.actions] : [] }))
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setN({ ...n, [k]: e.target.value })
  const media = mediaOf(n.media)
  const badMedia = Boolean(n.media.trim()) && !media
  const toggleDevice = (d) => setN({ ...n, devices: n.devices.includes(d) ? n.devices.filter((x) => x !== d) : [...n.devices, d] })
  const setAction = (i, patch) => setN({ ...n, actions: n.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) })
  const direct = /^(user|admin):/.test(n.audience)
  // دکمه‌ای که متن دارد ولی مقصد نه، ارسال را متوقف می‌کند
  const badAction = n.actions.some((a) => a.label.trim() && !a.link)

  const send = async () => {
    setBusy(true)
    let res = null
    const body = { ...n, media: n.media.trim(), actions: n.actions.filter((a) => a.label.trim() && a.link) }
    const ok = await run(async () => {
      res = await api(editing ? `notifications/${n.id}` : 'notifications', { method: editing ? 'PATCH' : 'POST', body, as: 'admin' })
    }, toast)
    setBusy(false)
    if (!ok) return
    const p = res?.item?.pushed
    toast(editing ? 'اعلان برای گیرنده‌ها اصلاح شد' : p?.targets ? `ارسال شد — به ${toFa(p.sent)} دستگاه رسید` : 'اعلان در مرکز اعلان منتشر شد')
    window.dispatchEvent(new Event('petnode:notifications'))
    onSent(res?.item)
  }

  return (
    <>
      <div className="sheet__scroll composer">
        <div data-stagger>
          <NotifPreview n={n} storeName={catalog?.settings?.storeName || 'PETNODE'} />
        </div>

        {editing && (
          <p className="bulkbar composer__note" data-stagger>
            <Icon name="edit" size={16} />
            <span>
              اصلاح همان لحظه در مرکز اعلان همهٔ گیرنده‌ها اعمال می‌شود (اگر اشتباهی رفته، اینجا درستش کنید). اعلانی که قبلاً روی صفحهٔ گوشی آمده پس گرفته
              نمی‌شود.
            </span>
          </p>
        )}

        <fieldset className="box" data-stagger>
          <legend>متن اعلان</legend>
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
                {direct && !users?.some((u) => `user:${u.id}` === n.audience) && <option value={n.audience}>{audLabelOf(n.audience, users)}</option>}
                {users?.map((u) => (
                  <option key={u.id} value={`user:${u.id}`}>
                    {u.firstName} {u.lastName} — {toFa(u.phone)}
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
            <span>
              متن <small className="num">({toFa(n.body.length)}/۱۰۰۰)</small>
            </span>
            <textarea value={n.body} onChange={set('body')} maxLength={1000} style={{ minHeight: 90 }} />
          </label>
        </fieldset>

        <fieldset className="box" data-stagger>
          <legend>تصویر و چندرسانه‌ای</legend>
          <ImagePick value={n.image} onChange={(image) => setN((x) => ({ ...x, image }))} max={1200} toast={toast} wide label="افزودن تصویر یا GIF" />
          <p className="field__hint">در اعلان گوشی‌های اندروید و کامپیوتر به‌صورت تصویر بزرگ نمایش داده می‌شود.</p>
          <label className={`field ${badMedia ? 'field--err' : ''}`} style={{ marginTop: 12 }}>
            <span>ویدیو یا صدا (اختیاری)</span>
            <input value={n.media} onChange={set('media')} className="ltr" placeholder="https://youtu.be/…  یا  https://…/video.mp4" />
            <span className={badMedia ? 'field__err' : 'field__hint'}>
              {badMedia ? 'فقط لینک https فایل mp4/webm/mp3 یا لینک یوتیوب و آپارات' : media ? `✓ ${MEDIA_LABEL[media.kind]} — داخل اعلان پخش می‌شود` : 'لینک یوتیوب، آپارات، یا فایل ویدیو/صدا'}
            </span>
          </label>
        </fieldset>

        <fieldset className="box" data-stagger>
          <legend>دکمه‌ها (حداکثر ۲)</legend>
          {n.actions.length === 0 && (
            <label className="field">
              <span>لینک کلیک روی اعلان (اختیاری)</span>
              <LinkField value={n.link} onChange={(link) => setN({ ...n, link })} catalog={catalog} />
            </label>
          )}
          {n.actions.map((a, i) => (
            <div className="actrow" key={i}>
              <div className="actrow__head">
                <b>دکمهٔ {toFa(i + 1)}</b>
                <button type="button" className="iconbtn iconbtn--sm" onClick={() => setN({ ...n, actions: n.actions.filter((_, j) => j !== i) })} aria-label={`حذف دکمهٔ ${i + 1}`}>
                  <Icon name="trash" size={15} />
                </button>
              </div>
              <label className="field">
                <span>متن دکمه</span>
                <input value={a.label} onChange={(e) => setAction(i, { label: e.target.value })} maxLength={24} placeholder={i ? 'مثلاً تماس با ما' : 'مثلاً خرید با تخفیف'} />
              </label>
              <LinkField value={a.link} onChange={(link) => setAction(i, { link })} catalog={catalog} />
              {a.label.trim() && !a.link && <p className="field__err">مقصد این دکمه را انتخاب کنید.</p>}
            </div>
          ))}
          {n.actions.length < 2 && (
            <button type="button" className="btn btn--light btn--sm" onClick={() => setN({ ...n, actions: [...n.actions, { label: '', link: n.link || '' }] })}>
              <Icon name="plus" size={15} />
              افزودن دکمه
            </button>
          )}
        </fieldset>

        <fieldset className="box" data-stagger>
          <legend>زمان و ارسال</legend>
          <label className="field">
            <span>انقضا (اختیاری — حداکثر ۳۰ روز)</span>
            <input type="datetime-local" value={toLocalInput(n.until)} onChange={(e) => setN({ ...n, until: fromLocalInput(e.target.value) })} />
          </label>
          {!editing && (
            <>
              <Switch label="اعلان روی صفحهٔ دستگاه‌ها (Push) — حتی وقتی اپ بسته است" checked={n.push} onChange={(v) => setN({ ...n, push: v })} />
              {n.push && (
                <div className="devpick" role="group" aria-label="دستگاه‌های گیرنده">
                  {Object.entries(DEVICE_LABEL).map(([k, v]) => (
                    <button type="button" key={k} className={`chip ${n.devices.includes(k) ? 'chip--on' : ''}`} aria-pressed={n.devices.includes(k)} onClick={() => toggleDevice(k)}>
                      <Icon name={k === 'desktop' ? 'grid' : 'phone'} size={14} />
                      {v}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </fieldset>
      </div>
      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onCancel} disabled={busy}>
          انصراف
        </button>
        <button className="btn btn--dark" onClick={send} disabled={busy || !n.title.trim() || badMedia || badAction || (!editing && n.push && !n.devices.length)}>
          <Icon name={editing ? 'check' : 'megaphone'} size={16} />
          {busy ? 'در حال ذخیره…' : editing ? 'ذخیرهٔ اصلاحات' : 'ارسال اعلان'}
        </button>
      </div>
    </>
  )
}

const FILTERS = { all: 'همه', group: 'گروهی', direct: 'اختصاصی', edited: 'ویرایش‌شده' }

export function AdminNotify({ toast, admin, catalog }) {
  const { data, loading, error, reload } = useApi('notifications?manage=1', 'admin')
  const users = useApi('users', 'admin', { enabled: can(admin.role, 'users') })
  const stats = useApi('push/stats', 'admin')
  const [edit, setEdit] = useState(null) // {} = اعلان تازه، {id…} = ویرایش
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const people = users.data?.items
  const term = q.trim().toLowerCase()
  const list = (data?.items || []).filter((n) => {
    const direct = /^(user|admin):/.test(n.audience)
    if (filter === 'group' && direct) return false
    if (filter === 'direct' && !direct) return false
    if (filter === 'edited' && !n.updatedAt) return false
    return !term || `${n.title} ${n.body} ${audLabelOf(n.audience, people)}`.toLowerCase().includes(term)
  })
  const s = stats.data

  const remove = (n) =>
    run(() => api(`notifications/${n.id}`, { method: 'DELETE', as: 'admin' }), toast, 'اعلان از مرکز اعلان همه حذف شد').then((ok) => {
      if (!ok) return
      reload()
      window.dispatchEvent(new Event('petnode:notifications'))
    })

  return (
    <>
      <PushToggle />
      <div className="nhero">
        <div>
          <h3 className="display">اعلان تازه بفرستید</h3>
          <p>با تصویر، ویدیو و دکمه — در مرکز اعلان سایت و روی صفحهٔ گوشی، تبلت و کامپیوتر.</p>
        </div>
        <button className="btn btn--dark" onClick={() => setEdit({})}>
          <Icon name="plus" size={17} />
          اعلان تازه
        </button>
      </div>

      {s && (
        <div className="stat stat--mini" aria-label="دستگاه‌های با اعلان فعال">
          <div>
            <b className="num">{toFa(s.total)}</b>
            <span>دستگاه فعال</span>
          </div>
          {Object.entries(DEVICE_LABEL).map(([k, v]) => (
            <div key={k}>
              <b className="num">{toFa(s.devices?.[k] || 0)}</b>
              <span>{v}</span>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <div className="panel__head">
          <h3 className="display">اعلان‌های ارسال‌شده</h3>
          <button className="iconbtn iconbtn--sm" onClick={reload} aria-label="تازه‌سازی">
            <Icon name="refresh" size={15} />
          </button>
        </div>
        <div className="toolbar" style={{ marginTop: 0 }}>
          <div className="search">
            <Icon name="search" size={16} style={{ flex: 'none' }} />
            <input aria-label="جست‌وجوی اعلان" placeholder="عنوان، متن یا گیرنده…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="chips-row" role="group" aria-label="فیلتر اعلان‌ها">
          {Object.entries(FILTERS).map(([k, v]) => (
            <button key={k} className={`chip ${filter === k ? 'chip--on' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {v}
            </button>
          ))}
        </div>
        {error && <p className="field__err" role="alert">{error.message}</p>}
        {loading && !data ? (
          <SkeletonRows count={3} />
        ) : list.length === 0 ? (
          <Empty icon="megaphone" title="اعلانی نیست" text="اعلان‌های منقضی یا قدیمی‌تر از ۳۰ روز خودکار پاک می‌شوند." />
        ) : (
          <div className="nlist">
            {list.map((n) => {
              const t = NOTIF_TYPES[n.type] || NOTIF_TYPES.info
              const m = mediaOf(n.media)
              return (
                <article className="ncard" key={n.id}>
                  <div className="ncard__main">
                    {n.image ? <Img src={n.image} alt="" className="ncard__thumb" /> : <span className={`notif__ic notif--${n.type}`}><Icon name={t.icon} size={17} /></span>}
                    <div className="ncard__txt">
                      <b>{n.title}</b>
                      {n.body && <p>{n.body}</p>}
                      <div className="ncard__tags">
                        <span className="pill pill--done">{t.label}</span>
                        <span className="pill pill--new">{audLabelOf(n.audience, people)}</span>
                        {m && <span className="pill pill--ok">{MEDIA_LABEL[m.kind]}</span>}
                        {n.actions?.length > 0 && <span className="pill pill--ok">{toFa(n.actions.length)} دکمه</span>}
                        {n.updatedAt && <span className="pill pill--bad">ویرایش‌شده</span>}
                      </div>
                      <small className="muted">
                        {fmtWhen(n.createdAt)}
                        {n.pushed?.targets ? ` · Push به ${toFa(n.pushed.sent)} از ${toFa(n.pushed.targets)} دستگاه` : ''}
                        {n.until ? ` · تا ${fmtDay(n.until)}` : ''}
                      </small>
                    </div>
                  </div>
                  <div className="ncard__act">
                    <button className="btn btn--light btn--sm" onClick={() => setEdit(n)}>
                      <Icon name="edit" size={15} />
                      ویرایش
                    </button>
                    <button
                      className="btn btn--light btn--sm"
                      onClick={() => {
                        const { id, createdAt, updatedAt, pushed, ...copy } = n
                        setEdit({ ...copy, _copy: true })
                      }}
                    >
                      <Icon name="refresh" size={15} />
                      ارسال دوباره
                    </button>
                    <ConfirmButton label="حذف" block={false} question="از مرکز اعلان همهٔ گیرنده‌ها حذف شود؟" onConfirm={() => remove(n)} />
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'ویرایش اعلان' : 'اعلان تازه'}>
        {edit && (
          <Composer
            key={edit.id || (edit._copy ? 'copy' : 'new')}
            preset={edit}
            users={people}
            catalog={catalog}
            toast={toast}
            onCancel={() => setEdit(null)}
            onSent={() => {
              setEdit(null)
              reload()
              stats.reload()
            }}
          />
        )}
      </Sheet>
    </>
  )
}

/* ================================================================ مشتریان */
const USER_TABS = { info: 'خلاصه', edit: 'ویرایش', access: 'دسترسی و حذف' }

function UserDetail({ user, onClose, onChanged, toast, canNotify, catalog }) {
  const [tab, setTab] = useState('info')
  const [pw, setPw] = useState('')
  const [notify, setNotify] = useState(false)
  const [form, setForm] = useState(() => ({ ...user, addresses: user.addresses || [] }))
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const setAddr = (i, k, v) => setForm((f) => ({ ...f, addresses: f.addresses.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }))
  const patch = async (body, message) => {
    if (busy) return false
    setBusy(true)
    const ok = await run(() => api(`users/${user.id}`, { method: 'PATCH', body, as: 'admin' }), toast, message)
    setBusy(false)
    if (ok) onChanged()
    return ok
  }
  const save = () => {
    const { firstName, lastName, phone, company, city, email, addresses, defaultAddressId } = form
    return patch({ firstName, lastName, phone, company, city, email, addresses, defaultAddressId }, 'اطلاعات مشتری ذخیره شد')
  }
  const dirty = ['firstName', 'lastName', 'phone', 'company', 'city', 'email', 'defaultAddressId'].some((k) => (form[k] || '') !== (user[k] || '')) || JSON.stringify(form.addresses) !== JSON.stringify(user.addresses || [])

  return (
    <>
      <div className="sheet__scroll">
        <div className="ucard" data-stagger>
          <span className="avatar">{user.firstName?.[0]}</span>
          <div>
            <b>
              {user.firstName} {user.lastName}
              {user.blocked && <span className="chip__n">مسدود</span>}
            </b>
            <span className="num">
              {toFa(user.phone)}
              {user.company ? ` · ${user.company}` : ''}
            </span>
          </div>
          <a className="iconbtn iconbtn--tint" href={`tel:${user.phone}`} aria-label="تماس با مشتری">
            <Icon name="phone" size={17} />
          </a>
        </div>

        <div className="tabs tabs--fill" role="tablist" data-stagger>
          {Object.entries(USER_TABS).map(([k, v]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {v}
            </button>
          ))}
        </div>

        {tab === 'info' && (
          <>
            <div className="stat stat--mini" data-stagger>
              <div>
                <b className="num">{toFa(user.orders)}</b>
                <span>سفارش</span>
              </div>
              <div>
                <b className="num">{price(user.spent)}</b>
                <span>خرید ({catalog?.settings?.currency})</span>
              </div>
              <div>
                <b>{fmtDay(user.createdAt)}</b>
                <span>عضویت</span>
              </div>
              <div>
                <b>{fmtDay(user.lastSeenAt || user.lastLoginAt)}</b>
                <span>آخرین بازدید</span>
              </div>
            </div>
            <dl className="pd__specs" data-stagger>
              <div>
                <dt>شهر</dt>
                <dd>{user.city || '—'}</dd>
              </div>
              <div>
                <dt>ایمیل</dt>
                <dd className="ltr">{user.email || '—'}</dd>
              </div>
            </dl>
            <div className="steplabel" data-stagger>
              <span>
                <Icon name="pin" size={12} />
              </span>
              نشانی‌ها
            </div>
            {user.addresses?.length ? (
              user.addresses.map((a) => (
                <div className="infocard" key={a.id} style={{ marginBottom: 8 }} data-stagger>
                  <b>
                    {a.label}
                    {user.defaultAddressId === a.id && <span className="chip__n">پیش‌فرض</span>}
                  </b>
                  <p style={{ margin: 0, fontSize: 12 }}>{addressLine(a)}</p>
                </div>
              ))
            ) : (
              <p className="muted">نشانی ذخیره‌شده‌ای ندارد.</p>
            )}
            {canNotify && (
              <button className="btn btn--light btn--block" style={{ marginTop: 14 }} onClick={() => setNotify(true)}>
                <Icon name="megaphone" size={16} />
                ارسال اعلان اختصاصی به این مشتری
              </button>
            )}
          </>
        )}

        {tab === 'edit' && (
          <form
            id="user-edit"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <div className="row2">
              <label className="field">
                <span>نام</span>
                <input value={form.firstName || ''} onChange={set('firstName')} required maxLength={80} />
              </label>
              <label className="field">
                <span>نام خانوادگی</span>
                <input value={form.lastName || ''} onChange={set('lastName')} required maxLength={80} />
              </label>
            </div>
            <label className="field">
              <span>شماره موبایل</span>
              <input value={form.phone || ''} onChange={set('phone')} inputMode="tel" className="ltr" required />
              {form.phone !== user.phone && <span className="field__hint">با تغییر شماره، مشتری از همهٔ دستگاه‌ها خارج می‌شود و باید با شمارهٔ تازه وارد شود.</span>}
            </label>
            <div className="row2">
              <label className="field">
                <span>فروشگاه / شرکت</span>
                <input value={form.company || ''} onChange={set('company')} maxLength={80} />
              </label>
              <label className="field">
                <span>شهر</span>
                <input value={form.city || ''} onChange={set('city')} maxLength={80} />
              </label>
            </div>
            <label className="field">
              <span>ایمیل</span>
              <input value={form.email || ''} onChange={set('email')} type="email" className="ltr" maxLength={120} />
            </label>

            {form.addresses.map((a, i) => (
              <fieldset className="box" key={a.id}>
                <legend>{a.label || `نشانی ${toFa(i + 1)}`}</legend>
                <div className="row2">
                  <label className="field">
                    <span>عنوان</span>
                    <input value={a.label || ''} onChange={(e) => setAddr(i, 'label', e.target.value)} />
                  </label>
                  <label className="field">
                    <span>پلاک / طبقه / واحد</span>
                    <div className="trio">
                      <input value={a.plate || ''} onChange={(e) => setAddr(i, 'plate', e.target.value)} placeholder="پلاک" aria-label="پلاک" />
                      <input value={a.floor || ''} onChange={(e) => setAddr(i, 'floor', e.target.value)} placeholder="طبقه" aria-label="طبقه" />
                      <input value={a.unit || ''} onChange={(e) => setAddr(i, 'unit', e.target.value)} placeholder="واحد" aria-label="واحد" />
                    </div>
                  </label>
                </div>
                <label className="field">
                  <span>نشانی کامل</span>
                  <textarea value={a.text || ''} onChange={(e) => setAddr(i, 'text', e.target.value)} required style={{ minHeight: 64 }} />
                </label>
                <div className="toolbar" style={{ marginTop: 0 }}>
                  <button type="button" className={`chip ${form.defaultAddressId === a.id ? 'chip--on' : ''}`} onClick={() => setForm({ ...form, defaultAddressId: a.id })}>
                    {form.defaultAddressId === a.id ? '✓ نشانی پیش‌فرض' : 'پیش‌فرض کن'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    onClick={() => setForm({ ...form, addresses: form.addresses.filter((x) => x.id !== a.id), defaultAddressId: form.defaultAddressId === a.id ? null : form.defaultAddressId })}
                  >
                    <Icon name="trash" size={14} />
                    حذف نشانی
                  </button>
                </div>
              </fieldset>
            ))}
          </form>
        )}

        {tab === 'access' && (
          <>
            <Switch label="حساب مسدود است (مشتری نمی‌تواند وارد شود)" checked={Boolean(user.blocked)} onChange={(v) => patch({ blocked: v }, v ? 'حساب مسدود شد' : 'حساب آزاد شد')} />
            <label className="field" style={{ marginTop: 14 }}>
              <span>رمز تازه برای مشتری</span>
              <div className="coupon">
                <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="حداقل ۶ نویسه" className="ltr" />
                <button
                  type="button"
                  className="btn btn--light btn--sm"
                  disabled={busy || pw.length < 6}
                  onClick={() => patch({ password: pw }, 'رمز تازه تنظیم شد؛ آن را به مشتری بگویید').then((ok) => ok && setPw(''))}
                >
                  تنظیم رمز
                </button>
              </div>
            </label>
            <div className="dangerzone">
              <b>حذف حساب مشتری</b>
              <p>امکان ورود و اعلان‌های اختصاصی او حذف می‌شود. سفارش‌ها و فاکتورهای قبلی برای سوابق فروش باقی می‌مانند.</p>
              <ConfirmButton
                label="حذف حساب"
                question={`حساب ${user.firstName} ${user.lastName} برای همیشه حذف شود؟`}
                onConfirm={() =>
                  run(() => api(`users/${user.id}`, { method: 'DELETE', as: 'admin' }), toast, 'حساب مشتری حذف شد').then((ok) => {
                    if (ok) {
                      onChanged()
                      onClose()
                    }
                  })
                }
              />
            </div>
          </>
        )}
      </div>
      <div className="sheet__foot">
        {tab === 'edit' ? (
          <>
            <button className="btn btn--light" onClick={() => setForm({ ...user, addresses: user.addresses || [] })} disabled={!dirty || busy}>
              بازگردانی
            </button>
            <button className="btn btn--dark" type="submit" form="user-edit" disabled={!dirty || busy}>
              <Icon name="check" size={17} />
              {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
            </button>
          </>
        ) : (
          <button className="btn btn--dark" onClick={onClose}>
            بستن
          </button>
        )}
      </div>

      <Sheet open={notify} onClose={() => setNotify(false)} title="اعلان اختصاصی">
        {notify && (
          <Composer
            preset={{ audience: `user:${user.id}`, type: 'info' }}
            users={[user]}
            catalog={catalog}
            toast={toast}
            onCancel={() => setNotify(false)}
            onSent={() => setNotify(false)}
          />
        )}
      </Sheet>
    </>
  )
}

export function AdminUsers({ toast, admin, catalog }) {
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
        {current && <UserDetail key={current.id} user={current} onClose={() => setOpenId(null)} onChanged={reload} toast={toast} canNotify={can(admin.role, 'notify')} catalog={catalog} />}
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

const ONLINE_MS = 10 * 60 * 1000
const since = (ts) => {
  if (!ts) return '—'
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 1) return 'همین حالا'
  if (m < 60) return `${toFa(m)} دقیقه پیش`
  const h = Math.round(m / 60)
  if (h < 48) return `${toFa(h)} ساعت پیش`
  return fmtDay(ts)
}

function AdminEditor({ item, me, onClose, onChanged, toast, onAudit }) {
  const isNew = !item.id
  const self = item.id === me.id
  const [a, setA] = useState({ username: '', name: '', phone: '', role: 'editor', password: '', active: true, ...item })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setA({ ...a, [k]: e.target.value })
  const online = item.lastSeenAt && Date.now() - item.lastSeenAt < ONLINE_MS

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

  const revoke = () =>
    run(() => api(`admins/${a.id}`, { method: 'PATCH', body: { revoke: true }, as: 'admin' }), toast, `«${a.name}» از همهٔ دستگاه‌ها خارج شد`).then((ok) => ok && onChanged())

  return (
    <>
      <div className="sheet__scroll">
        {!isNew && (
          <div data-stagger>
            <div className="ucard">
              <span className={`avatar ${online ? 'avatar--online' : ''}`}>{(item.name || item.username)[0]}</span>
              <div>
                <b>
                  {item.name}
                  {self && <span className="chip__n">شما</span>}
                </b>
                <span>
                  <span dir="ltr">@{item.username}</span> · {ROLES[item.role]?.label}
                  {online ? ' · آنلاین' : ''}
                </span>
              </div>
            </div>
            <div className="stat stat--mini" style={{ marginTop: 10 }}>
              <div>
                <b className="num">{toFa(item.actions || 0)}</b>
                <span>کار در ۳۰ روز</span>
              </div>
              <div className={item.failedLogins ? 'stat--warn' : ''}>
                <b className="num">{toFa(item.failedLogins || 0)}</b>
                <span>ورود ناموفق</span>
              </div>
              <div>
                <b className="num">{toFa(item.logins || 0)}</b>
                <span>ورود موفق</span>
              </div>
              <div>
                <b className="num">{toFa(item.devices || 0)}</b>
                <span>دستگاه با اعلان</span>
              </div>
            </div>
            <dl className="pd__specs">
              <div>
                <dt>آخرین بازدید</dt>
                <dd>{since(item.lastSeenAt)}</dd>
              </div>
              <div>
                <dt>آخرین ورود</dt>
                <dd>{since(item.lastLoginAt)}</dd>
              </div>
              <div>
                <dt>آخرین دستگاه</dt>
                <dd>{item.lastDevice || '—'}</dd>
              </div>
              <div>
                <dt>آخرین IP</dt>
                <dd dir="ltr" className="num" style={{ textAlign: 'right' }}>
                  {item.lastIp || '—'}
                </dd>
              </div>
              <div>
                <dt>عضویت</dt>
                <dd>{fmtDay(item.createdAt)}</dd>
              </div>
              <div>
                <dt>آخرین کار</dt>
                <dd>{since(item.lastActionAt)}</dd>
              </div>
            </dl>
            <div className="toolbar">
              <button className="btn btn--light btn--sm" onClick={() => onAudit?.(item.id)}>
                <Icon name="live" size={15} />
                گزارش کارهای این مدیر
              </button>
              {!self && (
                <button className="btn btn--light btn--sm" onClick={revoke}>
                  <Icon name="logout" size={15} />
                  خروج اجباری از همهٔ دستگاه‌ها
                </button>
              )}
            </div>
            <div className="steplabel">
              <span>
                <Icon name="edit" size={12} />
              </span>
              ویرایش حساب
            </div>
          </div>
        )}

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
        {!isNew && !self && (
          <div data-stagger>
            <Switch label="حساب فعال است" checked={a.active !== false} onChange={(v) => setA({ ...a, active: v })} />
            <div className="dangerzone">
              <b>حذف مدیر</b>
              <p>حساب و دسترسی‌اش حذف می‌شود؛ کارهایی که کرده در گزارش فعالیت می‌ماند.</p>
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

export function AdminAdmins({ toast, admin, onAudit }) {
  const { data, loading, error, reload } = useApi('admins', 'admin')
  const [edit, setEdit] = useState(null)
  const list = data?.items || []
  const online = list.filter((a) => a.lastSeenAt && Date.now() - a.lastSeenAt < ONLINE_MS).length

  if (loading && !data) return <SkeletonRows count={3} />
  if (error && !data) return <Empty icon="shield" title="فهرست مدیران خوانده نشد" text={error.message} />

  return (
    <>
      <div className="stat stat--mini">
        <div>
          <b className="num">{toFa(list.filter((a) => a.active !== false).length)}</b>
          <span>مدیر فعال</span>
        </div>
        <div>
          <b className="num">{toFa(online)}</b>
          <span>آنلاین</span>
        </div>
        <div>
          <b className="num">{toFa(list.reduce((s, a) => s + (a.actions || 0), 0))}</b>
          <span>کار در ۳۰ روز</span>
        </div>
        <div className={list.some((a) => a.failedLogins) ? 'stat--warn' : ''}>
          <b className="num">{toFa(list.reduce((s, a) => s + (a.failedLogins || 0), 0))}</b>
          <span>ورود ناموفق</span>
        </div>
      </div>
      <div className="toolbar">
        <button className="btn btn--dark btn--sm" onClick={() => setEdit({})}>
          <Icon name="plus" size={16} />
          مدیر جدید
        </button>
        <button className="btn btn--light btn--sm" onClick={() => onAudit?.('')}>
          <Icon name="live" size={15} />
          گزارش فعالیت همه
        </button>
      </div>
      <p className="muted">رمزها با scrypt هش می‌شوند و هیچ‌جا قابل مشاهده نیستند. هر مدیر فقط بخش‌هایی را می‌بیند که نقشش اجازه می‌دهد.</p>
      <div className="nlist">
        {list.map((a) => {
          const on = a.lastSeenAt && Date.now() - a.lastSeenAt < ONLINE_MS
          return (
            <button className={`ncard admrow ${a.active === false ? 'row-item--off' : ''}`} key={a.id} onClick={() => setEdit(a)}>
              <div className="ncard__main">
                <span className={`avatar avatar--sm ${on ? 'avatar--online' : ''}`}>{(a.name || a.username)[0]}</span>
                <div className="ncard__txt">
                  <b>
                    {a.name}
                    {a.id === admin.id && <span className="chip__n">شما</span>}
                  </b>
                  <small className="muted">
                    <span dir="ltr">@{a.username}</span>
                    {a.phone ? <span className="num"> · {toFa(a.phone)}</span> : null}
                  </small>
                  <div className="ncard__tags">
                    <span className={`pill ${a.active === false ? 'pill--bad' : a.role === 'owner' ? 'pill--new' : 'pill--ok'}`}>{a.active === false ? 'غیرفعال' : ROLES[a.role]?.label}</span>
                    <span className="pill pill--done">{on ? 'آنلاین' : `بازدید ${since(a.lastSeenAt || a.lastLoginAt)}`}</span>
                    <span className="pill pill--done">{toFa(a.actions || 0)} کار / ۳۰ روز</span>
                    {a.failedLogins > 0 && <span className="pill pill--bad">{toFa(a.failedLogins)} ورود ناموفق</span>}
                    {a.devices > 0 && <span className="pill pill--done">{toFa(a.devices)} دستگاه</span>}
                  </div>
                  {a.lastDevice && (
                    <small className="muted">
                      {a.lastDevice}
                      {a.lastIp ? (
                        <>
                          {' · '}
                          <span dir="ltr" className="num">
                            {a.lastIp}
                          </span>
                        </>
                      ) : null}
                    </small>
                  )}
                </div>
              </div>
            </button>
          )
        })}
      </div>
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'مدیر' : 'مدیر جدید'}>
        {edit && (
          <AdminEditor
            key={edit.id || 'new'}
            item={edit}
            me={admin}
            onClose={() => setEdit(null)}
            onChanged={reload}
            toast={toast}
            onAudit={(id) => {
              setEdit(null)
              onAudit?.(id)
            }}
          />
        )}
      </Sheet>
    </>
  )
}
