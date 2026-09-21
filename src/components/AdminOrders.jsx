import { useMemo, useState } from 'react'
import { actions, ORDER_STATUS } from '../lib/store.js'
import { download, price, toFa } from '../lib/format.js'
import { Empty, Icon, Sheet } from './ui.jsx'

const fmtDate = (ts) =>
  new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts))

/* در ردیف لیست جا تنگ است؛ فقط تاریخ نشان داده می‌شود و
   ساعت کامل در صفحه جزئیات می‌آید. */
const fmtDay = (ts) => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short' }).format(new Date(ts))

const statusOf = (id) => ORDER_STATUS.find((s) => s.id === id) || ORDER_STATUS[0]

function OrderDetail({ order, settings, onClose, toast }) {
  const [confirmDel, setConfirmDel] = useState(false)
  const a = order.address
  const mapsUrl = `https://www.google.com/maps?q=${a.lat},${a.lng}`

  const copySummary = async () => {
    const text =
      `سفارش ${toFa(order.code)} — ${settings.storeName}\n` +
      `${order.customer.firstName} ${order.customer.lastName} — ${toFa(order.customer.phone)}\n` +
      `${a.text}${a.plate ? ` — پلاک ${a.plate}` : ''}${a.floor ? `، طبقه ${a.floor}` : ''}${a.unit ? `، واحد ${a.unit}` : ''}\n` +
      (a.note ? `توضیح: ${a.note}\n` : '') +
      `${mapsUrl}\n\n` +
      order.items.map((i) => `• ${i.name} — ${i.priceUnit || i.pack} × ${toFa(i.qty)} = ${price(i.price * i.qty)}`).join('\n') +
      `\n\nمجموع: ${price(order.total)} ${settings.currency}`
    try {
      await navigator.clipboard.writeText(text)
      toast('خلاصه سفارش کپی شد')
    } catch {
      toast('کپی نشد')
    }
  }

  return (
    <>
      <div className="sheet__scroll">
        <div className="ordhead" data-stagger>
          <div>
            <div className="eyebrow">کد پیگیری</div>
            <h1 className="display num">{toFa(order.code)}</h1>
            <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--muted)' }}>{fmtDate(order.createdAt)}</p>
          </div>
          <span className={`pill pill--${statusOf(order.status).tone}`}>{statusOf(order.status).label}</span>
        </div>

        <div className="steplabel" data-stagger>
          <span>۱</span> مشتری
        </div>
        <div className="infocard" data-stagger>
          <b>
            {order.customer.firstName} {order.customer.lastName}
          </b>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <a className="btn btn--light btn--sm" style={{ flex: 1 }} href={`tel:${order.customer.phone}`}>
              <Icon name="phone" size={15} />
              <span className="num">{toFa(order.customer.phone)}</span>
            </a>
            <a
              className="btn btn--light btn--sm"
              href={`https://wa.me/98${order.customer.phone.slice(1)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="واتساپ مشتری"
            >
              <Icon name="chat" size={15} />
            </a>
          </div>
        </div>

        <div className="steplabel" data-stagger>
          <span>۲</span> نشانی
        </div>
        <div className="infocard" data-stagger>
          <p style={{ margin: 0, lineHeight: 2 }}>{a.text}</p>
          <div className="specs" style={{ marginTop: 10 }}>
            {a.plate && (
              <span className="spec">
                <b>پلاک:</b> <span className="num">{toFa(a.plate)}</span>
              </span>
            )}
            {a.floor && (
              <span className="spec">
                <b>طبقه:</b> <span className="num">{toFa(a.floor)}</span>
              </span>
            )}
            {a.unit && (
              <span className="spec">
                <b>واحد:</b> <span className="num">{toFa(a.unit)}</span>
              </span>
            )}
          </div>
          {a.note && <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--muted)' }}>{a.note}</p>}
          <a
            className="btn btn--light btn--sm btn--block"
            style={{ marginTop: 12 }}
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="live" size={15} />
            باز کردن موقعیت روی نقشه
          </a>
        </div>

        <div className="steplabel" data-stagger>
          <span>۳</span> اقلام
        </div>
        <div data-stagger>
          {order.items.map((i) => (
            <div className="row-item" key={i.id}>
              <div className="row-item__main">
                <b>{i.name}</b>
                <span>
                  {i.priceUnit || i.pack}
                  <span className="sep">·</span>
                  <span className="num">{toFa(i.qty)}</span> بسته
                </span>
              </div>
              <span className="line__price num">{price(i.price * i.qty)}</span>
            </div>
          ))}
          <div className="totals__grand">
            <h3 className="display">مجموع</h3>
            <b className="num">
              {price(order.total)} {settings.currency}
            </b>
          </div>
        </div>

        <div className="steplabel" data-stagger>
          <span>۴</span> وضعیت
        </div>
        <div className="statusrow" data-stagger>
          {ORDER_STATUS.map((s) => (
            <button
              key={s.id}
              className={`chip ${order.status === s.id ? 'chip--on' : ''}`}
              onClick={() => {
                actions.setOrderStatus(order.id, s.id)
                toast(`وضعیت: ${s.label}`)
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div data-stagger style={{ marginTop: 18 }}>
          {confirmDel ? (
            <div style={{ padding: 14, borderRadius: 'var(--r-md)', background: '#fdeaf0' }}>
              <p style={{ margin: '0 0 12px', fontSize: 12.5, fontWeight: 600 }}>این سفارش برای همیشه حذف شود؟</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn--danger btn--sm"
                  style={{ flex: 1 }}
                  onClick={() => {
                    actions.removeOrder(order.id)
                    toast('سفارش حذف شد')
                    onClose()
                  }}
                >
                  بله، حذف کن
                </button>
                <button className="btn btn--light btn--sm" style={{ flex: 1 }} onClick={() => setConfirmDel(false)}>
                  انصراف
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn--danger btn--block btn--sm" onClick={() => setConfirmDel(true)}>
              <Icon name="trash" size={15} />
              حذف سفارش
            </button>
          )}
        </div>
      </div>

      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          بستن
        </button>
        <button className="btn btn--dark" onClick={copySummary}>
          <Icon name="save" size={17} />
          کپی خلاصه سفارش
        </button>
      </div>
    </>
  )
}

export default function AdminOrders({ orders, settings, toast }) {
  const [filter, setFilter] = useState('all')
  const [openId, setOpenId] = useState(null)

  const counts = useMemo(() => {
    const m = { all: orders.length }
    orders.forEach((o) => (m[o.status] = (m[o.status] || 0) + 1))
    return m
  }, [orders])

  const list = useMemo(
    () => (filter === 'all' ? orders : orders.filter((o) => o.status === filter)),
    [orders, filter],
  )

  const revenue = orders.filter((o) => o.status !== 'canceled').reduce((s, o) => s + o.total, 0)
  const current = orders.find((o) => o.id === openId) || null

  const exportOrders = () => {
    const head = ['کد', 'تاریخ', 'وضعیت', 'نام', 'شماره', 'نشانی', 'پلاک', 'طبقه', 'واحد', 'lat', 'lng', 'اقلام', 'مجموع']
    const esc = (v) => {
      const s = v == null ? '' : String(v)
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const rows = orders.map((o) =>
      [
        o.code,
        fmtDate(o.createdAt),
        statusOf(o.status).label,
        `${o.customer.firstName} ${o.customer.lastName}`,
        o.customer.phone,
        o.address.text,
        o.address.plate,
        o.address.floor,
        o.address.unit,
        o.address.lat,
        o.address.lng,
        o.items.map((i) => `${i.name} × ${i.qty}`).join(' | '),
        o.total,
      ]
        .map(esc)
        .join(','),
    )
    download(
      `petnode-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      '﻿' + [head.map(esc).join(','), ...rows].join('\r\n'),
      'text/csv;charset=utf-8',
    )
    toast('خروجی سفارش‌ها ساخته شد')
  }

  return (
    <>
      <div className="dark-card">
        <div>
          <small>مجموع سفارش‌ها</small>
          <strong className="num">{price(revenue)}</strong>
          <em>
            <span className="num">{toFa(orders.length)}</span> سفارش ثبت‌شده
          </em>
        </div>
        <Icon name="bag" size={20} style={{ opacity: 0.6, flex: 'none' }} />
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="ghost-pill" onClick={exportOrders} disabled={!orders.length}>
          <Icon name="save" size={14} />
          خروجی CSV سفارش‌ها
        </button>
      </div>

      <div className="chips" style={{ marginTop: 14 }}>
        <button className={`chip ${filter === 'all' ? 'chip--on' : ''}`} onClick={() => setFilter('all')}>
          همه
          {counts.all ? <span className="chip__n num">{toFa(counts.all)}</span> : null}
        </button>
        {ORDER_STATUS.map((s) => (
          <button key={s.id} className={`chip ${filter === s.id ? 'chip--on' : ''}`} onClick={() => setFilter(s.id)}>
            {s.label}
            {counts[s.id] ? <span className="chip__n num">{toFa(counts[s.id])}</span> : null}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty
          icon="bag"
          title={orders.length ? 'سفارشی با این وضعیت نیست' : 'هنوز سفارشی ثبت نشده'}
          text={orders.length ? 'فیلتر را عوض کنید.' : 'سفارش‌های مشتریان اینجا نمایش داده می‌شوند.'}
        />
      ) : (
        <div className="rows">
          {list.map((o) => (
            <button className="row-item" key={o.id} onClick={() => setOpenId(o.id)} style={{ width: '100%' }}>
              <div className={`ordcode pill--${statusOf(o.status).tone}`}>
                <span className="num">{toFa(o.code)}</span>
              </div>
              <div className="row-item__main">
                <b>
                  {o.customer.firstName} {o.customer.lastName}
                </b>
                <span>
                  {fmtDay(o.createdAt)}
                  <span className="sep">·</span>
                  <span className="num">{toFa(o.items.length)}</span> قلم
                </span>
              </div>
              <div style={{ textAlign: 'end', flex: 'none', minWidth: 0 }}>
                <div className="line__price num">{price(o.total)}</div>
                <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{statusOf(o.status).label}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Sheet open={Boolean(current)} onClose={() => setOpenId(null)} title="جزئیات سفارش">
        {current && (
          <OrderDetail key={current.id} order={current} settings={settings} onClose={() => setOpenId(null)} toast={toast} />
        )}
      </Sheet>
    </>
  )
}
