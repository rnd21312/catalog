import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { setSyncErrorHandler, useCatalog } from './lib/store.js'
import { auth, useSession } from './lib/api.js'
import { go } from './lib/nav.js'
import { syncPushIdentity } from './lib/pwa.js'
import { useTheme } from './lib/theme.js'
import { ALL_CATEGORY } from './data/seed.js'
import { toFa } from './lib/format.js'
import { isAvailable, stockOf } from './lib/shared.js'
import Catalog from './components/Catalog.jsx'
import ProductSheet from './components/ProductSheet.jsx'
import Order from './components/Order.jsx'
import Checkout from './components/Checkout.jsx'
// پنل مدیریت جدا بارگذاری می‌شود تا باندل فروشگاه سبک بماند
const Admin = lazy(() => import('./components/Admin.jsx'))
import Account from './components/Account.jsx'
import Terms from './components/Terms.jsx'
import Dock from './components/Dock.jsx'
import Stickers from './components/Stickers.jsx'
import Popup from './components/Popup.jsx'
import { NotifSheet, useNotifications } from './components/Notifications.jsx'
import { followLink } from './components/Showcase.jsx'
import { InstallGuide, useInstall } from './components/Install.jsx'
import Contact from './components/Contact.jsx'
import PrintSheet from './components/PrintSheet.jsx'
import ExportSheet from './components/ExportSheet.jsx'
import { FloatingBanner } from './components/Banners.jsx'
import { PermissionsSheet, usePermissionPrompt } from './components/Permissions.jsx'
import { Icon, Sheet, Toast } from './components/ui.jsx'

const CART_KEY = 'petnode.cart'
const SPLASH_KEY = 'petnode.splashed'

const loadCart = () => {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || {}
  } catch {
    return {}
  }
}

/* مسیرها: / فروشگاه، /account پنل مشتری، /terms شرایط، /admin پنل مدیریت
   (پنل مدیریت هیچ لینکی در UI مشتری ندارد). #admin هم پذیرفته می‌شود
   تا روی هاست استاتیکِ بدون rewrite هم کار کند. */
const routeOf = () => {
  if (location.hash === '#admin') return 'admin'
  const p = location.pathname.replace(/\/+$/, '')
  return { '/admin': 'admin', '/account': 'account', '/terms': 'terms' }[p] || 'shop'
}

function Splash({ onDone, settings }) {
  const root = useRef(null)
  useLayoutEffect(() => {
    const tl = gsap.timeline({ onComplete: onDone })
    tl.from('.splash__word', { y: 14, opacity: 0, duration: 0.6, ease: 'power3.out' })
      .from('.splash__sub', { opacity: 0, duration: 0.4 }, '-=0.3')
      .to(root.current, { opacity: 0, duration: 0.35, ease: 'power2.in' }, '+=0.25')
    // اگر تب پنهان شود rAF می‌ایستد و اسپلش گیر می‌کند
    const bail = setTimeout(onDone, 2400)
    return () => {
      tl.kill()
      clearTimeout(bail)
    }
  }, [onDone])

  return (
    <div className="splash" ref={root}>
      <div>
        {settings.logo ? (
          <img className="splash__logo" src={settings.logo} alt={settings.storeName} />
        ) : (
          <div className="splash__word">{settings.storeName}</div>
        )}
        <div className="splash__sub">{settings.tagline}</div>
      </div>
    </div>
  )
}

/** نوار بالای صفحه‌های فرعی (حساب کاربری، شرایط) */
function SubBar({ title }) {
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <button className="iconbtn" onClick={() => go('/')} aria-label="بازگشت به فروشگاه">
          <Icon name="back" size={20} style={{ transform: 'scaleX(-1)' }} />
        </button>
        <div className="topbar__title display">{title}</div>
        <span style={{ width: 40 }} />
      </div>
    </header>
  )
}

