import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useCatalog } from './lib/store.js'
import { useTheme } from './lib/theme.js'
import { CATEGORIES } from './data/seed.js'
import { toFa } from './lib/format.js'
import Catalog from './components/Catalog.jsx'
import ProductSheet from './components/ProductSheet.jsx'
import Order from './components/Order.jsx'
import Checkout from './components/Checkout.jsx'
import Admin from './components/Admin.jsx'
import Dock from './components/Dock.jsx'
import Stickers from './components/Stickers.jsx'
import { InstallGuide, useInstall } from './components/Install.jsx'
import Contact from './components/Contact.jsx'
import PrintSheet from './components/PrintSheet.jsx'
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

/* پنل مدیریت فقط روی /admin است و هیچ لینکی در UI مشتری ندارد.
   #admin هم پذیرفته می‌شود تا روی هاست استاتیکِ بدون rewrite هم کار کند. */
const isAdminPath = () => /^\/admin\/?$/.test(location.pathname) || location.hash === '#admin'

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

export default function App() {
  const { products, orders, settings } = useCatalog()
  useTheme(settings)
  const { canInstall, needsManual, install } = useInstall()
  const [route, setRoute] = useState(isAdminPath() ? 'admin' : 'shop')
  const [loading, setLoading] = useState(true)
  const [splash, setSplash] = useState(() => !sessionStorage.getItem(SPLASH_KEY))
  const [cart, setCart] = useState(loadCart)
  const [toastMsg, setToastMsg] = useState('')
  const toastTimer = useRef(null)
  const main = useRef(null)

  // کنترل‌های کاتالوگ که حالا در داک پایین هستند
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [searchOpen, setSearchOpen] = useState(false)
  const [printing, setPrinting] = useState(false)
  const deferredQ = useDeferredValue(q)

  // شیت‌ها
  const [openId, setOpenId] = useState(null)
  const [sheet, setSheet] = useState(null) // 'cart' | 'checkout'

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 380)
    return () => clearTimeout(t)
  }, [])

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
    toastTimer.current = setTimeout(() => setToastMsg(''), 2200)
  }, [])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  /* ---- مسیر و دکمه بازگشت ---- */
  useEffect(() => {
    const onPop = () => {
      setRoute(isAdminPath() ? 'admin' : 'shop')
      // بازگشت، هر شیت بازی را می‌بندد
      setOpenId(null)
      setSheet(null)
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('hashchange', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('hashchange', onPop)
    }
  }, [])

  const pushSheet = useCallback(() => history.pushState({ sheet: true }, ''), [])
  const closeSheet = useCallback(() => {
    if (history.state?.sheet) history.back()
    else {
      setOpenId(null)
      setSheet(null)
    }
  }, [])

  const openProduct = useCallback(
    (p) => {
      setOpenId(p.id)
      pushSheet()
    },
    [pushSheet],
  )

  const openCart = useCallback(() => {
    setSheet('cart')
    pushSheet()
  }, [pushSheet])

  const setQty = useCallback(
    (id, q2) => {
      setCart((c) => {
        const next = { ...c }
        if (q2 <= 0) delete next[id]
        else next[id] = q2
        return next
      })
      if (q2 === 1) toast('به سبد سفارش اضافه شد')
    },
    [toast],
  )

  const quickAdd = useCallback(
    (p) => {
      const cur = cart[p.id] || 0
      setQty(p.id, cur ? 0 : 1)
      if (cur) toast('از سبد حذف شد')
    },
    [cart, setQty, toast],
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
    if (splash) return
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
        <header className="topbar">
          <div className="topbar__inner">
            <a className="iconbtn" href="/" aria-label="بازگشت به فروشگاه">
              <Icon name="back" size={20} style={{ transform: 'scaleX(-1)' }} />
            </a>
            <div className="topbar__title display">مدیریت</div>
            <span style={{ width: 40 }} />
          </div>
        </header>
        <div className="app app--admin">
          <div className="screen">
            <main ref={main}>
              <Admin products={products} orders={orders} settings={settings} toast={toast} />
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
          <button
            className="iconbtn"
            onClick={() => {
              setSheet('contact')
              pushSheet()
            }}
            aria-label="راه‌های تماس"
          >
            <Icon name="phone" size={19} />
          </button>
          {settings.logo ? (
            <img className="topbar__logo" src={settings.logo} alt={settings.storeName} />
          ) : (
            <div className="topbar__title display">{settings.storeName}</div>
          )}
          <div className="topbar__side">
            {canInstall && (
              <button
                className="iconbtn iconbtn--tint"
                onClick={() => {
                  if (needsManual) {
                    setSheet('install')
                    pushSheet()
                  } else {
                    install()
                  }
                }}
                aria-label="نصب اپ روی گوشی"
              >
                <Icon name="save" size={19} />
              </button>
            )}
            <button className="iconbtn" onClick={openCart} aria-label="سبد سفارش">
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
              cat={cat}
              q={deferredQ.trim()}
              settings={settings}
              loading={loading}
              cart={cart}
              onOpen={openProduct}
              onAdd={quickAdd}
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
        counts={counts}
        onPrint={() => setPrinting(true)}
        printDisabled={list.length === 0}
      />

      <Sheet open={Boolean(current)} onClose={closeSheet} title="محصول">
        {current && (
          <ProductSheet
            product={current}
            settings={settings}
            qty={cart[current.id] || 0}
            onQty={setQty}
            onOpenCart={() => {
              // همان ورودی history نگه داشته می‌شود؛ فقط محتوای شیت عوض می‌شود
              setOpenId(null)
              setSheet('cart')
            }}
            toast={toast}
          />
        )}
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

      <Sheet open={sheet === 'install'} onClose={closeSheet} title="نصب اپ">
        <InstallGuide storeName={settings.storeName} />
      </Sheet>

      <Sheet open={sheet === 'checkout'} onClose={closeSheet} title="ثبت سفارش">
        <Checkout
          lines={lines}
          settings={settings}
          toast={toast}
          onDone={() => {
            setCart({})
            closeSheet()
          }}
        />
      </Sheet>

      {printing && (
        <PrintSheet
          products={list}
          settings={settings}
          title={
            deferredQ.trim()
              ? `جست‌وجو: ${deferredQ.trim()}`
              : CATEGORIES.find((c) => c.id === cat)?.label
          }
          toast={toast}
          onDone={() => setPrinting(false)}
        />
      )}

      <Toast message={toastMsg} />
    </>
  )
}
