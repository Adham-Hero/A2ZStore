import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../../src/AppContext.js'
import { PHOTO_LARGE, PHOTO_SMALL } from '../../src/photo.js'

const MAX_ZOOM = 4
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
const WORK_MAX = 2400 // the cropper works on a copy of at most 2400px (2x the final size): fast even for 12-48 MP phone photos

// File -> small working copy (data URL). Also applies the photo's EXIF rotation and puts transparent PNGs on white.
async function prepare(file) {
  if (typeof createImageBitmap !== 'function') throw new Error('no createImageBitmap')
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, WORK_MAX / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * s))
  canvas.height = Math.max(1, Math.round(bmp.height * s))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close?.()
  return canvas.toDataURL('image/jpeg', 0.92)
}

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(new Error('read failed'))
  reader.readAsDataURL(file)
})

const toBlob = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))

// Crop / zoom / rotate a photo to the store's photo shape (4:5) BEFORE it is uploaded.
//  * drag to move, mouse wheel / pinch / slider to zoom, buttons to rotate
//  * "Fill the frame" crops the edges, "Fit whole photo" keeps the entire picture (blurred copy behind it)
//  * what you see in the frame is exactly what customers will see, on every device.
export default function ImageCropper({ file, onCancel, onDone, onError }) {
  const { t } = useApp()
  const frameEl = useRef(null)
  const imgEl = useRef(null)
  const pointers = useRef(new Map())
  const pinch = useRef(0)
  const [src, setSrc] = useState('')
  const [nat, setNat] = useState(null)        // natural size of the photo
  const [frame, setFrame] = useState({ w: 0, h: 0 })
  const [rot, setRot] = useState(0)           // quarter turns
  const [zoom, setZoom] = useState(1)         // 1 = fill the frame
  const [off, setOff] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const errorRef = useRef(onError)
  useEffect(() => {
    errorRef.current = onError
  })

  // prepare the chosen file (shrink to a working copy; fall back to the plain file if the browser cannot)
  useEffect(() => {
    let alive = true
    prepare(file)
      .catch(() => readAsDataUrl(file))
      .then((data) => alive && setSrc(data))
      .catch(() => alive && errorRef.current?.())
    return () => { alive = false }
  }, [file])

  // measure the frame (it is responsive, always 4:5)
  useEffect(() => {
    const el = frameEl.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setFrame({ w: entry.contentRect.width, h: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // mouse wheel zoom (needs a non-passive listener)
  useEffect(() => {
    const el = frameEl.current
    if (!el) return
    const onWheel = (e) => {
      e.preventDefault()
      setZoom((z) => z * Math.exp(-e.deltaY * 0.002))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Escape closes
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const ready = Boolean(nat) && frame.w > 0
  const turned = rot % 2 === 1
  const ew = nat ? (turned ? nat.h : nat.w) : 1
  const eh = nat ? (turned ? nat.w : nat.h) : 1
  const cover = ready ? Math.max(frame.w / ew, frame.h / eh) : 1
  const contain = ready ? Math.min(frame.w / ew, frame.h / eh) : 1
  const minZoom = contain / cover
  const z = clamp(zoom, minZoom, MAX_ZOOM)
  const scale = cover * z
  const limX = Math.max(0, (ew * scale - frame.w) / 2)
  const limY = Math.max(0, (eh * scale - frame.h) / 2)
  const pos = { x: clamp(off.x, -limX, limX), y: clamp(off.y, -limY, limY) }

  const zoomBy = (f) => setZoom((cur) => clamp(cur * f, minZoom, MAX_ZOOM))
  const rotate = (dir) => { setRot((r) => (r + dir + 4) % 4); setZoom(1); setOff({ x: 0, y: 0 }) }
  const reset = () => { setRot(0); setZoom(1); setOff({ x: 0, y: 0 }) }
  const fit = () => { setZoom(minZoom); setOff({ x: 0, y: 0 }) }
  const fill = () => { setZoom(1); setOff({ x: 0, y: 0 }) }

  const dist = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) pinch.current = dist()
  }
  const onPointerMove = (e) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX - prev.x
    const dy = e.clientY - prev.y
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) {
      setOff((o) => ({ x: clamp(o.x + dx, -limX, limX), y: clamp(o.y + dy, -limY, limY) }))
    } else if (pointers.current.size === 2) {
      const d = dist()
      if (pinch.current > 0) zoomBy(d / pinch.current)
      pinch.current = d
    }
  }
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId)
    pinch.current = 0
  }
  const onKeyDown = (e) => {
    const step = 14
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (moves[e.key]) {
      e.preventDefault()
      const [dx, dy] = moves[e.key]
      setOff((o) => ({ x: clamp(o.x + dx, -limX, limX), y: clamp(o.y + dy, -limY, limY) }))
    } else if (e.key === '+' || e.key === '=') zoomBy(1.1)
    else if (e.key === '-') zoomBy(0.9)
  }

  // draw exactly what the frame shows into a PHOTO_LARGE canvas, then make the small copy
  const apply = async () => {
    if (!ready || busy) return
    setBusy(true)
    try {
      const { w: W, h: H } = PHOTO_LARGE
      const k = W / frame.w
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#f3f0ea'
      ctx.fillRect(0, 0, W, H)
      ctx.imageSmoothingQuality = 'high'
      const img = imgEl.current
      if (scale < cover - 0.0005) {
        // the photo does not fill the frame: put a blurred copy of the same picture behind it
        ctx.save()
        if ('filter' in ctx) ctx.filter = 'blur(28px)'
        ctx.translate(W / 2, H / 2)
        ctx.rotate((rot * Math.PI) / 2)
        ctx.scale(cover * 1.1 * k, cover * 1.1 * k)
        ctx.drawImage(img, -nat.w / 2, -nat.h / 2)
        ctx.restore()
      }
      ctx.save()
      ctx.translate(W / 2 + pos.x * k, H / 2 + pos.y * k)
      ctx.rotate((rot * Math.PI) / 2)
      ctx.scale(scale * k, scale * k)
      ctx.drawImage(img, -nat.w / 2, -nat.h / 2)
      ctx.restore()

      let large = null
      for (const q of [0.86, 0.76, 0.64, 0.5]) {
        large = await toBlob(canvas, q)
        if (large && large.size <= 2.4 * 1024 * 1024) break // keep the upload small (Vercel limit ~4.5 MB)
      }
      const small = document.createElement('canvas')
      small.width = PHOTO_SMALL.w
      small.height = PHOTO_SMALL.h
      const sctx = small.getContext('2d')
      sctx.imageSmoothingQuality = 'high'
      sctx.drawImage(canvas, 0, 0, PHOTO_SMALL.w, PHOTO_SMALL.h)
      const thumb = await toBlob(small, 0.8)
      if (!large || !thumb) throw new Error('export failed')
      onDone({ large, small: thumb })
    } catch {
      setBusy(false)
      onError?.()
    }
  }

  const photoStyle = (s, shift) => ({
    width: nat?.w, height: nat?.h,
    transform: `translate(-50%, -50%) translate(${shift.x}px, ${shift.y}px) rotate(${rot * 90}deg) scale(${s})`,
  })

  return createPortal(
    <div className="cropper" role="dialog" aria-modal="true" aria-label={t('crop.title')}>
      <div className="cropper__box">
        <h3>{t('crop.title')}</h3>
        <p className="cropper__hint">{t('crop.hint')}</p>

        <div
          className={`cropper__frame ${ready ? '' : 'is-loading'}`}
          ref={frameEl}
          tabIndex={0}
          aria-label={t('crop.frame')}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        >
          {src && nat && ready && scale < cover - 0.0005 && (
            <img className="cropper__img cropper__img--bg" src={src} alt="" draggable={false} style={{ ...photoStyle(cover * 1.1, { x: 0, y: 0 }), filter: 'blur(18px)' }} />
          )}
          {src && (
            <img
              ref={imgEl}
              className="cropper__img"
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => onError?.()}
              style={nat ? photoStyle(scale, pos) : { visibility: 'hidden' }}
            />
          )}
          <span className="cropper__grid" aria-hidden="true" />
        </div>

        <div className="cropper__zoom">
          <button type="button" className="icon-btn icon-btn--ring" onClick={() => zoomBy(0.9)} aria-label={t('crop.zoomOut')}>−</button>
          <input
            type="range" min={minZoom} max={MAX_ZOOM} step="0.01" value={z}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label={t('crop.zoom')} disabled={!ready}
          />
          <button type="button" className="icon-btn icon-btn--ring" onClick={() => zoomBy(1.1)} aria-label={t('crop.zoomIn')}>+</button>
        </div>

        <div className="cropper__tools">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => rotate(-1)} disabled={!ready}>⟲ {t('crop.rotateL')}</button>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => rotate(1)} disabled={!ready}>⟳ {t('crop.rotateR')}</button>
          <button type="button" className="btn btn--outline btn--sm" onClick={fill} disabled={!ready}>{t('crop.fill')}</button>
          <button type="button" className="btn btn--outline btn--sm" onClick={fit} disabled={!ready || minZoom > 0.999}>{t('crop.fit')}</button>
          <button type="button" className="link-btn" onClick={reset}>{t('crop.reset')}</button>
        </div>

        <p className="cropper__note">{t('crop.ratio')}</p>
        <div className="row-gap cropper__actions">
          <button type="button" className="btn btn--primary" onClick={apply} disabled={!ready || busy}>{busy ? '…' : t('crop.use')}</button>
          <button type="button" className="btn btn--outline" onClick={onCancel}>{t('common.cancel')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
