import 'dotenv/config'
import crypto from 'node:crypto'

const env = process.env
const isProd = env.NODE_ENV === 'production'
const bool = (v, fallback) => (v === undefined || v === '' ? fallback : ['1', 'true', 'yes'].includes(String(v).toLowerCase()))

let jwtSecret = env.JWT_SECRET
if (!jwtSecret || jwtSecret.length < 16 || jwtSecret.startsWith('change-me')) {
  if (isProd) {
    console.error('\n[config] JWT_SECRET is missing or too weak. Set a long random value in .env (see .env.example).\n')
    process.exit(1)
  }
  jwtSecret = crypto.randomBytes(32).toString('hex')
  console.warn('[config] JWT_SECRET not set: using a temporary one (logins reset when the server restarts).')
}

export const config = {
  isProd,
  port: Number(env.PORT) || 5000,
  mongoUri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/z2a',
  jwtSecret,
  // This email always becomes the Owner when it registers. If empty, the first account becomes the Owner.
  ownerEmail: (env.OWNER_EMAIL || '').trim().toLowerCase(),
  // Fill an empty database with demo categories/products on start (default: development only).
  seedDemo: bool(env.SEED_DEMO, !isProd),
  // Cookies are "Secure" (https only) in production. Set COOKIE_SECURE=false if you serve over plain http.
  cookieSecure: bool(env.COOKIE_SECURE, isProd),
  // On Vercel the app is always behind Vercel's proxy.
  trustProxy: bool(env.TRUST_PROXY, Boolean(env.VERCEL)),
  // Public address of the website (used for links and the logo inside e-mails), e.g. https://z2a.vercel.app
  publicUrl: (env.PUBLIC_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/+$/, ''),
  allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  authRateLimit: Number(env.AUTH_RATE_LIMIT) || 30, // login/register attempts per 15 minutes per IP
}

// ---- e-mail (orders -> store + customer). Works with any SMTP service (Gmail, Brevo, Zoho, SendGrid, Mailgun...)
const smtpPort = Number(env.SMTP_PORT) || 587
const smtpUser = (env.SMTP_USER || '').trim()
export const mailConfig = {
  enabled: Boolean(env.SMTP_HOST) || bool(env.MAIL_JSON_TRANSPORT, false),
  jsonTransport: bool(env.MAIL_JSON_TRANSPORT, false), // tests only: builds the message but does not send it
  host: (env.SMTP_HOST || '').trim(),
  port: smtpPort,
  secure: bool(env.SMTP_SECURE, smtpPort === 465), // 465 = SSL, 587 = STARTTLS
  user: smtpUser,
  pass: env.SMTP_PASS || '',
  from: (env.MAIL_FROM || (smtpUser ? `Z2A Store <${smtpUser}>` : 'Z2A Store <no-reply@localhost>')).trim(),
  // new-order notifications go here (default: the owner e-mail)
  storeEmail: (env.STORE_EMAIL || env.OWNER_EMAIL || '').trim().toLowerCase(),
  storeLang: env.STORE_EMAIL_LANG === 'ar' ? 'ar' : 'en',
  rejectUnauthorized: bool(env.SMTP_REJECT_UNAUTHORIZED, true),
}

// Largest accepted photo (after the browser cropped + shrank it). Vercel refuses request bodies above ~4.5 MB and
// photos travel as base64 (+33%), so keep each photo well below that.
export const UPLOAD_MAX_BYTES = 3 * 1024 * 1024

export const ROLES = ['owner', 'admin', 'user']
export const STAFF = ['owner', 'admin']
export const ORDER_STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']
export const IMAGE_URL = /^\/api\/images\/[0-9a-f]{24}$/
