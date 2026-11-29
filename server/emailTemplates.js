// E-mail texts + HTML for orders. All customer-provided text is escaped (no HTML injection in e-mails).
const TZ = process.env.MAIL_TIMEZONE || 'Africa/Cairo'

const T = {
  en: {
    dir: 'ltr', locale: 'en-GB',
    customerSubject: 'Your Z2A order {number}',
    customerTitle: 'Thank you for your order!',
    customerIntro: 'Hi {name}, we received your order and we will contact you shortly to confirm it.',
    storeSubject: 'New order {number} · {total} · {name}',
    storeTitle: 'New order received',
    storeIntro: 'A customer just placed an order. Details are below.',
    orderNo: 'Order number', date: 'Date', status: 'Status', pending: 'Pending',
    items: 'Items', qty: 'Qty', price: 'Price', total: 'Total',
    delivery: 'Delivery details', name: 'Name', phone: 'Phone', email: 'Email', address: 'Address', notes: 'Notes',
    payment: 'Payment', cod: 'Cash on delivery',
    viewOrders: 'View my orders', openDashboard: 'Open the dashboard',
    help: 'Questions? Just reply to this e-mail.',
    footer: 'Two generations · One style',
    contactSubject: 'New message from {name}', contactTitle: 'New message from the website', message: 'Message',
  },
  ar: {
    dir: 'rtl', locale: 'ar-EG',
    customerSubject: 'طلبك رقم {number} من Z2A',
    customerTitle: 'شكرًا لطلبك!',
    customerIntro: 'أهلًا {name}، وصلنا طلبك وسنتواصل معك قريبًا لتأكيده.',
    storeSubject: 'طلب جديد {number} · {total} · {name}',
    storeTitle: 'وصلك طلب جديد',
    storeIntro: 'عميل أرسل طلبًا الآن. التفاصيل بالأسفل.',
    orderNo: 'رقم الطلب', date: 'التاريخ', status: 'الحالة', pending: 'قيد المراجعة',
    items: 'المنتجات', qty: 'الكمية', price: 'السعر', total: 'الإجمالي',
    delivery: 'بيانات التوصيل', name: 'الاسم', phone: 'الهاتف', email: 'البريد الإلكتروني', address: 'العنوان', notes: 'ملاحظات',
    payment: 'الدفع', cod: 'الدفع عند الاستلام',
    viewOrders: 'عرض طلباتي', openDashboard: 'فتح لوحة التحكم',
    help: 'عندك سؤال؟ ردّ على هذا الإيميل مباشرة.',
    footer: 'جيلان.. أسلوب واحد',
    contactSubject: 'رسالة جديدة من {name}', contactTitle: 'رسالة جديدة من الموقع', message: 'الرسالة',
  },
}

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const fill = (text, vars) => Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), text)
const pick = (obj, lang) => (obj ? obj[lang] || obj.en || obj.ar || '' : '')
const money = (n, lang) => (lang === 'ar' ? `${Number(n).toLocaleString('ar-EG')} ج.م` : `EGP ${Number(n).toLocaleString('en-US')}`)
const when = (d, lang) => new Date(d).toLocaleString(T[lang].locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ })

const NAVY = '#04162e', GOLD = '#c5a880', IVORY = '#f7f5f0'

function layout({ lang, preheader, title, intro, inner, button, baseUrl }) {
  const t = T[lang]
  const align = t.dir === 'rtl' ? 'right' : 'left'
  const logo = baseUrl
    ? `<img src="${esc(baseUrl)}/Img/logo-mark.png" height="34" alt="Z2A" style="display:inline-block;height:34px;border:0">`
    : `<span style="font:700 26px Georgia,serif;letter-spacing:2px;color:${IVORY}">Z2A</span>`
  return `<!doctype html>
<html lang="${lang}" dir="${t.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#ece8df;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece8df;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:-apple-system,'Segoe UI',Tahoma,Arial,sans-serif;color:${NAVY};text-align:${align}">
  <tr><td style="background:${NAVY};padding:22px 28px;text-align:center">${logo}</td></tr>
  <tr><td style="padding:30px 28px 8px">
    <h1 style="margin:0 0 10px;font-size:22px;line-height:1.3;color:${NAVY}">${esc(title)}</h1>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#3b4a60">${esc(intro)}</p>
  </td></tr>
  <tr><td style="padding:0 28px 8px">${inner}</td></tr>
  ${button ? `<tr><td style="padding:16px 28px 8px;text-align:center"><a href="${esc(button.href)}" style="display:inline-block;background:${GOLD};color:${NAVY};text-decoration:none;font-weight:700;padding:12px 26px;border-radius:999px;font-size:15px">${esc(button.label)}</a></td></tr>` : ''}
  <tr><td style="padding:22px 28px 28px;text-align:center;font-size:12px;color:#8a99ad;border-top:1px solid #eee;margin-top:16px">
    <div style="letter-spacing:1px;color:${GOLD};font-weight:700;margin-top:14px">${esc(t.footer)}</div>
  </td></tr>
</table></td></tr></table></body></html>`
}