export default function App() {
  const catalog = useCatalog()
  const { products, settings, categories } = catalog
  useTheme(settings)
  const userSession = useSession('user')
  const adminSession = useSession('admin')
  const { canInstall, needsManual, install } = useInstall()
  const [route, setRoute] = useState(routeOf)
  const [loading, setLoading] = useState(true)
  const [splash, setSplash] = useState(() => routeOf() === 'shop' && !sessionStorage.getItem(SPLASH_KEY))
  const [cart, setCart] = useState(loadCart)
  const [toastMsg, setToastMsg] = useState('')
  const toastTimer = useRef(null)
  const main = useRef(null)

  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [searchOpen, setSearchOpen] = useState(false)
  const [printing, setPrinting] = useState(false)
  const deferredQ = useDeferredValue(q)

  const [openId, setOpenId] = useState(null)
  const [sheet, setSheet] = useState(null) // 'cart' | 'checkout' | 'contact' | 'install' | 'notifs' | 'perms' | 'export'

  const notifs = useNotifications(route === 'admin' ? null : userSession ? 'user' : 'guest')

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 380)
    return () => clearTimeout(t)
  }, [])

  /* نشست‌ها: بازسازی از کوکی اگر حافظهٔ محلی پاک شده + توکن تازه (کاربر بیرون نمی‌افتد) */
  useEffect(() => {
    auth.restore()
  }, [])

  // اشتراک اعلان این دستگاه همیشه به حساب‌های واردشدهٔ فعلی وصل باشد
  const identity = `${userSession?.user?.id || ''}|${adminSession?.admin?.id || ''}`
  useEffect(() => {
    syncPushIdentity()
  }, [identity])

  /* دسترسی‌ها (اعلان، موقعیت) در همان شروع — بعد از اسپلش */
  const [needPerms, snoozePerms] = usePermissionPrompt({ enabled: route === 'shop' && !splash })
  useEffect(() => {
    if (needPerms && !sheet && !openId) {
      setSheet('perms')
      history.pushState({ sheet: true }, '')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needPerms])

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart))
    } catch {
      /* حافظه پر است — سبد در همین نشست می‌ماند */
    }
  }, [cart])

  const toast = useCallback((msg) => {
    setToastMsg(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMsg(''), 2600)
  }, [])

  useEffect(() => () => clearTimeout(toastTimer.current), [])
  // بدنهٔ آکولاددار: setSyncErrorHandler خودِ تابع را برمی‌گرداند و React آن را cleanup می‌پنداشت
  // (توست «ذخیره ناموفق: undefined» در هر بار mount)
  useEffect(() => {
    setSyncErrorHandler((m) => toast(`ذخیره روی سرور ناموفق بود: ${m}`))
  }, [toast])

  /* لینک مستقیم: ?p=محصول (PDF، اشتراک، اعلان) و ?cat=دسته (بنر، اعلان).
     ?order= را صفحه‌های حساب و پنل خودشان می‌خوانند. */
  const productsRef = useRef(products)
  productsRef.current = products
  const deepLink = useCallback(() => {
    const qs = new URLSearchParams(location.search)
    const id = qs.get('p')
    const c = qs.get('cat')
    if (!id && !c) return
    history.replaceState({}, '', location.pathname)
    if (c) setCat(c)
    if (id && productsRef.current.some((p) => p.id === id)) {
      setOpenId(id)
      history.pushState({ sheet: true }, '')
    }
  }, [])

  /* ---- مسیر و دکمه بازگشت ---- */
  useEffect(() => {
    const onPop = () => {
      setRoute(routeOf())
      // بازگشت، هر شیت بازی را می‌بندد
      setOpenId(null)
      setSheet(null)
      deepLink()
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('hashchange', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('hashchange', onPop)
    }
  }, [deepLink])

  useEffect(() => {
    if (routeOf() === 'shop') deepLink()
  }, [deepLink])

  const pushSheet = useCallback(() => history.pushState({ sheet: true }, ''), [])
  const closeSheet = useCallback(() => {
    if (history.state?.sheet) history.back()
    else {
      setOpenId(null)
      setSheet(null)
    }
  }, [])

  const openSheet = useCallback(
    (name) => {
      setSheet(name)
      pushSheet()
    },
    [pushSheet],
  )

  const openProduct = useCallback(
    (p) => {
      setOpenId(p.id)
      pushSheet()
    },
    [pushSheet],
  )

  const setQty = useCallback(
    (id, q2) => {
      const p = products.find((x) => x.id === id)
      const max = stockOf(p)
      if (max !== null && q2 > max) {
        toast(`از این کالا فقط ${toFa(max)} بسته موجود است`)
        return
      }
      setCart((c) => {
        const next = { ...c }
        if (q2 <= 0) delete next[id]
        else next[id] = q2
        return next
      })
      if (q2 === 1) toast('به سبد سفارش اضافه شد')
    },
    [products, toast],
  )

  const quickAdd = useCallback(
    (p) => {
      const cur = cart[p.id] || 0
      setQty(p.id, cur ? 0 : 1)
      if (cur) toast('از سبد حذف شد')
    },
    [cart, setQty, toast],
  )

  /** سفارش مجدد از پنل مشتری — اقلام موجود به سبد اضافه می‌شوند */
  const reorder = useCallback(
    (items) => {
      const ok = items.filter((i) => {
        const p = products.find((x) => x.id === i.id)
        return p && isAvailable(p)
      })
      setCart((c) => {
        const next = { ...c }
        ok.forEach((i) => {
          const max = stockOf(products.find((x) => x.id === i.id))
          next[i.id] = Math.min((next[i.id] || 0) + i.qty, max ?? Infinity)
        })
        return next
      })
      go('/')
      setTimeout(() => {
        toast(ok.length ? 'اقلام به سبد اضافه شدند' : 'هیچ‌کدام از اقلام فعلاً موجود نیست')
        if (ok.length) openSheet('cart')
      }, 60)
    },
    [products, toast, openSheet],
  )

  /* ---- فهرست فیلترشده ---- */
  const list = useMemo(() => {
    const term = deferredQ.trim().toLowerCase()
    return products.filter((p) => {
      if (cat !== 'all' && p.category !== cat) return false
      if (!term) return true
      return `${p.name} ${p.description} ${p.pack}`.toLowerCase().includes(term)
    })
  }, [products, deferredQ, cat])

  const allCats = useMemo(() => [ALL_CATEGORY, ...categories.filter((c) => !c.hidden)], [categories])

  const counts = useMemo(() => {
    const m = { all: products.length }
    products.forEach((p) => (m[p.category] = (m[p.category] || 0) + 1))
    return m
  }, [products])

  const lines = useMemo(
    () => products.map((p) => ({ p, q: cart[p.id] || 0 })).filter((l) => l.q > 0),
    [products, cart],
  )

  useLayoutEffect(() => {
    if (splash || !main.current) return
    const ctx = gsap.context(() => {
      // clearProps لازم است: transform باقی‌مانده روی <main> آن را به
      // containing block برای فرزندان position:fixed تبدیل می‌کند.
      gsap.fromTo(
        main.current,
        { y: 8, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.36, ease: 'power3.out', clearProps: 'transform,opacity' },
      )
    })
    return () => ctx.revert()
  }, [route, splash])

  const badge = Object.values(cart).reduce((a, b) => a + b, 0)
  const current = products.find((p) => p.id === openId) || null

  /* ================= پنل مدیریت ================= */
  if (route === 'admin') {
    return (
      <>
        <div className="app app--admin">
          <main ref={main}>
            <Suspense fallback={<div className="gate"><div className="sk" style={{ width: 200, height: 20 }} /></div>}>
              <Admin catalog={catalog} toast={toast} />
            </Suspense>
          </main>
        </div>
        <Toast message={toastMsg} />
      </>
    )
  }

  /* ================= صفحه‌های فرعی ================= */
  if (route === 'account' || route === 'terms') {
    return (
      <>
        <SubBar title={route === 'account' ? 'حساب من' : catalog.pages.terms?.title || 'شرایط'} />
        <div className="app">
          <div className="screen">
            <main ref={main}>
              {route === 'account' ? (
                <Account catalog={catalog} toast={toast} onReorder={reorder} notifs={notifs} />
              ) : (
                <Terms page={catalog.pages.terms} />
              )}
            </main>
          </div>
        </div>
        <Toast message={toastMsg} />
      </>
    )
  }

  /* ================= فروشگاه ================= */
  return (
    <>
      {splash && (
        <Splash
          settings={settings}
          onDone={() => {
            sessionStorage.setItem(SPLASH_KEY, '1')
            setSplash(false)
          }}
        />
      )}

      <header className="topbar">
        <div className="topbar__inner">
          <div className="topbar__side">
            <button className="iconbtn" onClick={() => openSheet('contact')} aria-label="راه‌های تماس">
              <Icon name="phone" size={19} />
            </button>
            <button className="iconbtn" onClick={() => openSheet('notifs')} aria-label="اعلان‌ها">
              <Icon name="bell" size={19} />
              {notifs.unread > 0 && <span className="dot-badge num">{toFa(notifs.unread)}</span>}
            </button>
          </div>
          {settings.logo ? (
            <img className="topbar__logo" src={settings.logo} alt={settings.storeName} />
          ) : (
            <div className="topbar__title display">{settings.storeName}</div>
          )}
          <div className="topbar__side">
            {adminSession && (
              <button className="iconbtn iconbtn--tint" onClick={() => go('/admin')} aria-label="پنل مدیریت">
                <Icon name="shield" size={19} />
              </button>
            )}
            {canInstall && (
              <button
                className="iconbtn iconbtn--tint"
                onClick={() => (needsManual ? openSheet('install') : install())}
                aria-label="نصب اپ روی گوشی"
              >
                <Icon name="save" size={19} />
              </button>
            )}
            <button
              className={`iconbtn ${userSession ? 'iconbtn--tint' : ''}`}
              onClick={() => go('/account')}
              aria-label={userSession ? 'حساب من' : 'ورود / ثبت‌نام'}
            >
              <Icon name="user" size={19} />
            </button>
            <button className="iconbtn" onClick={() => openSheet('cart')} aria-label="سبد سفارش">
              <Icon name="bag" size={20} />
              {badge > 0 && <span className="dot-badge num">{toFa(badge)}</span>}
            </button>
          </div>
        </div>
      </header>

      <Stickers pattern={settings.pattern} cats={settings.cats !== false} />

      <div className="app">
        <div className="screen">
          <main ref={main}>
            <Catalog
              list={list}
              all={products}
              catalog={catalog}
              cat={cat}
              categories={allCats}
              q={deferredQ.trim()}
              loading={loading}
              cart={cart}
              onOpen={openProduct}
              onAdd={quickAdd}
              onCat={setCat}
            />
          </main>
        </div>
      </div>

      <Dock
        searchOpen={searchOpen}
        onSearchOpen={() => setSearchOpen(true)}
        onSearchClose={() => {
          setSearchOpen(false)
          setQ('')
        }}
        q={q}
        onQ={setQ}
        cat={cat}
        onCat={setCat}
        categories={allCats}
        counts={counts}
        onPrint={() => openSheet('export')}
        printDisabled={list.length === 0}
      />

      <Sheet open={Boolean(current)} onClose={closeSheet} title="محصول">
        {current && (
          <ProductSheet
            key={current.id}
            product={current}
            catalog={catalog}
            qty={cart[current.id] || 0}
            cart={cart}
            onQty={setQty}
            onOpen={(p) => setOpenId(p.id)}
            onCat={(id) => {
              closeSheet()
              setCat(id)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            onOpenCart={() => {
              // همان ورودی history نگه داشته می‌شود؛ فقط محتوای شیت عوض می‌شود
              setOpenId(null)
              setSheet('cart')
            }}
            toast={toast}
          />
        )}
      </Sheet>

      <Sheet open={sheet === 'export'} onClose={closeSheet} title="دریافت کاتالوگ">
        <ExportSheet
          list={list}
          catalog={catalog}
          title={deferredQ.trim() ? `جست‌وجو: ${deferredQ.trim()}` : allCats.find((c) => c.id === cat)?.label}
          toast={toast}
          onPdf={() => {
            closeSheet()
            setPrinting(true)
          }}
        />
      </Sheet>

      <Sheet
        open={sheet === 'perms'}
        onClose={() => {
          snoozePerms()
          closeSheet()
        }}
        title="دسترسی‌ها"
      >
        <PermissionsSheet
          canInstall={canInstall}
          toast={toast}
          onInstall={() => (needsManual ? setSheet('install') : install())}
          onDone={() => {
            snoozePerms()
            closeSheet()
          }}
        />
      </Sheet>

      <Sheet open={sheet === 'cart'} onClose={closeSheet} title="سبد سفارش">
        <Order
          lines={lines}
          settings={settings}
          onQty={setQty}
          onClear={() => {
            setCart({})
            toast('سبد خالی شد')
          }}
          onCheckout={() => setSheet('checkout')}
        />
      </Sheet>

      <Sheet open={sheet === 'contact'} onClose={closeSheet} title="تماس با ما">
        <Contact settings={settings} />
      </Sheet>

      <Sheet open={sheet === 'notifs'} onClose={closeSheet} title="اعلان‌ها">
        <NotifSheet
          state={notifs}
          onInstall={() => setSheet('install')}
          onLink={(l) => {
            closeSheet()
            followLink(l, { products, onOpen: openProduct, onCat: setCat })
          }}
        />
      </Sheet>

      <Sheet open={sheet === 'install'} onClose={closeSheet} title="نصب اپ">
        <InstallGuide storeName={settings.storeName} />
      </Sheet>

      <Sheet open={sheet === 'checkout'} onClose={closeSheet} title="ثبت سفارش">
        <Checkout
          lines={lines}
          catalog={catalog}
          toast={toast}
          onDone={() => {
            setCart({})
            closeSheet()
          }}
        />
      </Sheet>

      {!splash && !sheet && !current && <Popup popups={catalog.popups} loggedIn={Boolean(userSession)} onOpen={openProduct} onCat={setCat} />}
      {!splash && !sheet && !current && !searchOpen && (
        <FloatingBanner banners={catalog.banners} cat={cat} q={deferredQ.trim()} ctx={{ products, onOpen: openProduct, onCat: setCat }} />
      )}

      {printing && (
        <PrintSheet
          products={list}
          catalog={catalog}
          title={deferredQ.trim() ? `جست‌وجو: ${deferredQ.trim()}` : allCats.find((c) => c.id === cat)?.label}
          toast={toast}
          onDone={() => setPrinting(false)}
        />
      )}

      <Toast message={toastMsg} />
    </>
  )
}
