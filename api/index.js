// Vercel Function: the whole Express API runs here (see vercel.json for the /api rewrite).
// Locally and on normal Node hosting the same app is started by server/index.js instead.
import { createApp } from '../server/app.js'
import { config } from '../server/config.js'
import { connectDb } from '../server/db.js'
import { seedDemo } from '../server/seed.js'

let app
let seeding

export default async function handler(req, res) {
  try {
    await connectDb() // connects once, then reuses the connection while this function instance is warm
    if (config.seedDemo) {
      seeding ??= seedDemo().catch((err) => {
        seeding = undefined
        throw err
      })
      await seeding
    }
    app ??= createApp()
  } catch (err) {
    console.error('[vercel] API startup failed:', err?.message || err)
    res.statusCode = 503
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ error: 'err.server' }))
  }
  return app(req, res)
}
