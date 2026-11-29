// Runs api/index.js (the Vercel Function) the way Vercel does: one exported (req, res) handler, production mode.
// It cannot test Vercel's own routing (vercel.json rewrites), but it checks everything the function itself does.
import assert from 'node:assert/strict'
import http from 'node:http'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/z2a_test_vercel'
process.env.NODE_ENV = 'production'
process.env.VERCEL = '1'                       // Vercel sets this: turns on "trust proxy"
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret'
process.env.SEED_DEMO = 'true'
process.env.AUTH_RATE_LIMIT = '1000'
process.env.OWNER_EMAIL = ''
process.env.MAIL_JSON_TRANSPORT = 'true'
process.env.STORE_EMAIL = 'store@z2a.test'

const { default: handler } = await import('../../api/index.js')
const { outbox } = await import('../mail.js')

let server, base
before(async () => {
  const probe = await import('../db.js')
  await probe.connectDb()
  await mongoose.connection.dropDatabase()
  await new Promise((r) => { server = http.createServer(handler).listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  server.close()
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
})

const call = async (method, path, body, headers = {}) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Origin: base, ...headers }, body: body ? JSON.stringify(body) : undefined })
  return { res, data: await res.json() }
}

describe('Vercel function', () => {
  it('cold start: many parallel first requests, the demo data is created exactly once', async () => {
    const all = await Promise.all(Array.from({ length: 6 }, () => call('GET', '/api/categories')))
    assert.ok(all.every((r) => r.res.status === 200))
    assert.equal((await call('GET', '/api/categories')).data.length, 6)
    assert.equal((await call('GET', '/api/products')).data.length, 8)
  })
  it('health + unknown api path', async () => {
    assert.deepEqual((await call('GET', '/api/health')).data, { ok: true, db: true })
    assert.equal((await call('GET', '/api/nope')).data.error, 'err.notFound')
  })
  it('behind Vercel\'s proxy: X-Forwarded-* headers are accepted, cookie is Secure + HttpOnly', async () => {
    const r = await call('POST', '/api/auth/register', { name: 'Own', email: 'own@test.com', password: 'secret1' }, { 'X-Forwarded-For': '203.0.113.9', 'X-Forwarded-Proto': 'https' })
    assert.equal(r.res.status, 201)
    const cookie = r.res.headers.get('set-cookie')
    assert.match(cookie, /HttpOnly/i)
    assert.match(cookie, /Secure/i)
    assert.match(cookie, /SameSite=Lax/i)
    assert.equal(r.res.headers.get('strict-transport-security') !== null, true)
  })
  it('photo upload works through the function (JSON/base64), orders send e-mails before answering', async () => {
    const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'own@test.com', password: 'secret1' }) })
    const cookie = login.headers.get('set-cookie').split(';')[0]
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
    const up = await fetch(base + '/api/uploads', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ file: png.toString('base64'), thumb: png.toString('base64') }) })
    assert.equal(up.status, 201)
    const { url } = await up.json()
    assert.equal((await fetch(base + url + '?size=small')).status, 200)
    const products = await (await fetch(base + '/api/products')).json()
    const buy = products.find((p) => p.stock > 0)
    outbox.length = 0
    const order = await fetch(base + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ items: [{ productId: buy.id, qty: 1 }], customer: { name: 'Own', phone: '01000000000', city: 'Cairo', address: '1 Main St' } }) })
    assert.equal(order.status, 201)
    assert.equal(outbox.length, 2) // both e-mails were already sent when the function answered
  })
})
