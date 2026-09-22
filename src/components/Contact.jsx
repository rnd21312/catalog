import { Icon } from './ui.jsx'
import { toFa } from '../lib/format.js'

/* چهار راه تماس. همه‌شان لینک ساده‌اند تا روی موبایل خود سیستم‌عامل
   اپ درست را باز کند؛ هیچ‌کدام به فرایند سفارش ربطی ندارند. */

const clean = (v) => String(v || '').replace(/[^\d+]/g, '')

export default function Contact({ settings }) {
  const phone = clean(settings.phone)
  const wa = clean(settings.whatsapp)
  const tg = String(settings.telegram || '').replace(/^@/, '')

  const ways = [
    phone && {
      id: 'tel',
      icon: 'phone',
      label: 'تماس تلفنی',
      sub: toFa(settings.phone),
      href: `tel:${phone}`,
    },
    phone && {
      id: 'sms',
      icon: 'sms',
      label: 'پیامک',
      sub: toFa(settings.phone),
      href: `sms:${phone}`,
    },
    wa && {
      id: 'wa',
      icon: 'chat',
      label: 'واتساپ',
      sub: toFa(settings.whatsapp),
      href: `https://wa.me/${wa}`,
      external: true,
    },
    tg && {
      id: 'tg',
      icon: 'telegram',
      label: 'تلگرام',
      sub: `@${tg}`,
      href: `https://t.me/${tg}`,
      external: true,
    },
  ].filter(Boolean)

  return (
    <div className="sheet__scroll">
      <div className="contact" data-stagger>
        {ways.map((w) => (
          <a
            key={w.id}
            className={`contact__row contact__row--${w.id}`}
            href={w.href}
            {...(w.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            <span className="contact__ic">
              <Icon name={w.icon} size={19} />
            </span>
            <span className="contact__txt">
              <b>{w.label}</b>
              <span className="num">{w.sub}</span>
            </span>
            <Icon name="chevron" size={15} style={{ opacity: 0.35, transform: 'scaleX(-1)' }} />
          </a>
        ))}
      </div>

      <p className="note" data-stagger>
        برای سفارش عمده، ساعت پاسخ‌گویی ۹ تا ۱۸ است.
      </p>
    </div>
  )
}
