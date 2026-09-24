import { useEffect, useState } from 'react'
import { auth, api, useApi, useSession } from '../lib/api.js'
import { price, toFa } from '../lib/format.js'
import { go } from '../lib/nav.js'
import { ORDER_STATUS, ROLES } from '../lib/shared.js'
import AddressForm, { addressLine, emptyAddress } from './AddressForm.jsx'
import { NotifList, PushToggle, fmtWhen, openNotifLink } from './Notifications.jsx'
import { Empty, Icon, Sheet, SkeletonRows } from './ui.jsx'
import InvoiceButton from './Invoice.jsx'

/* پنل مشتری: ورود/ثبت‌نام، سفارش‌ها، پروفایل، نشانی‌ها، اعلان‌ها و امنیت */

const statusOf = (id) => ORDER_STATUS.find((s) => s.id === id) || ORDER_STATUS[0]

/* --------------------------------------------------------- ورود / ثبت‌نام */
function AuthForm({ toast }) {
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ phone: '', password: '', firstName: '', lastName: '', company: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value })
    setErr('')
  }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      if (mode === 'login') {
        // مدیر هم از همین فرم وارد می‌شود (شماره یا نام کاربری) — لازم نیست /admin را تایپ کند
        const r = await auth.login(f.phone, f.password)
        if (r.admin && !r.user) {
          toast('به پنل مدیریت خوش آمدید')
          setBusy(false)
          return go('/admin')
        }
        toast(r.admin ? 'خوش آمدید — پنل مدیریت هم برایتان باز است' : 'خوش آمدید')
      } else {
        await auth.register(f)
        toast('حساب شما ساخته شد')
      }
    } catch (ex) {
      setErr(ex.message)
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="authbox">
      <div className="hero-card" style={{ textAlign: 'center' }}>
        <div className="avatar" style={{ margin: '0 auto' }}>
          <Icon name="user" size={22} />
        </div>
        <h2 className="display">{mode === 'login' ? 'ورود به حساب' : 'ساخت حساب مشتری'}</h2>
        <p>سفارش‌هایتان را پیگیری کنید، نشانی‌ها را ذخیره کنید و سریع‌تر سفارش بدهید.</p>
      </div>

      <div className="viewtabs" role="group" style={{ display: 'flex', margin: '18px 0 14px' }}>
        <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={mode === 'login'} onClick={() => setMode('login')}>
          ورود
        </button>
        <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={mode === 'register'} onClick={() => setMode('register')}>
          ثبت‌نام
        </button>
      </div>

      {mode === 'register' && (
        <>
          <div className="row2">
            <label className="field">
              <span>نام</span>
              <input value={f.firstName} onChange={set('firstName')} autoComplete="given-name" required />
            </label>
            <label className="field">
              <span>نام خانوادگی</span>
              <input value={f.lastName} onChange={set('lastName')} autoComplete="family-name" required />
            </label>
          </div>
          <label className="field">
            <span>نام فروشگاه / شرکت (اختیاری)</span>
            <input value={f.company} onChange={set('company')} autoComplete="organization" />
          </label>
        </>
      )}

      <label className="field">
        <span>{mode === 'login' ? 'شماره موبایل (یا نام کاربری مدیر)' : 'شماره موبایل'}</span>
        <input
          value={f.phone}
          onChange={set('phone')}
          inputMode={mode === 'login' ? 'text' : 'tel'}
          autoComplete={mode === 'login' ? 'username' : 'tel'}
          autoCapitalize="none"
          spellCheck={false}
          placeholder="۰۹۱۲۱۲۳۴۵۶۷"
          style={{ direction: 'ltr', textAlign: 'right' }}
          required
        />
      </label>
      <label className={`field ${err ? 'field--err' : ''}`}>
        <span>رمز عبور</span>
        <input
          type="password"
          value={f.password}
          onChange={set('password')}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          placeholder={mode === 'register' ? 'حداقل ۶ نویسه' : '••••••'}
          required
        />
        {err && <span className="field__err">{err}</span>}
      </label>

      <button className="btn btn--dark btn--block" type="submit" disabled={busy}>
        {busy ? 'لطفاً صبر کنید…' : mode === 'login' ? 'ورود' : 'ساخت حساب'}
      </button>
      {mode === 'login' && (
        <p className="note" style={{ margin: '14px 0 0' }}>
          رمز را فراموش کرده‌اید؟ با فروشگاه تماس بگیرید تا رمز تازه برایتان تنظیم شود.
        </p>
      )}
    </form>
  )
}

