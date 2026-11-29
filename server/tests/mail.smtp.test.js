// Real SMTP test: starts a tiny SMTP server, points the app at it and checks what really arrives.
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { SMTPServer } from 'smtp-server'
import { simpleParser } from 'mailparser'

const received = []
const smtp = new SMTPServer({
  authOptional: false,
  allowInsecureAuth: true,
  secure: false,
  disabledCommands: ['STARTTLS'],
  onAuth(auth, _s, cb) {
    return auth.username === 'shop@z2a.test' && auth.password === 'app-password' ? cb(null, { user: 1 }) : cb(new Error('Invalid login'))
  },
  onData(stream, _s, cb) {
    simpleParser(stream).then((m) => { received.push(m); cb() }, cb)
  },
})
await new Promise((r) => smtp.listen(0, '127.0.0.1', r))

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/z2a_test_smtp'
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret'
process.env.AUTH_RATE_LIMIT = '1000'
process.env.OWNER_EMAIL = ''
process.env.SMTP_HOST = '127.0.0.1'
process.env.SMTP_PORT = String(smtp.server.address().port)
process.env.SMTP_SECURE = 'false'
process.env.SMTP_USER = 'shop@z2a.test'
process.env.SMTP_PASS = 'app-password'
process.env.MAIL_FROM = 'Z2A Store <shop@z2a.test>'
process.env.STORE_EMAIL = 'owner@z2a.test'

const { createApp } = await import('../app.js')
const { connectDb } = await import('../db.js')
const { Category, Product } = await import('../models/index.js')

let server, base
before(async () => {
  await connectDb()
  await mongoose.connection.dropDatabase()
  await new Promise((r) => { server = createApp().listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  server.close()
  smtp.close()
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
})

const call = async (cookie, method, path, body) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Origin: base, ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { res, data: await res.json(), cookie: (res.headers.getSetCookie()[0] || '').split(';')[0] }
}

describe('orders over a real SMTP connection', () => {
  it('delivers both e-mails and records "sent"', async () => {
    const cat = await Category.create({ name: { en: 'Test' } })
    const p = await Product.create({ name: { en: 'Coat', ar: 'معطف' }, category: cat._id, price: 900, stock: 5 })
    const reg = await call('', 'POST', '/api/auth/register', { name: 'Mona', email: 'mona@example.com', password: 'secret1' })
    const r = await call(reg.cookie, 'POST', '/api/orders', {
      items: [{ productId: String(p._id), qty: 2 }], lang: 'en',
      customer: { name: 'Mona', phone: '01000000000', city: 'Giza', address: '5 Nile Street', notes: '' },
    })
    assert.equal(r.res.status, 201)
    assert.equal(r.data.emailSent, true)
    assert.equal(received.length, 2)
    const byTo = Object.fromEntries(received.map((m) => [m.to.value[0].address, m]))
    assert.match(byTo['mona@example.com'].subject, /Your Z2A order Z2A-1001/)
    assert.match(byTo['mona@example.com'].html, /EGP 1,800/)
    assert.match(byTo['owner@z2a.test'].subject, /New order Z2A-1001/)
    assert.match(byTo['owner@z2a.test'].text, /5 Nile Street/)
    assert.equal(byTo['owner@z2a.test'].replyTo.value[0].address, 'mona@example.com')
    assert.equal(byTo['mona@example.com'].from.value[0].address, 'shop@z2a.test')
  })
  it('a second order is also delivered and recorded on the order', async () => {
    const { Order } = await import('../models/index.js')
    const p = await Product.findOne()
    const reg = await call('', 'POST', '/api/auth/register', { name: 'Omar', email: 'omar@example.com', password: 'secret1' })
    const r = await call(reg.cookie, 'POST', '/api/orders', {
      items: [{ productId: String(p._id), qty: 1 }], customer: { name: 'Omar', phone: '01000000000', city: 'Giza', address: '9 Nile Street' },
    })
    assert.equal(r.res.status, 201)
    const saved = await Order.findOne({ number: r.data.order.number })
    assert.equal(saved.mail.store, 'sent')
  })
})
