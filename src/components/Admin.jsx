import { useEffect, useMemo, useState } from 'react'
import { auth, useApi, useSession } from '../lib/api.js'
import { price, toFa } from '../lib/format.js'
import { go as navTo } from '../lib/nav.js'
import { retrySync, useSyncStatus } from '../lib/store.js'
import { can, isAvailable, ORDER_STATUS, ROLES, stockOf } from '../lib/shared.js'
import { Icon, Sheet } from './ui.jsx'
import { NotifList, openNotifLink, PushToggle, useNotifications } from './Notifications.jsx'
import { PermissionsSheet, usePermissionPrompt } from './Permissions.jsx'
import { PasswordForm } from './Account.jsx'
import AdminOrders from './AdminOrders.jsx'
import AdminProducts from './AdminProducts.jsx'
import AdminDiscounts from './AdminDiscounts.jsx'
import { AdminBanners, AdminCategories, AdminPages, AdminPopups } from './AdminContent.jsx'
import { AdminAdmins, AdminNotify, AdminUsers } from './AdminPeople.jsx'
import AdminSettings from './AdminSettings.jsx'
import AdminDevices from './AdminDevices.jsx'
import AdminAudit, { RecentActivity } from './AdminAudit.jsx'

/* پنل مدیریت روی /admin — ورود با نام کاربری و رمز (scrypt روی سرور)،
   نقش‌ها و دسترسی‌ها از src/lib/shared.js، هر بخش فقط برای نقش مجاز دیده می‌شود.
   دسترسی واقعی را سرور کنترل می‌کند؛ پنهان‌کردن منو فقط برای راحتی است. */

const SECTIONS = [
  { id: 'dashboard', label: 'داشبورد', short: 'خانه', icon: 'chart', group: 'sales' },
  { id: 'orders', label: 'سفارش‌ها', short: 'سفارش', icon: 'bag', perm: 'orders', group: 'sales' },
  { id: 'users', label: 'مشتریان', short: 'مشتری', icon: 'users', perm: 'users', group: 'sales' },
  { id: 'products', label: 'محصولات و موجودی', short: 'محصول', icon: 'box', perm: 'catalog', group: 'catalog' },
  { id: 'categories', label: 'دسته‌بندی‌ها', icon: 'grid', perm: 'catalog', group: 'catalog' },
  { id: 'discounts', label: 'تخفیف و کوپن', icon: 'percent', perm: ['catalog', 'coupons'], group: 'catalog' },
  { id: 'notify', label: 'اعلان‌ها', short: 'اعلان', icon: 'megaphone', perm: 'notify', group: 'content' },
  { id: 'banners', label: 'بنرها', icon: 'image', perm: 'content', group: 'content' },
  { id: 'popups', label: 'پاپ‌آپ تبلیغاتی', icon: 'layers', perm: 'content', group: 'content' },
  { id: 'devices', label: 'دستگاه‌های متصل', icon: 'bell', perm: 'notify', group: 'content' },
  { id: 'pages', label: 'صفحهٔ شرایط', icon: 'file', perm: 'content', group: 'content' },
  { id: 'admins', label: 'مدیران', icon: 'shield', perm: 'admins', group: 'system' },
  { id: 'audit', label: 'گزارش فعالیت مدیران', icon: 'live', perm: 'admins', group: 'system' },
  { id: 'settings', label: 'تنظیمات فروشگاه', icon: 'gear', perm: 'content', group: 'system' },
]
const GROUPS = { sales: 'فروش', catalog: 'کاتالوگ', content: 'محتوا و اطلاع‌رسانی', system: 'سیستم' }

const allowed = (role, perm) => !perm || [].concat(perm).some((p) => can(role, p))

