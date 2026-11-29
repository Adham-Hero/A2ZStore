// E-mail problems must never lose an order: unreachable SMTP server, and e-mail not configured at all.
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/z2a_test_fail'
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret'
process.env.AUTH_RATE_LIMIT = '1000'
process.env.OWNER_EMAIL = ''
process.env.STORE_EMAIL = 'owner@z2a.test'
if (process.env.TEST_MAIL_MODE === 'off') delete process.env.SMTP_HOST
else { process.env.SMTP_HOST = '127.0.0.1'; process.env.SMTP_PORT = '1' } // nothing listens on port 1

const { createApp } = await import('../app.js')
const { connectDb } = await import('../db.js')
const { Category, Order, Product } = await import('../models/index.js')

let server, base
before(async () => {
  await connectDb()
  await mongoose.connection.dropDatabase()
  await new Promise((r) => { server = createApp().listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  server.close()
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
})
const call = async (cookie, method, path, body) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Origin: base, ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { res, data: await res.json(), cookie: (res.headers.getSetCookie()[0] || '').split(';')[0] }
}

describe(`e-mail ${process.env.TEST_MAIL_MODE === 'off' ? 'not configured' : 'server unreachable'}`, () => {
  it('the order is still saved; the problem is recorded for the admin', async () => {
    const cat = await Category.create({ name: { en: 'T' } })
    const p = await Product.create({ name: { en: 'Hat' }, category: cat._id, price: 100, stock: 3 })
    const reg = await call('', 'POST', '/api/auth/register', { name: 'Nour', email: 'nour@example.com', password: 'secret1' })
    const r = await call(reg.cookie, 'POST', '/api/orders', {
      items: [{ productId: String(p._id), qty: 1 }], customer: { name: 'Nour', phone: '01000000000', city: 'Giza', address: '9 Nile Street' },
    })
    assert.equal(r.res.status, 201)
    assert.equal(r.data.emailSent, false)
    assert.equal((await Product.findById(p._id)).stock, 2) // stock was still reserved
    const saved = await Order.findOne({ number: r.data.order.number })
    assert.equal(saved.mail.customer, process.env.TEST_MAIL_MODE === 'off' ? 'skipped' : 'failed')
    assert.ok(saved.mail.error.length > 0)
  })
  it('contact form says honestly that it cannot send', async () => {
    const r = await call('', 'POST', '/api/contact', { name: 'Lina', email: 'lina@test.com', message: 'hello there' })
    assert.equal(r.res.status, 503)
    assert.equal(r.data.error, 'err.mailOff')
  })
})
