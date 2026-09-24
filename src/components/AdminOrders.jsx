import { useEffect, useMemo, useState } from 'react'
import { api, useApi } from '../lib/api.js'
import { ORDER_STATUS } from '../lib/shared.js'
import { download, price, toFa } from '../lib/format.js'
import { ordersCsv, ordersXlsx } from '../lib/exports.js'
import { downloadBlob } from '../lib/xlsx.js'
import { addressLine } from './AddressForm.jsx'
import { ConfirmButton, Empty, Icon, Sheet, SkeletonRows } from './ui.jsx'
import InvoiceButton from './Invoice.jsx'

const fmtDate = (ts) => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts))
const fmtDay = (ts) => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short' }).format(new Date(ts))
const statusOf = (id) => ORDER_STATUS.find((s) => s.id === id) || ORDER_STATUS[0]
const stamp = () => new Date().toISOString().slice(0, 10)

function OrderDetail({ order, settings, onClose, onChanged, toast }) {
  const [note, setNote] = useState(order.adminNote || '')
  const [busy, setBusy] = useState(false)
  const a = order.address
  const mapsUrl = `https://www.google.com/maps?q=${a.lat},${a.lng}`

  const patch = async (body, msg) => {
    setBusy(true)
    try {
      await api(`orders/${order.id}`, { method: 'PATCH', body, as: 'admin' })
      toast(msg)
      onChanged()
    } catch (e) {
      toast(e.message)
    }
    setBusy(false)
  }

  const remove = async () => {
    try {
      await api(`orders/${order.id}`, { method: 'DELETE', as: 'admin' })
      toast('سفارش حذف شد')
      onClose()
      onChanged()
    } catch (e) {
      toast(e.message)
    }
  }

  const copySummary = async () => {
    const text =
      `سفارش ${toFa(order.code)} — ${settings.storeName}\n` +
      `${order.customer.firstName} ${order.customer.lastName} — ${toFa(order.customer.phone)}\n` +
      `${addressLine(a)}\n` +
      (a.note ? `توضیح پیک: ${a.note}\n` : '') +
      (order.note ? `توضیح مشتری: ${order.note}\n` : '') +
      `${mapsUrl}\n\n` +
      order.items.map((i) => `• ${i.name} — ${i.priceUnit || i.pack} × ${toFa(i.qty)} = ${price(i.price * i.qty)}`).join('\n') +
      (order.discount ? `\nتخفیف: ${price(order.discount)}` : '') +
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
        <InvoiceButton order={order} settings={settings} />
        <div className="ordhead" data-stagger>
          <div>
            <div className="eyebrow">کد پیگیری</div>
            <h1 className="display num">{toFa(order.code)}</h1>
            <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--muted)' }}>{fmtDate(order.createdAt)}</p>
          </div>
          <span className={`pill pill--${statusOf(order.status).tone}`}>{statusOf(order.status).label}</span>
        </div>

        <div className="steplabel" data-stagger>
          <span>۱</span> مشتری {order.userId ? <span className="chip__n">عضو</span> : <span className="chip__n">مهمان</span>}
        </div>
        <div className="infocard" data-stagger>
          <b>
            {order.customer.firstName} {order.customer.lastName}
          </b>
          <a className="btn btn--light btn--sm btn--block" style={{ marginTop: 10 }} href={`tel:${order.customer.phone}`}>
            <Icon name="phone" size={15} />
            <span className="num">{toFa(order.customer.phone)}</span>
          </a>
          {order.note && <p style={{ margin: '10px 0 0', fontSize: 12 }}>توضیح مشتری: {order.note}</p>}
        </div>

        <div className="steplabel" data-stagger>
          <span>۲</span> نشانی
        </div>
        <div className="infocard" data-stagger>
          <p style={{ margin: 0, lineHeight: 2 }}>{addressLine(a)}</p>
          {a.note && <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--muted)' }}>{a.note}</p>}
          <a className="btn btn--light btn--sm btn--block" style={{ marginTop: 12 }} href={mapsUrl} target="_blank" rel="noopener noreferrer">
            <Icon name="pin" size={15} />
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
                  <span className="num">{toFa(i.qty)}</span> × <span className="num">{price(i.price)}</span>
                  {i.listPrice > i.price && <s className="num" style={{ marginInlineStart: 6, opacity: 0.6 }}>{price(i.listPrice)}</s>}
                </span>
              </div>
              <span className="line__price num">{price(i.price * i.qty)}</span>
            </div>
          ))}
          {order.discount > 0 && (
            <div className="totals__row totals__row--save" style={{ padding: '8px 4px' }}>
              <span>کد تخفیف {order.coupon}</span>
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
          <span>۴</span> وضعیت
        </div>
        <div className="statusrow" data-stagger>
          {ORDER_STATUS.map((s) => (
            <button
              key={s.id}
              disabled={busy}
              className={`chip ${order.status === s.id ? 'chip--on' : ''}`}
              onClick={() => s.id !== order.status && patch({ status: s.id }, `وضعیت: ${s.label} — به مشتری اطلاع داده شد`)}
            >
              {s.label}
            </button>
          ))}
        </div>
        {order.history?.length > 0 && (
          <ol className="history" data-stagger>
            {order.history.map((h, i) => (
              <li key={i}>
                <b>{statusOf(h.status).label}</b>
                <span>
                  {fmtDate(h.at)} · {h.by === 'customer' ? 'مشتری' : h.by}
                </span>
              </li>
            ))}
          </ol>
        )}

        <label className="field" data-stagger style={{ marginTop: 14 }}>
          <span>یادداشت داخلی (مشتری نمی‌بیند)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} style={{ minHeight: 70 }} />
        </label>
        {note !== (order.adminNote || '') && (
          <button className="btn btn--light btn--sm" onClick={() => patch({ adminNote: note }, 'یادداشت ذخیره شد')} disabled={busy}>
            ذخیره یادداشت
          </button>
        )}

        <div data-stagger style={{ marginTop: 18 }}>
          <ConfirmButton label="حذف سفارش" question="این سفارش برای همیشه حذف شود؟" onConfirm={remove} />
        </div>
      </div>

      <div className="sheet__foot">
        <button className="btn btn--light" onClick={onClose}>
          بستن
        </button>
        <button className="btn btn--dark" onClick={copySummary}>
          <Icon name="copy" size={17} />
          کپی خلاصه سفارش
        </button>
      </div>
    </>
  )
}

