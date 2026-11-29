// Integration tests for the API. They need a MongoDB:  npm test
// (uses TEST_MONGODB_URI, default mongodb://127.0.0.1:27017/z2a_test - the database is wiped first!)
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/z2a_test'
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret'
process.env.AUTH_RATE_LIMIT = '1000'
process.env.OWNER_EMAIL = ''
process.env.MAIL_JSON_TRANSPORT = 'true' // build e-mails but do not send them; read them from `outbox`
process.env.STORE_EMAIL = 'store@z2a.test'
process.env.PUBLIC_URL = 'https://shop.example'

const { createApp } = await import('../app.js')
const { connectDb } = await import('../db.js')
const { outbox } = await import('../mail.js')

let server, base
class Client {
  cookie = ''
  async call(method, path, body, { raw } = {}) {
    const headers = { Origin: base }
    let payload
    if (raw) payload = raw
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }
    if (this.cookie) headers.Cookie = this.cookie
    const res = await fetch(base + path, { method, headers, body: payload })
    const set = res.headers.getSetCookie?.() ?? []
    for (const c of set) this.cookie = c.startsWith('z2a_token=;') || /Expires=Thu, 01 Jan 1970/.test(c) ? '' : c.split(';')[0]
    const ct = res.headers.get('content-type') || ''
    const data = ct.includes('json') ? await res.json() : await res.arrayBuffer()
    return { status: res.status, data, headers: res.headers }
  }
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const b64 = (buf) => buf.toString('base64')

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

const owner = new Client(), admin = new Client(), shopper = new Client(), guest = new Client()
let cat, product, order

describe('auth & roles', () => {
  it('first account is the owner, next ones are users', async () => {
    const r = await owner.call('POST', '/api/auth/register', { name: 'Owner', email: 'Owner@Test.com', password: 'secret1' })
    assert.equal(r.status, 201)
    assert.equal(r.data.user.role, 'owner')
    assert.equal(r.data.user.email, 'owner@test.com')
    assert.equal(r.data.user.passwordHash, undefined)
    assert.equal((await admin.call('POST', '/api/auth/register', { name: 'Ann', email: 'ann@test.com', password: 'secret1' })).data.user.role, 'user')
    assert.equal((await shopper.call('POST', '/api/auth/register', { name: 'Sam', email: 'sam@test.com', password: 'secret1' })).data.user.role, 'user')
  })
  it('rejects duplicate email, short password, wrong password, operator injection', async () => {
    assert.equal((await guest.call('POST', '/api/auth/register', { name: 'x', email: 'sam@test.com', password: 'secret1' })).data.error, 'auth.exists')
    assert.equal((await guest.call('POST', '/api/auth/register', { name: 'x', email: 'n@test.com', password: '123' })).data.error, 'auth.short')
    assert.equal((await guest.call('POST', '/api/auth/login', { email: 'sam@test.com', password: 'nope' })).status, 401)
    assert.equal((await guest.call('POST', '/api/auth/login', { email: { $gt: '' }, password: { $gt: '' } })).status, 400)
  })
  it('/me returns the session and logout clears it', async () => {
    assert.equal((await owner.call('GET', '/api/auth/me')).data.user.name, 'Owner')
    assert.equal((await guest.call('GET', '/api/auth/me')).data.user, null)
    const tmp = new Client()
    await tmp.call('POST', '/api/auth/login', { email: 'sam@test.com', password: 'secret1' })
    assert.equal((await tmp.call('GET', '/api/auth/me')).data.user.email, 'sam@test.com')
    await tmp.call('POST', '/api/auth/logout')
    assert.equal((await tmp.call('GET', '/api/auth/me')).data.user, null)
  })
  it('only the owner changes roles; promoted admin can manage the catalog', async () => {
    const users = (await owner.call('GET', '/api/users')).data
    const ann = users.find((u) => u.email === 'ann@test.com')
    assert.equal((await shopper.call('GET', '/api/users')).status, 403)
    assert.equal((await guest.call('GET', '/api/users')).status, 401)
    assert.equal((await shopper.call('PATCH', `/api/users/${ann.id}/role`, { role: 'owner' })).status, 403)
    assert.equal((await owner.call('PATCH', `/api/users/${ann.id}/role`, { role: 'superuser' })).status, 400)
    assert.equal((await owner.call('PATCH', `/api/users/${ann.id}/role`, { role: 'admin' })).data.role, 'admin')
    const me = users.find((u) => u.email === 'owner@test.com')
    assert.equal((await owner.call('PATCH', `/api/users/${me.id}/role`, { role: 'user' })).status, 403)
    assert.equal((await admin.call('PATCH', `/api/users/${ann.id}/role`, { role: 'user' })).status, 403)
    assert.equal((await admin.call('GET', '/api/users')).status, 200)
  })
})