/** فهرست گروه‌بندی‌شدهٔ بخش‌ها — سایدبار دسکتاپ و منوی موبایل */
function SectionList({ sections, active, onPick, tiles }) {
  return Object.entries(GROUPS).map(([g, label]) => {
    const items = sections.filter((s) => s.group === g)
    if (!items.length) return null
    return (
      <div key={g} className="navgroup">
        <small>{label}</small>
        <div className={tiles ? 'navtiles' : 'navlist'}>
          {items.map((s) => (
            <button key={s.id} className={s.id === active.id ? 'on' : ''} onClick={() => onPick(s.id)} aria-current={s.id === active.id ? 'page' : undefined}>
              <Icon name={s.icon} size={tiles ? 20 : 17} />
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </div>
    )
  })
}

/* --------------------------------------------------------- ورود / راه‌اندازی */
function Gate({ toast, storeName }) {
  const { data: status, error } = useApi('auth/admin/status')
  const [f, setF] = useState({ username: '', password: '', again: '', name: '', setupKey: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const setup = status?.needsSetup
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value })
    setErr('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (setup && f.password !== f.again) return setErr('تکرار رمز یکسان نیست')
    setBusy(true)
    try {
      if (setup) await auth.adminSetup(f)
      else await auth.adminLogin(f.username, f.password)
      toast('خوش آمدید')
    } catch (ex) {
      setErr(ex.message)
      setF((x) => ({ ...x, password: '', again: '' }))
    }
    setBusy(false)
  }

  return (
    <div className="gate">
      <form onSubmit={submit} className="gate__box">
        <div className="gate__brand">
          <div className="avatar">
            <Icon name={setup ? 'shield' : 'lock'} size={22} />
          </div>
          <h1 className="display">{setup ? 'راه‌اندازی پنل مدیریت' : 'ورود مدیران'}</h1>
          <p>{setup ? 'حساب «مالک سایت» را بسازید. مالک می‌تواند مدیران دیگر را اضافه کند.' : storeName}</p>
        </div>

        {error && <p className="field__err">سرور در دسترس نیست: {error.message}</p>}

        {setup && (
          <>
            {status.keyRequired && (
              <label className="field">
                <span>کلید راه‌اندازی (مقدار ADMIN_KEY در ورسل)</span>
                <input type="password" value={f.setupKey} onChange={set('setupKey')} autoComplete="off" required />
              </label>
            )}
            <label className="field">
              <span>نام نمایشی</span>
              <input value={f.name} onChange={set('name')} placeholder="مثلاً مدیر فروشگاه" />
            </label>
            <label className="field">
              <span>شمارهٔ موبایل (اختیاری — برای ورود از فرم اپ)</span>
              <input value={f.phone || ''} onChange={set('phone')} inputMode="tel" placeholder="۰۹۱۲۱۲۳۴۵۶۷" style={{ direction: 'ltr', textAlign: 'right' }} />
            </label>
          </>
        )}

        <label className="field">
          <span>{setup ? 'نام کاربری' : 'نام کاربری یا شمارهٔ موبایل'}</span>
          <input
            value={f.username}
            onChange={set('username')}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            style={{ direction: 'ltr', textAlign: 'right' }}
            required
            autoFocus
          />
        </label>
        <label className={`field ${err && !setup ? 'field--err' : ''}`}>
          <span>رمز عبور</span>
          <input
            type="password"
            value={f.password}
            onChange={set('password')}
            autoComplete={setup ? 'new-password' : 'current-password'}
            placeholder={setup ? 'حداقل ۸ نویسه، حرف انگلیسی و عدد' : '••••••••'}
            required
          />
        </label>
        {setup && (
          <label className="field">
            <span>تکرار رمز عبور</span>
            <input type="password" value={f.again} onChange={set('again')} autoComplete="new-password" required />
          </label>
        )}
        {err && <p className="field__err" style={{ marginTop: -4 }}>{err}</p>}

        <button className="btn btn--dark btn--block" type="submit" disabled={busy || !status}>
          {busy ? 'لطفاً صبر کنید…' : setup ? 'ساخت حساب مالک' : 'ورود به پنل'}
        </button>
        <p className="note" style={{ margin: '14px 0 0' }}>
          پس از ۵ تلاش ناموفق، حساب ۱۵ دقیقه قفل می‌شود.
        </p>
        <a
          className="link-btn"
          href="/"
          onClick={(e) => (e.preventDefault(), navTo('/'))}
          style={{ display: 'block', textAlign: 'center', marginTop: 8 }}
        >
          بازگشت به فروشگاه
        </a>
      </form>
    </div>
  )
}

/* --------------------------------------------------------- داشبورد */
function Bars({ data, currency }) {
  const max = Math.max(1, ...data.map((d) => d.v))
  return (
    <div className="bars" role="img" aria-label="فروش ۱۴ روز اخیر">
      {data.map((d) => (
        <div key={d.k} className="bars__col" title={`${d.label}: ${price(d.v)} ${currency}`}>
          <span style={{ height: `${Math.max(2, (d.v / max) * 100)}%` }} />
          <small>{d.short}</small>
        </div>
      ))}
    </div>
  )
}

function Dashboard({ catalog, admin, go }) {
  const { products, settings } = catalog
  const role = admin.role
  const orders = useApi('orders', 'admin', { enabled: can(role, 'orders') })
  const users = useApi('users', 'admin', { enabled: can(role, 'users') })
  const list = orders.data?.items || []

  const stats = useMemo(() => {
    const live = list.filter((o) => o.status !== 'canceled')
    const dayStart = new Date().setHours(0, 0, 0, 0)
    const days = Array.from({ length: 14 }, (_, i) => {
      const start = dayStart - (13 - i) * 86400000
      const d = new Date(start)
      return {
        k: start,
        v: live.filter((o) => o.createdAt >= start && o.createdAt < start + 86400000).reduce((s, o) => s + o.total, 0),
        label: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(d),
        short: new Intl.DateTimeFormat('fa-IR', { day: 'numeric' }).format(d),
      }
    })
    const top = {}
    live.forEach((o) => o.items.forEach((i) => (top[i.name] = (top[i.name] || 0) + i.qty)))
    return {
      today: live.filter((o) => o.createdAt >= dayStart),
      revenue: live.reduce((s, o) => s + o.total, 0),
      pending: list.filter((o) => o.status === 'new').length,
      days,
      top: Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5),
    }
  }, [list])

  const out = products.filter((p) => !isAvailable(p))
  const low = products.filter((p) => isAvailable(p) && stockOf(p) !== null && stockOf(p) <= (Number(settings.lowStock) || 0))

  return (
    <>
      <div className="kpis">
        {can(role, 'orders') && (
          <>
            <button className="kpi kpi--dark" onClick={() => go('orders')}>
              <small>سفارش‌های در انتظار</small>
              <b className="num">{toFa(stats.pending)}</b>
              <span>نیاز به بررسی</span>
            </button>
            <div className="kpi">
              <small>فروش امروز</small>
              <b className="num">{price(stats.today.reduce((s, o) => s + o.total, 0))}</b>
              <span className="num">{toFa(stats.today.length)} سفارش</span>
            </div>
            <div className="kpi">
              <small>کل فروش</small>
              <b className="num">{price(stats.revenue)}</b>
              <span>{settings.currency}</span>
            </div>
          </>
        )}
        {can(role, 'users') && (
          <button className="kpi" onClick={() => go('users')}>
            <small>مشتریان عضو</small>
            <b className="num">{toFa(users.data?.items.length ?? '…')}</b>
            <span>حساب فعال</span>
          </button>
        )}
        <button className="kpi" onClick={() => can(role, 'catalog') && go('products')}>
          <small>محصولات</small>
          <b className="num">{toFa(products.length)}</b>
          <span className="num">{toFa(out.length)} ناموجود</span>
        </button>
      </div>

      {can(role, 'orders') && (
        <div className="panel">
          <div className="panel__head">
            <h3 className="display">فروش ۱۴ روز اخیر</h3>
            <span>{settings.currency}</span>
          </div>
          <Bars data={stats.days} currency={settings.currency} />
        </div>
      )}

      <div className="panel-grid">
        {can(role, 'orders') && (
          <div className="panel">
            <div className="panel__head">
              <h3 className="display">آخرین سفارش‌ها</h3>
              <button className="link-btn" onClick={() => go('orders')}>
                همه
              </button>
            </div>
            {list.length === 0 ? (
              <p className="muted">هنوز سفارشی نیست.</p>
            ) : (
              list.slice(0, 5).map((o) => {
                const st = ORDER_STATUS.find((s) => s.id === o.status)
                return (
                  <div className="mini-row" key={o.id}>
                    <span className={`pill pill--${st?.tone}`}>{st?.label}</span>
                    <b>
                      {o.customer.firstName} {o.customer.lastName}
                    </b>
                    <span className="num">{price(o.total)}</span>
                  </div>
                )
              })
            )}
          </div>
        )}

        {can(role, 'orders') && stats.top.length > 0 && (
          <div className="panel">
            <div className="panel__head">
              <h3 className="display">پرفروش‌ترین‌ها</h3>
              <span>بسته</span>
            </div>
            {stats.top.map(([name, n]) => (
              <div className="mini-row" key={name}>
                <b>{name}</b>
                <span className="num">{toFa(n)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="panel">
          <div className="panel__head">
            <h3 className="display">هشدار موجودی</h3>
            <span className="num">{toFa(low.length + out.length)}</span>
          </div>
          {low.length + out.length === 0 ? (
            <p className="muted">همهٔ کالاها موجودی کافی دارند.</p>
          ) : (
            [...out, ...low].slice(0, 8).map((p) => (
              <div className="mini-row" key={p.id}>
                <b>{p.name}</b>
                <span className={`pill ${isAvailable(p) ? 'pill--new' : 'pill--bad'}`}>
                  {isAvailable(p) ? `${toFa(stockOf(p))} بسته` : 'ناموجود'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* مالک: کارهای اخیر همهٔ مدیران در یک نگاه */}
      {can(role, 'admins') && <RecentActivity go={go} />}
    </>
  )
}

/* --------------------------------------------------------- وضعیت ذخیره */
const SYNC_LABEL = {
  pending: ['در انتظار ذخیره…', 'new'],
  saving: ['در حال ذخیره…', 'new'],
  saved: ['ذخیره شد', 'ok'],
  offline: ['آفلاین — دوباره تلاش می‌شود', 'bad'],
  error: ['ذخیره نشد', 'bad'],
}

function SyncBadge() {
  const s = useSyncStatus()
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    if (s.state !== 'saved') return
    setFresh(true)
    const t = setTimeout(() => setFresh(false), 2500)
    return () => clearTimeout(t)
  }, [s.state, s.at])
  if (s.state === 'idle' || (s.state === 'saved' && !fresh)) return null
  const [label, tone] = SYNC_LABEL[s.state]
  const bad = s.state === 'error' || s.state === 'offline'
  return (
    <button
      className={`pill pill--${tone} syncbadge`}
      onClick={bad ? retrySync : undefined}
      title={s.message || label}
      aria-live="polite"
      style={{ cursor: bad ? 'pointer' : 'default' }}
    >
      {label}
      {bad && ' · تلاش دوباره'}
    </button>
  )
}

/* --------------------------------------------------------- پوسته */
export default function Admin({ catalog, toast }) {
  const session = useSession('admin')
  const admin = session?.admin
  const [section, setSection] = useState(() => localStorage.getItem('petnode.adminSection') || 'dashboard')
  // ?order=… از کلیک روی اعلان Push سفارش تازه
  const [focusOrder, setFocusOrder] = useState(() => new URLSearchParams(location.search).get('order'))
  const [sheet, setSheet] = useState(null) // 'notifs' | 'me' | 'perms' | 'menu'
  const [auditFor, setAuditFor] = useState('')
  const notifs = useNotifications(admin ? 'admin' : null)
  const [needPerms, snoozePerms] = usePermissionPrompt({ enabled: Boolean(admin), withLocation: false })

  // نقش ممکن است توسط مالک عوض شده باشد؛ با هر بار باز شدن پنل تازه می‌شود
  useEffect(() => {
    if (!session) return
    auth.refreshAdmin().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token])

  useEffect(() => {
    if (needPerms) setSheet((s) => s || 'perms')
  }, [needPerms])

  // کلیک روی اعلان وقتی پنل باز است (بدون بارگذاری دوباره)
  useEffect(() => {
    const onNav = () => {
      const o = new URLSearchParams(location.search).get('order')
      if (o) setFocusOrder(o)
    }
    window.addEventListener('popstate', onNav)
    return () => window.removeEventListener('popstate', onNav)
  }, [])

  useEffect(() => {
    if (!focusOrder || !admin) return
    history.replaceState(history.state, '', location.pathname)
    if (can(admin.role, 'orders')) setSection('orders')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusOrder, admin?.id])

  if (!admin) return <Gate toast={toast} storeName={catalog.settings.storeName} />

  const sections = SECTIONS.filter((s) => allowed(admin.role, s.perm))
  const active = sections.find((s) => s.id === section) || sections[0]
  const go = (id) => {
    setSection(id)
    try {
      localStorage.setItem('petnode.adminSection', id)
    } catch {}
    window.scrollTo({ top: 0 })
  }

  const openLink = (l) => {
    setSheet(null)
    if (l.startsWith('order:') && can(admin.role, 'orders')) {
      setFocusOrder(l.slice(6))
      go('orders')
    } else if (!l.startsWith('order:')) openNotifLink(l)
  }

  const props = { catalog, toast, admin }
  const initial = (admin.name || admin.username || 'م')[0]
  // «گزارش این مدیر» از بخش مدیران → گزارش فعالیت با همان فیلتر
  const openAudit = (adminId) => {
    setAuditFor(adminId || '')
    go('audit')
  }
  const pick = (id) => {
    setSheet(null)
    go(id)
  }
  const logout = () => {
    setSheet(null)
    auth.adminLogout()
    toast('از پنل مدیریت خارج شدید')
  }

  return (
    <div className="admin">
      {/* دسکتاپ: سایدبار ثابت با گروه‌ها، پروفایل و خروج */}
      <aside className="admin__nav">
        <div className="admin__brand">
          {catalog.settings.logo ? <img src={catalog.settings.logo} alt="" className="admin__logo" /> : <div className="avatar">{(catalog.settings.storeName || 'P')[0]}</div>}
          <div>
            <b>{catalog.settings.storeName}</b>
            <small>پنل مدیریت</small>
          </div>
        </div>
        <nav aria-label="بخش‌های پنل">
          <SectionList sections={sections} active={active} onPick={go} />
        </nav>
        <div className="admin__foot">
          <a className="admin__shop" href="/" onClick={(e) => (e.preventDefault(), navTo('/'))}>
            <Icon name="house" size={16} />
            مشاهدهٔ فروشگاه
          </a>
          <button className="admin__meline" onClick={() => setSheet('me')}>
            <span className="avatar avatar--sm">{initial}</span>
            <span>
              <b>{admin.name}</b>
              <small>{ROLES[admin.role]?.label}</small>
            </span>
          </button>
          <button className="btn btn--danger btn--sm btn--block" onClick={logout}>
            <Icon name="logout" size={15} />
            خروج از حساب
          </button>
        </div>
      </aside>

      {/* موبایل: نوار بالا با عنوان بخش */}
      <header className="admin__bar">
        <button className="iconbtn" onClick={() => setSheet('menu')} aria-label="منوی پنل" aria-expanded={sheet === 'menu'}>
          <Icon name="menu" size={20} />
        </button>
        <button className="admin__bartitle" onClick={() => setSheet('menu')} aria-label={`${active.label} — باز کردن منو`}>
          <b>
            {active.label}
            <Icon name="down" size={14} />
          </b>
          <small>{catalog.settings.storeName} · پنل مدیریت</small>
        </button>
        <button className="iconbtn" onClick={() => setSheet('notifs')} aria-label="اعلان‌ها">
          <Icon name="bell" size={19} />
          {notifs.unread > 0 && <span className="dot-badge num">{toFa(notifs.unread)}</span>}
        </button>
        <button className="admin__avatar" onClick={() => setSheet('me')} aria-label={`حساب من: ${admin.name}`}>
          <span className="avatar avatar--sm">{initial}</span>
        </button>
      </header>

      <div className="admin__main">
        <header className="admin__top">
          <h1 className="display">{active.label}</h1>
          <div className="admin__tools">
            <SyncBadge />
            <button className="iconbtn admin__deskonly" onClick={() => setSheet('notifs')} aria-label="اعلان‌ها">
              <Icon name="bell" size={19} />
              {notifs.unread > 0 && <span className="dot-badge num">{toFa(notifs.unread)}</span>}
            </button>
          </div>
        </header>

        <div className="admin__body" key={active.id}>
          {active.id === 'dashboard' && <Dashboard {...props} go={go} />}
          {active.id === 'orders' && <AdminOrders {...props} focus={focusOrder} onFocused={() => setFocusOrder(null)} />}
          {active.id === 'products' && <AdminProducts {...props} />}
          {active.id === 'categories' && <AdminCategories {...props} />}
          {active.id === 'discounts' && <AdminDiscounts {...props} />}
          {active.id === 'banners' && <AdminBanners {...props} />}
          {active.id === 'popups' && <AdminPopups {...props} />}
          {active.id === 'notify' && <AdminNotify {...props} />}
          {active.id === 'users' && <AdminUsers {...props} />}
          {active.id === 'admins' && <AdminAdmins {...props} onAudit={openAudit} />}
          {active.id === 'devices' && <AdminDevices {...props} />}
          {active.id === 'audit' && <AdminAudit {...props} key={auditFor} preset={{ admin: auditFor }} />}
          {active.id === 'pages' && <AdminPages {...props} />}
          {active.id === 'settings' && <AdminSettings {...props} />}
        </div>
      </div>


      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title="منوی پنل">
        <div className="sheet__scroll">
          <button className="admin__profile" data-stagger onClick={() => setSheet('me')}>
            <span className="avatar">{initial}</span>
            <span>
              <b>{admin.name}</b>
              <small>
                {ROLES[admin.role]?.label} · <span dir="ltr">@{admin.username}</span>
              </small>
            </span>
            <Icon name="chevron" size={14} style={{ transform: 'scaleX(-1)', opacity: 0.5 }} />
          </button>
          <div data-stagger>
            <SectionList sections={sections} active={active} onPick={pick} tiles />
          </div>
          <div className="admin__menufoot" data-stagger>
            <button className="btn btn--light btn--block" onClick={() => (setSheet(null), navTo('/'))}>
              <Icon name="house" size={16} />
              مشاهدهٔ فروشگاه
            </button>
            <button className="btn btn--danger btn--block" onClick={logout}>
              <Icon name="logout" size={16} />
              خروج از حساب مدیریت
            </button>
          </div>
        </div>
      </Sheet>

      <Sheet open={sheet === 'notifs'} onClose={() => setSheet(null)} title="اعلان‌های مدیریت">
        <AdminNotifSheet notifs={notifs} onLink={openLink} />
      </Sheet>

      <Sheet
        open={sheet === 'perms'}
        onClose={() => {
          snoozePerms()
          setSheet(null)
        }}
        title="اعلان‌های مدیریت"
      >
        <PermissionsSheet
          admin
          toast={toast}
          onDone={() => {
            snoozePerms()
            setSheet(null)
          }}
        />
      </Sheet>

      <Sheet open={sheet === 'me'} onClose={() => setSheet(null)} title="حساب من">
        <div className="sheet__scroll">
          <div className="admin__profile admin__profile--static" data-stagger>
            <span className="avatar">{initial}</span>
            <span>
              <b>{admin.name}</b>
              <small>
                {ROLES[admin.role]?.label} · <span dir="ltr">@{admin.username}</span>
                {admin.phone ? <span className="num"> · {toFa(admin.phone)}</span> : null}
              </small>
            </span>
          </div>
          <button className="btn btn--danger btn--block" style={{ marginTop: 12 }} data-stagger onClick={logout}>
            <Icon name="logout" size={17} />
            خروج از حساب مدیریت
          </button>
          <div className="steplabel" data-stagger>
            <span>
              <Icon name="lock" size={12} />
            </span>
            تغییر رمز عبور
          </div>
          <div data-stagger>
            <PasswordForm onSubmit={auth.adminPassword} toast={toast} hint="۸ نویسه، حرف و عدد" />
          </div>
        </div>
      </Sheet>
    </div>
  )
}

function AdminNotifSheet({ notifs, onLink }) {
  const [seen] = useState(notifs.seen)
  useEffect(() => {
    const t = setTimeout(notifs.markSeen, 800)
    return () => clearTimeout(t)
  }, [notifs.markSeen])
  return (
    <div className="sheet__scroll">
      <PushToggle />
      <NotifList items={notifs.items} seen={seen} onLink={onLink} onDismiss={notifs.dismiss} onRestore={notifs.restore} />
    </div>
  )
}