const row = (label, value, strong) =>
  `<tr><td style="padding:6px 0;color:#8a99ad;font-size:13px;width:34%;vertical-align:top">${esc(label)}</td><td style="padding:6px 0;font-size:14px;${strong ? 'font-weight:700;' : ''}">${value}</td></tr>`

function itemsTable(order, lang, baseUrl) {
  const t = T[lang]
  const body = order.items
    .map((i) => {
      const img = baseUrl && i.image ? `<img src="${esc(baseUrl + i.image)}?size=small" width="44" height="55" alt="" style="display:block;border-radius:6px;object-fit:cover;border:0">` : ''
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #eee;width:56px">${img}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #eee;font-size:14px">${esc(pick(i.name, lang))}</td>
        <td style="padding:10px 4px;border-bottom:1px solid #eee;font-size:14px;text-align:center">× ${i.qty}</td>
        <td style="padding:10px 0;border-bottom:1px solid #eee;font-size:14px;text-align:${t.dir === 'rtl' ? 'left' : 'right'};white-space:nowrap">${esc(money(i.price * i.qty, lang))}</td></tr>`
    })
    .join('')
  return `<h3 style="margin:18px 0 4px;font-size:14px;color:${NAVY}">${esc(t.items)}</h3>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${body}
<tr><td colspan="3" style="padding:12px 0;font-weight:700;font-size:15px">${esc(t.total)}</td><td style="padding:12px 0;font-weight:700;font-size:16px;text-align:${t.dir === 'rtl' ? 'left' : 'right'};white-space:nowrap">${esc(money(order.total, lang))}</td></tr></table>`
}

function detailsTable(order, lang, { withEmail }) {
  const t = T[lang]
  const c = order.customer
  return `<h3 style="margin:18px 0 4px;font-size:14px;color:${NAVY}">${esc(t.delivery)}</h3>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${row(t.name, esc(c.name))}
${row(t.phone, `<span dir="ltr">${esc(c.phone)}</span>`)}
${withEmail && c.email ? row(t.email, `<span dir="ltr">${esc(c.email)}</span>`) : ''}
${row(t.address, `${esc(c.city)} — ${esc(c.address)}`)}
${c.notes ? row(t.notes, esc(c.notes).replace(/\n/g, '<br>')) : ''}
${row(t.payment, esc(t.cod))}
</table>`
}

function plain(order, lang, intro, title) {
  const t = T[lang]
  const c = order.customer
  return [
    title, '', intro, '',
    `${t.orderNo}: ${order.number}`, `${t.date}: ${when(order.createdAt, lang)}`, '',
    ...order.items.map((i) => `- ${pick(i.name, lang)} x${i.qty}  ${money(i.price * i.qty, lang)}`),
    `${t.total}: ${money(order.total, lang)}`, '',
    `${t.name}: ${c.name}`, `${t.phone}: ${c.phone}`, c.email ? `${t.email}: ${c.email}` : '',
    `${t.address}: ${c.city} - ${c.address}`, c.notes ? `${t.notes}: ${c.notes}` : '', `${t.payment}: ${t.cod}`,
  ].filter((l) => l !== undefined).join('\n')
}

/** audience: 'customer' | 'store'.  Returns { subject, html, text } */
export function orderEmail(order, { audience, lang, baseUrl = '' }) {
  const t = T[lang]
  const isStore = audience === 'store'
  const title = isStore ? t.storeTitle : t.customerTitle
  const intro = isStore ? t.storeIntro : fill(t.customerIntro, { name: order.customer.name })
  const subject = fill(isStore ? t.storeSubject : t.customerSubject, {
    number: order.number, total: money(order.total, lang), name: order.customer.name,
  })
  const head = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf8f3;border-radius:10px;padding:6px 14px">
${row(t.orderNo, esc(order.number), true)}${row(t.date, esc(when(order.createdAt, lang)))}${row(t.status, esc(t.pending))}</table>`
  const inner = head + itemsTable(order, lang, baseUrl) + detailsTable(order, lang, { withEmail: isStore })
    + (isStore ? '' : `<p style="margin:20px 0 0;font-size:13px;color:#8a99ad">${esc(t.help)}</p>`)
  const button = baseUrl ? { href: baseUrl + (isStore ? '/admin' : '/orders'), label: isStore ? t.openDashboard : t.viewOrders } : null
  return { subject, html: layout({ lang, preheader: `${order.number} · ${money(order.total, lang)}`, title, intro, inner, button, baseUrl }), text: plain(order, lang, intro, title) }
}

/** Message typed in the website's contact form -> e-mail to the store */
export function contactEmail({ name, email, message }, { lang, baseUrl = '' }) {
  const t = T[lang]
  const inner = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row(t.name, esc(name))}${row(t.email, `<span dir="ltr">${esc(email)}</span>`)}${row(t.message, esc(message).replace(/\n/g, '<br>'))}</table>`
  return {
    subject: fill(t.contactSubject, { name }),
    html: layout({ lang, preheader: message.slice(0, 90), title: t.contactTitle, intro: '', inner, button: null, baseUrl }),
    text: `${t.contactTitle}\n\n${t.name}: ${name}\n${t.email}: ${email}\n\n${message}`,
  }
}
