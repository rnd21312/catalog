import { useEffect, useState } from 'react'
import {
  askLocation,
  enablePush,
  locationPermission,
  needsInstallForPush,
  notifPermission,
  pushActive,
  pushSupported,
  syncPushIdentity,
} from '../lib/pwa.js'
import { Icon } from './ui.jsx'

/* دسترسی‌ها در همان شروع — وب و اپ نصب‌شده.
   مرورگرها اجازهٔ اعلان را فقط با لمس کاربر می‌دهند (سافاری بدون لمس اصلاً نمی‌پرسد)،
   پس اپ در اولین باز شدن این شیت را نشان می‌دهد و یک دکمه همهٔ اجازه‌ها را پشت‌سرهم
   می‌گیرد. اگر کاربر «بعداً» بزند، تا ۳ روز دوباره مزاحم نمی‌شود. اجازه‌ای که قبلاً داده
   شده باشد بی‌صدا تمدید می‌شود (اشتراک Push دوباره به حساب وصل می‌شود). */

const ASKED = 'petnode.permAsked'
const AGAIN_MS = 3 * 24 * 3600 * 1000

const snoozed = () => {
  try {
    return Date.now() - (Number(localStorage.getItem(ASKED)) || 0) < AGAIN_MS
  } catch {
    return false
  }
}
const snooze = () => {
  try {
    localStorage.setItem(ASKED, String(Date.now()))
  } catch {}
}

/**
 * آیا شیت دسترسی‌ها باید باز شود؟
 * withLocation: فروشگاه (نقشهٔ تحویل) — پنل مدیر لازمش ندارد
 */
export function usePermissionPrompt({ enabled, withLocation = true }) {
  const [need, setNeed] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let dead = false
    ;(async () => {
      // اجازهٔ قبلی: اشتراک را بی‌صدا به‌روز نگه می‌داریم
      if (notifPermission() === 'granted') syncPushIdentity()
      if (snoozed()) return
      const notif = pushSupported() && notifPermission() === 'default'
      const ios = needsInstallForPush()
      const loc = withLocation && (await locationPermission()) === 'prompt'
      if (!dead && (notif || ios || loc)) setNeed(true)
    })()
    return () => {
      dead = true
    }
  }, [enabled, withLocation])

  return [need, () => (snooze(), setNeed(false))]
}

function Row({ icon, title, text, state, onAsk, busy }) {
  const label = { granted: 'فعال', denied: 'مسدود', unsupported: 'پشتیبانی نمی‌شود', install: 'نیاز به نصب' }[state]
  return (
    <div className="perm">
      <span className="perm__ic">
        <Icon name={icon} size={19} />
      </span>
      <div className="perm__txt">
        <b>{title}</b>
        <small>{text}</small>
      </div>
      {label ? (
        <span className={`pill ${state === 'granted' ? 'pill--ok' : state === 'denied' ? 'pill--bad' : 'pill--new'}`}>{label}</span>
      ) : (
        <button type="button" className="btn btn--light btn--sm" onClick={onAsk} disabled={busy}>
          اجازه
        </button>
      )}
    </div>
  )
}

/** محتوای شیت — onDone پس از «بعداً» یا گرفتن همهٔ اجازه‌ها */
export function PermissionsSheet({ admin = false, withLocation = !admin, canInstall, onInstall, onDone, toast }) {
  const ios = needsInstallForPush()
  const [notif, setNotif] = useState(() => (ios ? 'install' : !pushSupported() ? 'unsupported' : pushActive() ? 'granted' : notifPermission()))
  const [loc, setLoc] = useState('prompt')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (withLocation) locationPermission().then(setLoc)
  }, [withLocation])

  const askNotif = async () => {
    const r = await enablePush()
    const st = r.ok ? 'granted' : r.reason === 'ios-install' ? 'install' : r.reason === 'denied' ? 'denied' : r.reason === 'unsupported' ? 'unsupported' : notifPermission()
    setNotif(st)
    return r.ok
  }
  const askLoc = async () => {
    const r = await askLocation()
    setLoc(r.ok ? 'granted' : r.reason === 'denied' ? 'denied' : 'prompt')
    return r.ok
  }

  const all = async () => {
    setBusy(true)
    const results = []
    // ترتیب مهم است: درخواست اعلان باید مستقیم پشت لمس کاربر باشد
    if (notif === 'default') results.push(await askNotif())
    if (withLocation && loc === 'prompt') results.push(await askLoc())
    setBusy(false)
    if (results.length && results.every(Boolean)) toast?.('دسترسی‌ها فعال شد')
    onDone()
  }

  const pending = notif === 'default' || (withLocation && loc === 'prompt')

  return (
    <>
      <div className="sheet__scroll">
        <div className="empty perm__hero" data-stagger>
          <div className="empty__ic">
            <Icon name="shield" size={24} />
          </div>
          <h3 className="display">{admin ? 'سفارش تازه را همان لحظه ببینید' : 'چند اجازهٔ کوچک برای تجربهٔ بهتر'}</h3>
          <p>
            {admin
              ? 'با روشن کردن اعلان، سفارش‌ها و هشدارهای موجودی روی گوشی، تبلت و کامپیوترتان می‌رسد — حتی وقتی پنل بسته است.'
              : 'این دسترسی‌ها فقط برای همین کاتالوگ است و هر وقت بخواهید از تنظیمات مرورگر قابل تغییر است.'}
          </p>
        </div>

        <div data-stagger>
          <Row
            icon="bell"
            title="اعلان‌ها"
            text={admin ? 'سفارش جدید، لغو سفارش، موجودی رو به اتمام' : 'وضعیت سفارش، تخفیف‌ها و خبرها — حتی وقتی اپ بسته است'}
            state={notif === 'default' ? null : notif}
            onAsk={askNotif}
            busy={busy}
          />
          {withLocation && (
            <Row
              icon="pin"
              title="موقعیت مکانی"
              text="برای پیدا کردن سریع نشانی تحویل روی نقشه"
              state={loc === 'prompt' ? null : loc}
              onAsk={askLoc}
              busy={busy}
            />
          )}
          {(ios || canInstall) && (
            <Row
              icon="save"
              title="نصب اپ روی صفحهٔ اصلی"
              text={ios ? 'روی آیفون و آیپد برای دریافت اعلان لازم است' : 'باز شدن سریع، تمام‌صفحه و بدون نوار آدرس'}
              state={null}
              onAsk={onInstall}
            />
          )}
        </div>
      </div>
      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onDone}>
          بعداً
        </button>
        <button className="btn btn--dark" onClick={pending ? all : onDone} disabled={busy}>
          <Icon name="check" size={17} />
          {busy ? 'لطفاً صبر کنید…' : pending ? 'اجازه به همه' : 'تمام'}
        </button>
      </div>
    </>
  )
}