/* --------------------------------------------------------- سفارش‌ها */
function OrderDetail({ order, settings, onClose, onReorder, onChanged, toast }) {
  const [busy, setBusy] = useState(false)
  const st = statusOf(order.status)
  const steps = ORDER_STATUS.filter((s) => s.id !== 'canceled')
  const reached = steps.findIndex((s) => s.id === order.status)

  const cancel = async () => {
    setBusy(true)
    try {
      await api(`orders/${order.id}`, { method: 'PATCH', body: { status: 'canceled' }, as: 'user' })
      toast('سفارش لغو شد')
      onChanged()
    } catch (e) {
      toast(e.message)
    }
    setBusy(false)
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="ordhead" data-stagger>
          <div>
            <div className="eyebrow">کد پیگیری</div>
            <h1 className="display num">{toFa(order.code)}</h1>
            <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--muted)' }}>{fmtWhen(order.createdAt)}</p>
          </div>
          <span className={`pill pill--${st.tone}`}>{st.label}</span>
        </div>

        <InvoiceButton order={order} settings={settings} />
        {order.status !== 'canceled' && (
          <ol className="track" data-stagger>
            {steps.map((s, i) => (
              <li key={s.id} className={i <= reached ? 'on' : ''}>
                <span />
                {s.label}
              </li>
            ))}
          </ol>
        )}

        <div className="steplabel" data-stagger>
          <span>۱</span> اقلام
        </div>
        <div data-stagger>
          {order.items.map((i) => (
            <div className="row-item" key={i.id}>
              <div className="row-item__main">
                <b>{i.name}</b>
                <span>
                  {i.priceUnit || i.pack}
                  <span className="sep">·</span>
                  <span className="num">{toFa(i.qty)}</span> بسته × <span className="num">{price(i.price)}</span>
                </span>
              </div>
              <span className="line__price num">{price(i.price * i.qty)}</span>
            </div>
          ))}
          {order.discount > 0 && (
            <div className="totals__row totals__row--save" style={{ padding: '8px 4px' }}>
              <span>تخفیف {order.coupon || ''}</span>
              <span className="num">− {price(order.discount)}</span>
            </div>
          )}
          <div className="totals__grand">
            <h3 className="display">مجموع</h3>
            <b className="num">
              {price(order.total)} {settings.currency}
            </b>
          </div>
        </div>

        <div className="steplabel" data-stagger>
          <span>۲</span> نشانی تحویل
        </div>
        <div className="infocard" data-stagger>
          <p style={{ margin: 0, lineHeight: 2 }}>{addressLine(order.address)}</p>
          {order.note && <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--muted)' }}>توضیح شما: {order.note}</p>}
        </div>

        {order.status === 'new' && (
          <button className="btn btn--danger btn--block btn--sm" style={{ marginTop: 18 }} onClick={cancel} disabled={busy} data-stagger>
            <Icon name="x" size={15} />
            لغو سفارش
          </button>
        )}
      </div>
      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          بستن
        </button>
        <button className="btn btn--dark" onClick={() => onReorder(order.items)}>
          <Icon name="refresh" size={16} />
          سفارش دوباره
        </button>
      </div>
    </>
  )
}

