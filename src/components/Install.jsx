import { useCallback, useEffect, useState } from 'react'
import { isIOS, isStandalone } from '../lib/pwa.js'
import { Icon } from './ui.jsx'

/* نصب اپ.
   اندروید/کروم: رویداد beforeinstallprompt را نگه می‌داریم و با کلیک کاربر
   prompt() می‌زنیم — مرورگر فقط با ژست کاربر اجازه می‌دهد.
   iOS: چنین رویدادی ندارد، پس فقط راهنمای «افزودن به صفحهٔ اصلی» را نشان می‌دهیم. */

// رویداد ممکن است پیش از mount شدن React برسد؛ در سطح ماژول نگه داشته می‌شود
let early = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  early = e
})

export function useInstall() {
  const [deferred, setDeferred] = useState(early)
  const [installed, setInstalled] = useState(isStandalone)

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault()
      setDeferred(e)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = useCallback(async () => {
    if (!deferred) return false
    deferred.prompt()
    const { outcome } = await deferred.userChoice
    // رویداد یک‌بارمصرف است؛ اگر رد شد مرورگر بعداً دوباره می‌فرستد
    early = null
    setDeferred(null)
    return outcome === 'accepted'
  }, [deferred])

  const ios = isIOS() && !installed
  return { canInstall: !installed && (Boolean(deferred) || ios), needsManual: ios && !deferred, install, installed }
}

/** راهنمای دستی — وقتی مرورگر prompt ندارد (سافاری iOS) */
export function InstallGuide({ storeName }) {
  return (
    <div className="sheet__scroll">
      <div className="empty" data-stagger style={{ paddingBottom: 6 }}>
        <div className="empty__ic">
          <Icon name="save" size={24} />
        </div>
        <h3 className="display">{storeName} را روی گوشی نصب کنید</h3>
        <p>بعد از نصب، مثل یک اپ باز می‌شود — بدون نوار آدرس و با کارکرد آفلاین.</p>
      </div>

      <div className="acc" data-stagger>
        <div className="steplabel">
          <span>۱</span> در سافاری، دکمهٔ «هم‌رسانی» پایین صفحه را بزنید
        </div>
        <div className="steplabel">
          <span>۲</span> گزینهٔ «Add to Home Screen / افزودن به صفحهٔ اصلی» را انتخاب کنید
        </div>
        <div className="steplabel">
          <span>۳</span> «Add» را بزنید — آیکون روی صفحهٔ اصلی می‌نشیند
        </div>
      </div>

      <p className="note" data-stagger>
        روی اندروید همین کار از منوی سه‌نقطهٔ مرورگر با «Install app» انجام می‌شود.
      </p>
    </div>
  )
}