export default function AdminOrders({ catalog, toast, focus, onFocused }) {
  const { settings } = catalog
  const { data, loading, error, reload } = useApi('orders', 'admin')
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState(null)
  const orders = data?.items || []

  // سفارش‌های تازه بدون رفرش دستی
  useEffect(() => {
    const t = setInterval(() => !document.hidden && reload(), 30000)
    // سفارش تازه با Push همان لحظه در فهرست می‌نشیند
    window.addEventListener('petnode:push', reload)
    return () => {
      clearInterval(t)
      window.removeEventListener('petnode:push', reload)
    }
  }, [reload])

  // از اعلان «سفارش تازه» مستقیم باز شود
  useEffect(() => {
    if (focus && orders.some((o) => o.id === focus)) {
      setOpenId(focus)
      onFocused()
    }
  }, [focus, orders, onFocused])

  const counts = useMemo(() => {
    const m = { all: orders.length }
    orders.forEach((o) => (m[o.status] = (m[o.status] || 0) + 1))
    return m
  }, [orders])

  const term = q.trim().toLowerCase()
  const list = orders.filter(
    (o) =>
      (filter === 'all' || o.status === filter) &&
      (!term || `${o.code} ${o.customer.firstName} ${o.customer.lastName} ${o.customer.phone}`.toLowerCase().includes(term)),
  )

  const revenue = orders.filter((o) => o.status !== 'canceled').reduce((s, o) => s + o.total, 0)
  const current = orders.find((o) => o.id === openId) || null

  if (loading && !data) return <SkeletonRows count={5} />
  if (error && !data) return <Empty icon="bag" title="سفارش‌ها خوانده نشد" text={error.message} />

  return (
    <>
      <div className="dark-card">
        <div>
          <small>مجموع فروش (بدون لغوشده‌ها)</small>
          <strong className="num">{price(revenue)}</strong>
          <em>
            <span className="num">{toFa(orders.length)}</span> سفارش ثبت‌شده
          </em>
        </div>
        <Icon name="bag" size={20} style={{ opacity: 0.6, flex: 'none' }} />
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={16} style={{ flex: 'none' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="کد، نام یا شماره…" aria-label="جست‌وجوی سفارش" />
        </div>
        <button
          className="ghost-pill"
          disabled={!orders.length}
          onClick={() => {
            downloadBlob(`orders-${stamp()}.xlsx`, ordersXlsx(list, { settings }))
            toast('فایل اکسل ساخته شد')
          }}
        >
          <Icon name="table" size={14} />
          اکسل
        </button>
        <button
          className="ghost-pill"
          disabled={!orders.length}
          onClick={() => {
            download(`orders-${stamp()}.csv`, ordersCsv(list), 'text/csv;charset=utf-8')
            toast('فایل CSV ساخته شد')
          }}
        >
          <Icon name="save" size={14} />
          CSV
        </button>
        <button className="iconbtn iconbtn--tint" onClick={reload} aria-label="به‌روزرسانی">
          <Icon name="refresh" size={17} />
        </button>
      </div>

      <div className="chips" style={{ marginTop: 12 }}>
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
          title={orders.length ? 'سفارشی با این فیلتر نیست' : 'هنوز سفارشی ثبت نشده'}
          text={orders.length ? 'فیلتر یا جست‌وجو را عوض کنید.' : 'سفارش‌های مشتریان اینجا نمایش داده می‌شوند.'}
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
                  {o.userId ? null : (
                    <>
                      <span className="sep">·</span>مهمان
                    </>
                  )}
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
          <OrderDetail
            key={current.id + current.status}
            order={current}
            settings={settings}
            onClose={() => setOpenId(null)}
            onChanged={reload}
            toast={toast}
          />
        )}
      </Sheet>
    </>
  )
}