function Orders({ settings, onReorder, toast, focus }) {
  const { data, loading, error, reload } = useApi('orders', 'user')
  const [openId, setOpenId] = useState(focus || null)
  // اعلان تغییر وضعیت (Push) → فهرست تازه و همان سفارش باز
  useEffect(() => {
    const onPush = () => reload()
    window.addEventListener('petnode:push', onPush)
    return () => window.removeEventListener('petnode:push', onPush)
  }, [reload])
  const orders = data?.items || []
  const current = orders.find((o) => o.id === openId)

  if (loading && !data) return <SkeletonRows count={3} />
  if (error) return <Empty icon="bag" title="سفارش‌ها خوانده نشد" text={error.message} />
  if (!orders.length) return <Empty icon="bag" title="هنوز سفارشی ندارید" text="سفارش‌هایی که با این حساب ثبت کنید اینجا نمایش داده می‌شوند." />

  return (
    <>
      <div className="rows">
        {orders.map((o) => (
          <button className="row-item" key={o.id} onClick={() => setOpenId(o.id)} style={{ width: '100%' }}>
            <div className={`ordcode pill--${statusOf(o.status).tone}`}>
              <span className="num">{toFa(o.code)}</span>
            </div>
            <div className="row-item__main">
              <b>{statusOf(o.status).label}</b>
              <span>
                {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(o.createdAt))}
                <span className="sep">·</span>
                <span className="num">{toFa(o.items.length)}</span> قلم
              </span>
            </div>
            <div className="line__price num">{price(o.total)}</div>
          </button>
        ))}
      </div>
      <Sheet open={Boolean(current)} onClose={() => setOpenId(null)} title="جزئیات سفارش">
        {current && (
          <OrderDetail
            key={current.id}
            order={current}
            settings={settings}
            toast={toast}
            onClose={() => setOpenId(null)}
            onChanged={reload}
            onReorder={onReorder}
          />
        )}
      </Sheet>
    </>
  )
}

/* --------------------------------------------------------- پروفایل */
function Profile({ user, toast }) {
  const [f, setF] = useState(user)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await auth.updateProfile({ firstName: f.firstName, lastName: f.lastName, company: f.company, city: f.city, email: f.email })
      toast('پروفایل ذخیره شد')
    } catch (ex) {
      toast(ex.message)
    }
    setBusy(false)
  }

  return (
    <form onSubmit={save}>
      <div className="row2">
        <label className="field">
          <span>نام</span>
          <input value={f.firstName} onChange={set('firstName')} />
        </label>
        <label className="field">
          <span>نام خانوادگی</span>
          <input value={f.lastName} onChange={set('lastName')} />
        </label>
      </div>
      <label className="field">
        <span>شماره موبایل</span>
        <input value={toFa(user.phone)} disabled style={{ direction: 'ltr', textAlign: 'right' }} />
      </label>
      <div className="row2">
        <label className="field">
          <span>نام فروشگاه / شرکت</span>
          <input value={f.company || ''} onChange={set('company')} />
        </label>
        <label className="field">
          <span>شهر</span>
          <input value={f.city || ''} onChange={set('city')} />
        </label>
      </div>
      <label className="field">
        <span>ایمیل (اختیاری)</span>
        <input value={f.email || ''} onChange={set('email')} type="email" style={{ direction: 'ltr', textAlign: 'right' }} />
      </label>
      <button className="btn btn--dark btn--block" disabled={busy}>
        <Icon name="check" size={17} />
        ذخیره پروفایل
      </button>
    </form>
  )
}

