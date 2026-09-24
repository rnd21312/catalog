import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { toFa } from '../lib/format.js'
import { discountPercent, isAvailable, stockOf } from '../lib/shared.js'
import { Empty, Icon, Img, PriceTag, SkeletonGrid, useReveal } from './ui.jsx'
import Showcase from './Showcase.jsx'
import { go } from '../lib/nav.js'

function Card({ product, settings, inCart, onOpen, onAdd }) {
  const available = isAvailable(product)
  const pct = discountPercent(product)
  const stock = stockOf(product)
  const low = available && stock !== null && stock <= (Number(settings.lowStock) || 0)

  return (
    <div className={`card ${available ? '' : 'card--out'}`} data-card>
      <div className="card__tile">
        <Img src={product.image} alt="" />
        {/* لایه کلیک روی کاشی — دکمه‌ها تو در تو نمی‌شوند */}
        <button className="card__hit" onClick={() => onOpen(product)} aria-label={product.name} />
        <div className="tile-top">
          {!available ? (
            <span className="badge badge--out">ناموجود</span>
          ) : pct ? (
            <span className="badge badge--sale num">٪{toFa(pct)}</span>
          ) : product.featured ? (
            <span className="badge">ویژه</span>
          ) : (
            <span />
          )}
          <button
            className={`tile-btn ${inCart ? 'tile-btn--on' : ''}`}
            disabled={!available}
            onClick={() => onAdd(product)}
            aria-label={inCart ? `${product.name} در سبد سفارش است` : `افزودن ${product.name} به سفارش`}
          >
            <Icon name={inCart ? 'check' : 'plus'} size={16} />
          </button>
        </div>
      </div>

      <button className="card__info" onClick={() => onOpen(product)}>
        <span className="card__meta">
          {product.pack}
          {low && <span className="card__low"> · فقط {toFa(stock)} بسته</span>}
        </span>
        <span className="card__row">
          <span className="card__name display">{product.name}</span>
          <span className="card__price">
            <PriceTag product={product} currency={settings.currency} />
          </span>
          {/* قیمت برای چیست — تا مشتری اشتباه نکند */}
          {product.priceUnit && <span className="card__unit">قیمت {product.priceUnit}</span>}
        </span>
      </button>
    </div>
  )
}

export default function Catalog({ list, all, catalog, cat, categories, q, loading, cart, onOpen, onAdd, onCat }) {
  const { settings } = catalog
  const gridRef = useRef(null)

  // انیمیشن فقط روی تغییر دسته، نه روی هر حرف جست‌وجو
  useLayoutEffect(() => {
    if (loading || !gridRef.current) return
    const cards = gridRef.current.querySelectorAll('[data-card]')
    if (!cards.length) return
    const ctx = gsap.context(() => {
      gsap.from(cards, {
        y: 16,
        opacity: 0,
        duration: 0.5,
        ease: 'power3.out',
        stagger: 0.03,
        clearProps: 'transform,opacity',
      })
    }, gridRef)
    return () => ctx.revert()
  }, [cat, loading])

  // سکشن‌ها هنگام اسکرول بالا می‌آیند
  useReveal([cat, loading, list.length])

  const catLabel = categories.find((c) => c.id === cat)?.label
  const home = cat === 'all' && !q

  return (
    <>
      {home && !loading && (
        <Showcase catalog={catalog} products={all} cart={cart} onOpen={onOpen} onCat={onCat} />
      )}

      <div className="pagehead" data-reveal>
        <div>
          <h1 className="display">{q ? 'نتیجه جست‌وجو' : home ? 'همهٔ محصولات' : catLabel}</h1>
          <p>
            {q ? <>«{q}» — </> : null}
            <span className="num">{toFa(list.length)}</span> محصول
            {!q && settings.tagline ? <span className="sep">·</span> : null}
            {!q ? settings.tagline : null}
          </p>
        </div>
      </div>

      {loading ? (
        <SkeletonGrid count={6} />
      ) : list.length === 0 ? (
        <Empty icon="search" title="چیزی پیدا نشد" text="عبارت دیگری را امتحان کنید یا دسته‌بندی را عوض کنید." />
      ) : (
        <div className="grid" ref={gridRef}>
          {list.map((p) => (
            <Card
              key={p.id}
              product={p}
              settings={settings}
              inCart={Boolean(cart[p.id])}
              onOpen={onOpen}
              onAdd={onAdd}
            />
          ))}
        </div>
      )}

      <p className="note" data-reveal>
        {settings.note}
        <br />
        <a href="/terms" className="link-btn" onClick={(e) => (e.preventDefault(), go('/terms'))}>
          شرایط و قوانین خرید
        </a>
      </p>
    </>
  )
}