describe('catalog', () => {
  it('blocks writes for non-staff, allows staff', async () => {
    assert.equal((await shopper.call('POST', '/api/categories', { name: { en: 'X' } })).status, 403)
    assert.equal((await guest.call('POST', '/api/categories', { name: { en: 'X' } })).status, 401)
    cat = (await admin.call('POST', '/api/categories', { name: { en: 'Scarves', ar: 'أوشحة' } })).data
    assert.equal(cat.name.ar, 'أوشحة')
    assert.equal((await admin.call('POST', '/api/categories', { name: { en: '' } })).data.error, 'err.name')
  })
  it('uploads a real image, refuses fake/svg images, serves it publicly', async () => {
    const ok = await admin.call('POST', '/api/uploads', { file: b64(PNG), thumb: b64(PNG) })
    assert.equal(ok.status, 201)
    assert.match(ok.data.url, /^\/api\/images\/[0-9a-f]{24}$/)
    const img = await guest.call('GET', ok.data.url)
    assert.equal(img.status, 200)
    assert.equal(img.headers.get('content-type'), 'image/png')
    assert.match(img.headers.get('cache-control'), /immutable/)
    assert.equal((await admin.call('POST', '/api/uploads', { file: b64(Buffer.from('<svg onload=alert(1)></svg>')) })).data.error, 'err.image')
    assert.equal((await admin.call('POST', '/api/uploads', { file: 'not base64!!' })).data.error, 'err.image')
    assert.equal((await admin.call('POST', '/api/uploads', { file: b64(PNG), thumb: b64(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(30)])) })).data.error, 'err.image') // thumb type differs
    const big = await admin.call('POST', '/api/uploads', { file: b64(Buffer.concat([PNG, Buffer.alloc(3.2 * 1024 * 1024)])) })
    assert.equal(big.status, 413)
    assert.equal(big.data.error, 'err.imageSize')
    assert.equal((await shopper.call('POST', '/api/uploads', { file: b64(PNG) })).status, 403)
    assert.equal((await guest.call('POST', '/api/uploads', { file: b64(PNG) })).status, 401)
    // small copy + CDN friendly headers (also readable from other sites/e-mails)
    assert.equal(img.headers.get('cross-origin-resource-policy'), 'cross-origin')
    assert.match(img.headers.get('cache-control'), /s-maxage=31536000/)
    assert.equal((await guest.call('GET', `${ok.data.url}?size=small`)).status, 200)
    // photo on a category
    cat = (await admin.call('PUT', `/api/categories/${cat.id}`, { name: cat.name, image: ok.data.url })).data
    assert.equal(cat.image, ok.data.url)
    assert.equal((await admin.call('PUT', `/api/categories/${cat.id}`, { name: cat.name, image: 'https://evil.example/x.png' })).data.error, 'err.image')
  })
  it('validates and saves products (photo, prices, stock)', async () => {
    const photo = (await admin.call('POST', '/api/uploads', { file: b64(PNG) })).data.url
    const body = { name: { en: 'Silk Scarf', ar: 'وشاح حرير' }, description: { en: 'Soft', ar: 'ناعم' }, categoryId: cat.id, price: 300, oldPrice: 400, stock: 3, available: true, image: photo }
    assert.equal((await admin.call('POST', '/api/products', { ...body, oldPrice: 100 })).data.error, 'err.oldPrice')
    assert.equal((await admin.call('POST', '/api/products', { ...body, stock: 1.5 })).data.error, 'err.number')
    assert.equal((await admin.call('POST', '/api/products', { ...body, categoryId: '000000000000000000000000' })).data.error, 'err.category')
    assert.equal((await shopper.call('POST', '/api/products', body)).status, 403)
    const r = await admin.call('POST', '/api/products', body)
    assert.equal(r.status, 201)
    product = r.data
    assert.equal(product.image, photo)
    assert.equal(product.categoryId, cat.id)
    assert.ok((await guest.call('GET', '/api/products')).data.some((p) => p.id === product.id))
    assert.equal((await guest.call('GET', `/api/products/${product.id}`)).data.name.en, 'Silk Scarf')
    assert.equal((await guest.call('GET', '/api/products/not-an-id')).status, 404)
  })
  it('replacing a photo deletes the old image', async () => {
    const old = product.image
    const fresh = (await admin.call('POST', '/api/uploads', { file: b64(PNG) })).data.url
    const r = await admin.call('PUT', `/api/products/${product.id}`, { ...product, categoryId: product.categoryId, image: fresh })
    assert.equal(r.data.image, fresh)
    assert.equal((await guest.call('GET', old)).status, 404)
    product = r.data
  })
  it('does not delete a category that still has products', async () => {
    assert.equal((await admin.call('DELETE', `/api/categories/${cat.id}`)).data.error, 'c.hasProducts')
  })
})