/* --------------------------------------------------------- نشانی‌ها */
function Addresses({ user, settings, toast }) {
  const [edit, setEdit] = useState(null) // آدرس در حال ویرایش یا {} برای جدید
  const [errors, setErrors] = useState({})
  const list = user.addresses || []

  const persist = async (addresses, defaultAddressId = user.defaultAddressId) => {
    try {
      await auth.updateProfile({ addresses, defaultAddressId })
      return true
    } catch (e) {
      toast(e.message)
      return false
    }
  }

  const save = async () => {
    const e = {}
    if (!edit.text?.trim()) e.text = 'نشانی را بنویسید'
    if (!edit.lat) e.geo = 'موقعیت روی نقشه انتخاب نشده است'
    setErrors(e)
    if (Object.keys(e).length) return
    const next = edit.id ? list.map((a) => (a.id === edit.id ? edit : a)) : [...list, { ...edit, id: 'ad' + Date.now().toString(36) }]
    if (await persist(next, user.defaultAddressId || next[0]?.id)) {
      toast('نشانی ذخیره شد')
      setEdit(null)
    }
  }

  return (
    <>
      {list.length === 0 && <Empty icon="pin" title="نشانی ذخیره‌شده‌ای ندارید" text="نشانی‌ها را یک بار ذخیره کنید و موقع سفارش فقط انتخاب کنید." />}
      <div className="rows">
        {list.map((a) => (
          <div className="row-item" key={a.id}>
            <Icon name="pin" size={18} style={{ flex: 'none', color: 'var(--accent)' }} />
            <div className="row-item__main">
              <b>
                {a.label}
                {user.defaultAddressId === a.id && <span className="chip__n">پیش‌فرض</span>}
              </b>
              <span>{addressLine(a)}</span>
            </div>
            <div className="row-item__act">
              {user.defaultAddressId !== a.id && (
                <button className="iconbtn iconbtn--sm" onClick={() => persist(list, a.id)} aria-label="پیش‌فرض کردن">
                  <Icon name="star" size={15} />
                </button>
              )}
              <button className="iconbtn iconbtn--sm iconbtn--accent" onClick={() => setEdit(a)} aria-label="ویرایش">
                <Icon name="edit" size={15} />
              </button>
              <button
                className="iconbtn iconbtn--sm"
                onClick={() => persist(list.filter((x) => x.id !== a.id), user.defaultAddressId === a.id ? null : user.defaultAddressId)}
                aria-label="حذف"
              >
                <Icon name="trash" size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
      {list.length < 10 && (
        <button className="btn btn--light btn--block" style={{ marginTop: 14 }} onClick={() => setEdit({ ...emptyAddress })}>
          <Icon name="plus" size={16} />
          افزودن نشانی
        </button>
      )}

      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'ویرایش نشانی' : 'نشانی جدید'}>
        {edit && (
          <>
            <div className="sheet__scroll">
              <AddressForm value={edit} onChange={setEdit} errors={errors} tiles={settings.mapTiles} withLabel />
            </div>
            <div className="sheet__foot">
              <button className="btn btn--light" onClick={() => setEdit(null)}>
                انصراف
              </button>
              <button className="btn btn--dark" onClick={save}>
                <Icon name="check" size={17} />
                ذخیره نشانی
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}

/* --------------------------------------------------------- امنیت */
export function PasswordForm({ onSubmit, toast, hint }) {
  const [f, setF] = useState({ current: '', next: '', again: '' })
  const [err, setErr] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    if (f.next !== f.again) return setErr('تکرار رمز جدید یکسان نیست')
    try {
      await onSubmit(f.current, f.next)
      setF({ current: '', next: '', again: '' })
      toast('رمز عبور عوض شد؛ نشست‌های دیگر خارج شدند')
    } catch (ex) {
      setErr(ex.message)
    }
  }
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value })
    setErr('')
  }
  return (
    <form onSubmit={submit}>
      <label className="field">
        <span>رمز فعلی</span>
        <input type="password" value={f.current} onChange={set('current')} autoComplete="current-password" required />
      </label>
      <div className="row2">
        <label className="field">
          <span>رمز جدید</span>
          <input type="password" value={f.next} onChange={set('next')} autoComplete="new-password" placeholder={hint} required />
        </label>
        <label className={`field ${err ? 'field--err' : ''}`}>
          <span>تکرار رمز جدید</span>
          <input type="password" value={f.again} onChange={set('again')} autoComplete="new-password" required />
        </label>
      </div>
      {err && <p className="field__err" style={{ marginTop: -6 }}>{err}</p>}
      <button className="btn btn--dark btn--block">
        <Icon name="lock" size={16} />
        تغییر رمز
      </button>
    </form>
  )
}

/* --------------------------------------------------------- صفحه */
const TABS = [
  { id: 'orders', label: 'سفارش‌ها', icon: 'bag' },
  { id: 'profile', label: 'پروفایل', icon: 'user' },
  { id: 'addresses', label: 'نشانی‌ها', icon: 'pin' },
  { id: 'notifs', label: 'اعلان‌ها', icon: 'bell' },
  { id: 'security', label: 'امنیت', icon: 'lock' },
]

/** میان‌بر پنل برای مدیری که از فرم اپ وارد شده */
function AdminShortcut() {
  const admin = useSession('admin')?.admin
  if (!admin) return null
  return (
    <div className="adminshort">
      <button className="termslink" onClick={() => go('/admin')}>
        <Icon name="shield" size={17} />
        <span>
          <b>پنل مدیریت</b>
          <small>
            {admin.name} · {ROLES[admin.role]?.label}
          </small>
        </span>
        <Icon name="chevron" size={14} style={{ transform: 'scaleX(-1)', opacity: 0.4 }} />
      </button>
      <button className="btn btn--light btn--sm" onClick={auth.adminLogout} aria-label="خروج از حساب مدیریت">
        <Icon name="logout" size={15} />
        خروج مدیر
      </button>
    </div>
  )
}

export default function Account({ catalog, toast, onReorder, notifs, onInstall }) {
  const session = useSession('user')
  // ?order=… از کلیک روی اعلان سفارش
  const [focus] = useState(() => new URLSearchParams(location.search).get('order'))
  const [tab, setTab] = useState('orders')
  const [seenAt] = useState(notifs.seen)

  // پروفایل روی دستگاه دیگری عوض شده باشد؛ با ورود به صفحه تازه می‌شود
  useEffect(() => {
    auth.refreshUser().catch(() => {})
    if (focus) history.replaceState(history.state, '', location.pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (tab === 'notifs' && notifs.unread) notifs.markSeen()
  }, [tab, notifs])

  if (!session)
    return (
      <>
        <AdminShortcut />
        <AuthForm toast={toast} />
      </>
    )
  const { user } = session

  return (
    <>
      <AdminShortcut />
      <div className="hero-card acct">
        <div className="avatar">{user.firstName?.[0] || 'م'}</div>
        <div>
          <h2 className="display">
            {user.firstName} {user.lastName}
          </h2>
          <p className="num">
            {toFa(user.phone)}
            {user.company ? ` · ${user.company}` : ''}
          </p>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={15} />
            {t.label}
            {t.id === 'notifs' && notifs.unread > 0 && <span className="chip__n num">{toFa(notifs.unread)}</span>}
          </button>
        ))}
      </div>

      <div className="tabbody">
        {tab === 'orders' && <Orders settings={catalog.settings} onReorder={onReorder} toast={toast} focus={focus} />}
        {tab === 'profile' && <Profile key={user.id} user={user} toast={toast} />}
        {tab === 'addresses' && <Addresses user={user} settings={catalog.settings} toast={toast} />}
        {tab === 'notifs' && (
          <>
            <PushToggle onInstall={onInstall} />
            <NotifList items={notifs.items} seen={seenAt} onDismiss={notifs.dismiss} onRestore={notifs.restore} onLink={openNotifLink} />
          </>
        )}
        {tab === 'security' && (
          <>
            <PasswordForm onSubmit={auth.userPassword} toast={toast} hint="حداقل ۶ نویسه" />
            <button
              className="btn btn--light btn--block"
              style={{ marginTop: 18 }}
              onClick={() => {
                auth.logout()
                toast('از حساب خارج شدید')
              }}
            >
              <Icon name="logout" size={17} />
              خروج از حساب
            </button>
          </>
        )}
      </div>
    </>
  )
}
