import { mailConfig, config } from './config.js'
import { Order } from './models/index.js'
import { orderEmail } from './emailTemplates.js'
import { mailEnabled, sendMail } from './mail.js'

const baseUrlFrom = (req) => config.publicUrl || (req ? `${req.protocol}://${req.get('host')}` : '')

// Sends the "order received" e-mails (customer + store) and remembers the result on the order.
// `which` = 'both' | 'customer' | 'store'.  Never throws, so a mail problem can never lose an order.
export async function notifyOrder(order, req, which = 'both') {
  const baseUrl = baseUrlFrom(req)
  const jobs = []
  const result = { customer: order.mail?.customer ?? 'skipped', store: order.mail?.store ?? 'skipped', error: '' }

  if (!mailEnabled()) {
    if (which !== 'store') result.customer = 'skipped'
    if (which !== 'customer') result.store = 'skipped'
    result.error = 'E-mail is not configured (SMTP_HOST missing)'
  } else {
    if ((which === 'both' || which === 'customer') && order.customer.email) {
      const m = orderEmail(order, { audience: 'customer', lang: order.lang, baseUrl })
      jobs.push(sendMail({ to: order.customer.email, ...m }).then((r) => ['customer', r]))
    }
    if ((which === 'both' || which === 'store') && mailConfig.storeEmail) {
      const m = orderEmail(order, { audience: 'store', lang: mailConfig.storeLang, baseUrl })
      jobs.push(sendMail({ to: mailConfig.storeEmail, replyTo: order.customer.email || undefined, ...m }).then((r) => ['store', r]))
    } else if ((which === 'both' || which === 'store') && !mailConfig.storeEmail) {
      result.store = 'skipped'
      result.error = 'STORE_EMAIL / OWNER_EMAIL is not set, so the store was not notified'
    }
    const done = await Promise.all(jobs)
    const errors = []
    for (const [who, r] of done) {
      result[who] = r.ok ? 'sent' : 'failed'
      if (!r.ok) errors.push(`${who}: ${r.error}`)
    }
    if (errors.length) result.error = errors.join(' | ')
  }

  await Order.updateOne({ _id: order._id }, { mail: { ...result, at: new Date() } }).catch(() => {})
  return result
}
