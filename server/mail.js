import nodemailer from 'nodemailer'
import { mailConfig } from './config.js'

let transporter

function getTransporter() {
  if (transporter) return transporter
  transporter = mailConfig.jsonTransport
    ? nodemailer.createTransport({ jsonTransport: true })
    : nodemailer.createTransport({
        host: mailConfig.host,
        port: mailConfig.port,
        secure: mailConfig.secure,
        auth: mailConfig.user ? { user: mailConfig.user, pass: mailConfig.pass } : undefined,
        tls: { rejectUnauthorized: mailConfig.rejectUnauthorized },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 15000,
      })
  return transporter
}

export const mailEnabled = () => mailConfig.enabled

// Last sent messages when MAIL_JSON_TRANSPORT is on (used by the tests).
export const outbox = []

// Sends one e-mail and never throws: returns { ok:true } or { ok:false, error }.
// (On Vercel the function must finish sending BEFORE it answers, so callers `await` this.)
export async function sendMail({ to, subject, html, text, replyTo }) {
  if (!mailConfig.enabled) return { ok: false, skipped: true, error: 'mail not configured' }
  try {
    const clean = (s) => String(s).replace(/[\r\n]+/g, ' ').slice(0, 250) // no header injection
    const info = await getTransporter().sendMail({
      from: mailConfig.from,
      to,
      subject: clean(subject),
      html,
      text,
      replyTo: replyTo || undefined,
    })
    if (mailConfig.jsonTransport) outbox.push(JSON.parse(info.message))
    return { ok: true }
  } catch (err) {
    console.error('[mail] failed:', err.message)
    return { ok: false, error: String(err.message || err).slice(0, 300) }
  }
}
