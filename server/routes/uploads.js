import { Router } from 'express'
import mongoose from 'mongoose'
import { UPLOAD_MAX_BYTES } from '../config.js'
import { Image } from '../models/index.js'
import { requireStaff } from '../middleware/auth.js'
import { fail } from '../utils/validate.js'

export const uploads = Router()
export const images = Router()

// Never trust the browser's mime type: read the real file signature. (SVG is refused on purpose.)
function sniff(buf) {
  if (!buf || buf.length < 12) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  return null
}

// base64 text (or a data: URL) -> Buffer. Anything else is refused.
function decode(v) {
  if (typeof v !== 'string' || v.length === 0 || v.length > Math.ceil((UPLOAD_MAX_BYTES * 4) / 3) + 200) throw fail('err.imageSize', 413)
  const b64 = v.replace(/^data:[^,]*,/, '')
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw fail('err.image')
  const buf = Buffer.from(b64, 'base64')
  if (buf.length > UPLOAD_MAX_BYTES) throw fail('err.imageSize', 413)
  return buf
}

// Body (JSON): { file: <base64 photo>, thumb: <base64 small copy, optional, same type> }
// The browser crops/resizes first, so a typical photo is a few hundred KB.
uploads.post('/', requireStaff, async (req, res) => {
  const file = decode(req.body?.file)
  const thumb = req.body?.thumb ? decode(req.body.thumb) : undefined
  const contentType = sniff(file)
  if (!contentType) throw fail('err.image')
  if (thumb && sniff(thumb) !== contentType) throw fail('err.image')
  const doc = await Image.create({ data: file, thumb, contentType })
  res.status(201).json({ url: `/api/images/${doc._id}` })
})

// GET /api/images/:id           -> full size
// GET /api/images/:id?size=small -> small copy (falls back to the full size for older photos)
images.get('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !/^[0-9a-f]{24}$/i.test(req.params.id)) throw fail('err.notFound', 404)
  const doc = await Image.findById(req.params.id)
  if (!doc) throw fail('err.notFound', 404)
  const data = req.query.size === 'small' && doc.thumb ? doc.thumb : doc.data
  res.set({
    'Content-Type': doc.contentType,
    // The id never changes for a given photo, so it can be cached for a year by browsers AND by the CDN (s-maxage).
    'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    // helmet's default would block these images inside e-mails and other sites
    'Cross-Origin-Resource-Policy': 'cross-origin',
  })
  res.send(data)
})
