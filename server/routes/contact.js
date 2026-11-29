import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { config, mailConfig } from '../config.js'
import { contactEmail } from '../emailTemplates.js'
import { mailEnabled, sendMail } from '../mail.js'
import { email, fail, str } from '../utils/validate.js'

const router = Router()
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false, message: { error: 'err.rate' } })

// The "Contact us" form of the website. Needs SMTP; without it we say so instead of pretending it was sent.
router.post('/', limiter, async (req, res) => {
  if (typeof req.body?.website === 'string' && req.body.website) return res.json({ ok: true }) // hidden field: bots only
  const data = {
    name: str(req.body?.name, { min: 1, max: 100, key: 'err.invalid' }),
    email: email(req.body?.email),
    message: str(req.body?.message, { min: 3, max: 3000, key: 'err.invalid' }),
  }
  if (!mailEnabled() || !mailConfig.storeEmail) throw fail('err.mailOff', 503)
  const baseUrl = config.publicUrl || `${req.protocol}://${req.get('host')}`
  const m = contactEmail(data, { lang: mailConfig.storeLang, baseUrl }) // the store reads it in the store language
  const r = await sendMail({ to: mailConfig.storeEmail, replyTo: data.email, ...m })
  if (!r.ok) throw fail('err.mailOff', 503)
  res.json({ ok: true })
})

export default router