describe('orders', () => {
  const customer = { name: 'Sam', phone: '01000000000', city: 'Cairo', address: '12 Tahrir St', notes: '' }
  it('needs sign in, validates input, ignores prices sent by the browser', async () => {
    assert.equal((await guest.call('POST', '/api/orders', { items: [{ productId: product.id, qty: 1 }], customer })).status, 401)
    assert.equal((await shopper.call('POST', '/api/orders', { items: [], customer })).data.error, 'cart.empty')
    assert.equal((await shopper.call('POST', '/api/orders', { items: [{ productId: product.id, qty: 1 }], customer: { ...customer, phone: '' } })).data.error, 'err.invalid')
    outbox.length = 0
    const r = await shopper.call('POST', '/api/orders', { items: [{ productId: product.id, qty: 2, price: 1 }], customer, total: 1, lang: 'ar' })
    assert.equal(r.status, 201)
    assert.equal(r.data.emailSent, true)
    order = r.data.order
    assert.equal(order.total, 600)
    assert.equal(order.number, 'Z2A-1001')
    assert.equal(order.status, 'pending')
    assert.equal((await guest.call('GET', `/api/products/${product.id}`)).data.stock, 1)
  })
  it('never oversells', async () => {
    const r = await shopper.call('POST', '/api/orders', { items: [{ productId: product.id, qty: 2 }], customer })
    assert.equal(r.status, 409)
    assert.equal(r.data.error, 'err.stock')
    assert.equal((await guest.call('GET', `/api/products/${product.id}`)).data.stock, 1)
  })
  it('two buyers racing for the last item: exactly one wins', async () => {
    const results = await Promise.all([
      shopper.call('POST', '/api/orders', { items: [{ productId: product.id, qty: 1 }], customer }),
      owner.call('POST', '/api/orders', { items: [{ productId: product.id, qty: 1 }], customer }),
    ])
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
    assert.equal((await guest.call('GET', `/api/products/${product.id}`)).data.stock, 0)
  })
  it('users see only their orders; staff see all', async () => {
    const mine = (await shopper.call('GET', '/api/orders/mine')).data
    assert.ok(mine.length >= 1 && mine.every((o) => o.userId === mine[0].userId))
    assert.equal((await shopper.call('GET', '/api/orders')).status, 403)
    assert.ok((await admin.call('GET', '/api/orders')).data.length >= 2)
  })
  it('status changes; cancelling returns stock once and locks the order', async () => {
    assert.equal((await shopper.call('PATCH', `/api/orders/${order.id}/status`, { status: 'shipped' })).status, 403)
    assert.equal((await admin.call('PATCH', `/api/orders/${order.id}/status`, { status: 'nonsense' })).status, 400)
    assert.equal((await admin.call('PATCH', `/api/orders/${order.id}/status`, { status: 'confirmed' })).data.status, 'confirmed')
    assert.equal((await admin.call('PATCH', `/api/orders/${order.id}/status`, { status: 'cancelled' })).data.status, 'cancelled')
    assert.equal((await guest.call('GET', `/api/products/${product.id}`)).data.stock, 2)
    const again = await admin.call('PATCH', `/api/orders/${order.id}/status`, { status: 'cancelled' })
    assert.equal(again.status, 409)
    assert.equal((await guest.call('GET', `/api/products/${product.id}`)).data.stock, 2)
    assert.equal((await admin.call('PATCH', `/api/orders/${order.id}/status`, { status: 'pending' })).data.error, 'err.locked')
  })
})

