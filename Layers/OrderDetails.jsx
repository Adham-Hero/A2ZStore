import { useState } from 'react'
import { useApp } from '../src/AppContext.js'
import { useStore } from '../src/StoreContext.js'

// Items + delivery info of one order (used by "My orders" and by the admin dashboard).
export default function OrderDetails({ order, staff = false }) {
  const { t, tr, money, notify } = useApp()
  const { resendOrderEmail } = useStore()
  const [busy, setBusy] = useState(false)
  const resend = async () => {
    setBusy(true)
    const r = await resendOrderEmail(order.id)
    setBusy(false)
    notify(r.ok ? t('mail.resent') : t(r.error), r.ok ? 'ok' : 'error')
  }
  const c = order.customer
  return (
    <div className="order__body">
      <ul className="order__items">
        {order.items.map((i) => (
          <li key={i.productId}>
            <span>{tr(i.name)} × {i.qty}</span>
            <b>{money(i.price * i.qty)}</b>
          </li>
        ))}
      </ul>
      <dl className="order__info">
        <div><dt>{t('orders.customer')}</dt><dd>{c.name}</dd></div>
        <div><dt>{t('o.phone')}</dt><dd dir="ltr">{c.phone}</dd></div>
        {c.email && <div><dt>{t('contact.mail')}</dt><dd dir="ltr">{c.email}</dd></div>}
        <div><dt>{t('o.address')}</dt><dd>{c.city} — {c.address}</dd></div>
        {c.notes && <div><dt>{t('o.notes')}</dt><dd>{c.notes}</dd></div>}
        <div><dt>{t('o.payment')}</dt><dd>{t('checkout.cod')}</dd></div>
        <div><dt>{t('orders.total')}</dt><dd><b>{money(order.total)}</b></dd></div>
        {staff && order.mail && (
          <div>
            <dt>{t('mail.title')}</dt>
            <dd>
              <span className={`status status--${order.mail.customer === 'sent' ? 'delivered' : order.mail.customer === 'failed' ? 'cancelled' : 'pending'}`}>{t('mail.customer')}: {t(`mail.${order.mail.customer}`)}</span>{' '}
              <span className={`status status--${order.mail.store === 'sent' ? 'delivered' : order.mail.store === 'failed' ? 'cancelled' : 'pending'}`}>{t('mail.store')}: {t(`mail.${order.mail.store}`)}</span>
              {order.mail.error && <small className="mail-error">{order.mail.error}</small>}
              {' '}<button type="button" className="link-btn" onClick={resend} disabled={busy}>{busy ? '…' : t('mail.resend')}</button>
            </dd>
          </div>
        )}
      </dl>
    </div>
  )
}