describe('order e-mails', () => {
  it('the customer (in their language) and the store both get an e-mail, with the right details', async () => {
    const mine = outbox.filter((m) => m.subject.includes('Z2A-1001')) // (later orders also send e-mails)
    assert.equal(mine.length, 2)
    const toCustomer = mine.find((m) => m.to[0].address === 'sam@test.com')
    const toStore = mine.find((m) => m.to[0].address === 'store@z2a.test')
    assert.ok(toCustomer && toStore)
    assert.match(toCustomer.subject, /Z2A-1001/)
    assert.match(toCustomer.subject, /طلبك/)               // Arabic because the customer used the Arabic site
    assert.match(toCustomer.html, /dir="rtl"/)
    assert.match(toCustomer.html, /وشاح حرير/)              // Arabic product name
    assert.match(toCustomer.html, /https:\/\/shop\.example\/orders/)
    assert.match(toStore.subject, /New order Z2A-1001/)      // store language defaults to English
    assert.match(toStore.html, /12 Tahrir St/)
    assert.match(toStore.html, /01000000000/)
    assert.match(toStore.html, /sam@test\.com/)
    assert.equal(toStore.replyTo[0].address, 'sam@test.com')
    assert.match(toStore.html, /shop\.example\/admin/)
    assert.match(toStore.html, /\/api\/images\/[0-9a-f]{24}\?size=small/) // product photo inside the e-mail
  })
  it('customer text is escaped in e-mails (no HTML / header injection)', async () => {
    outbox.length = 0
    const evil = { name: 'Sam <script>alert(1)</script>', phone: '01000000000', city: 'Cairo', address: '<img src=x onerror=alert(1)> Street', notes: 'line1\nBcc: attacker@evil.test' }
    const r = await shopper.call('POST', '/api/orders', { items: [{ productId: (await guest.call('GET', '/api/products')).data.find((p) => p.stock > 0).id, qty: 1 }], customer: evil })
    assert.equal(r.status, 201)
    const html = outbox.map((m) => m.html).join('')
    assert.ok(!html.includes('<script>alert(1)'))
    assert.ok(!html.includes('<img src=x'))
    assert.match(html, /&lt;script&gt;/)
    assert.ok(outbox.every((m) => !/attacker@evil\.test/.test(JSON.stringify(m.to))))
  })
  it('admin sees the e-mail status and can resend; customers never see it', async () => {
    const list = (await admin.call('GET', '/api/orders')).data
    assert.equal(list.find((o) => o.id === order.id).mail.customer, 'sent')
    assert.equal(list.find((o) => o.id === order.id).mail.store, 'sent')
    assert.equal((await shopper.call('GET', '/api/orders/mine')).data[0].mail, undefined)
    outbox.length = 0
    const again = await admin.call('POST', `/api/orders/${order.id}/resend-email`, { to: 'store' })
    assert.equal(again.status, 200)
    assert.equal(outbox.length, 1)
    assert.equal(outbox[0].to[0].address, 'store@z2a.test')
    assert.equal((await shopper.call('POST', `/api/orders/${order.id}/resend-email`, {})).status, 403)
  })
  it('contact form: validates, e-mails the store with reply-to, ignores bots', async () => {
    outbox.length = 0
    assert.equal((await guest.call('POST', '/api/contact', { name: 'Lina', email: 'bad', message: 'hello there' })).status, 400)
    const ok = await guest.call('POST', '/api/contact', { name: 'Lina <b>', email: 'lina@test.com', message: 'Do you ship to Alexandria?' })
    assert.equal(ok.status, 200)
    assert.equal(outbox.length, 1)
    assert.equal(outbox[0].to[0].address, 'store@z2a.test')
    assert.equal(outbox[0].replyTo[0].address, 'lina@test.com')
    assert.match(outbox[0].html, /Do you ship to Alexandria\?/)
    assert.match(outbox[0].html, /&lt;b&gt;/)
    outbox.length = 0
    assert.equal((await guest.call('POST', '/api/contact', { name: 'bot', email: 'b@b.com', message: 'spam spam', website: 'http://spam' })).status, 200)
    assert.equal(outbox.length, 0)
  })
})

describe('owner tools & security', () => {
  it('rejects cross-site write requests', async () => {
    const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' })
    assert.equal(res.status, 403)
  })
  it('sets httpOnly cookies and security headers', async () => {
    const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'sam@test.com', password: 'secret1' }) })
    assert.match(res.headers.get('set-cookie'), /HttpOnly/i)
    assert.match(res.headers.get('set-cookie'), /SameSite=Lax/i)
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(res.headers.get('x-powered-by'), null)
  })
  it('owner can reset demo data and delete users; admin cannot', async () => {
    assert.equal((await admin.call('POST', '/api/admin/reset-demo')).status, 403)
    assert.equal((await owner.call('POST', '/api/admin/reset-demo')).status, 200)
    assert.equal((await guest.call('GET', '/api/categories')).data.length, 6)
    assert.equal((await guest.call('GET', '/api/products')).data.length, 8)
    const sam = (await owner.call('GET', '/api/users')).data.find((u) => u.email === 'sam@test.com')
    assert.equal((await admin.call('DELETE', `/api/users/${sam.id}`)).status, 403)
    assert.equal((await owner.call('DELETE', `/api/users/${sam.id}`)).status, 200)
    assert.equal((await shopper.call('GET', '/api/auth/me')).data.user, null)
  })
  it('health endpoint', async () => {
    assert.deepEqual((await guest.call('GET', '/api/health')).data, { ok: true, db: true })
  })
})
