import { useEffect, useRef } from 'react'
import { useApp } from '../src/AppContext.js'
import { useStore } from '../src/StoreContext.js'
import Icon from './Icons.jsx'
import CategoryCard from './CategoryCard.jsx'

const GAP = 16
const SPEED = 0.04      // auto glide: px per millisecond (about 40px per second)
const GLIDE_MS = 520    // duration of one arrow-button move

const ease = (t) => 1 - Math.pow(1 - t, 3) // easeOutCubic

// RTL scrollLeft behaves differently between browser engines. Detect its model
// once so the carousel uses one consistent, positive position internally.
function detectRtlScrollType() {
  const outer = document.createElement('div')
  const inner = document.createElement('div')
  outer.dir = 'rtl'
  outer.style.cssText = 'position:absolute;top:-9999px;width:4px;height:1px;overflow:scroll;'
  inner.style.cssText = 'width:8px;height:1px;'
  outer.appendChild(inner)
  document.body.appendChild(outer)

  let type
  if (outer.scrollLeft > 0) {
    type = 'default'
  } else {
    outer.scrollLeft = 1
    type = outer.scrollLeft === 0 ? 'negative' : 'reverse'
  }

  outer.remove()
  return type
}

function readPosition(el, rtl, rtlType) {
  if (!rtl) return el.scrollLeft
  const max = Math.max(0, el.scrollWidth - el.clientWidth)
  if (rtlType === 'negative') return -el.scrollLeft
  if (rtlType === 'default') return max - el.scrollLeft
  return el.scrollLeft // reverse
}

function writePosition(el, position, rtl, rtlType) {
  if (!rtl) {
    el.scrollLeft = position
    return
  }
  const max = Math.max(0, el.scrollWidth - el.clientWidth)
  if (rtlType === 'negative') el.scrollLeft = -position
  else if (rtlType === 'default') el.scrollLeft = max - position
  else el.scrollLeft = position // reverse
}

// Home slider: one animation loop owns the scroll position. The carousel can
// still be dragged/touched, and the infinite loop remains stable in RTL/LTR.
export default function Categories() {
  const { t, lang } = useApp()
  const { categories } = useStore()
  const track = useRef(null)
  const paused = useRef(false)
  const resumeTimer = useRef(0)
  const glide = useRef(null)
  const rtlTypeRef = useRef('ltr')
  const rtl = lang === 'ar'
  const n = categories.length
  const copies = Math.max(3, Math.ceil((2 * 1200) / (Math.max(n, 1) * 216)) + 1)

  useEffect(() => {
    const el = track.current
    if (!el || n === 0) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rtlType = rtl ? detectRtlScrollType() : 'ltr'
    rtlTypeRef.current = rtlType
    const setWidth = () => el.scrollWidth / copies
    let pos = setWidth()
    let written = pos
    writePosition(el, pos, rtl, rtlType)

    let last = performance.now()
    let raf = 0

    const tick = (now) => {
      const dt = Math.min(now - last, 64)
      last = now
      const w = setWidth()

      if (w > 0) {
        const actual = readPosition(el, rtl, rtlType)
        if (Math.abs(actual - written) > 2) {
          pos = actual
          glide.current = null
        }

        const g = glide.current
        if (g) {
          const k = Math.min((now - g.start) / GLIDE_MS, 1)
          pos = g.from + (g.to - g.from) * ease(k)
          if (k >= 1) glide.current = null
        } else if (!paused.current && !reduce) {
          pos += SPEED * dt
        }

        if (pos >= 2 * w) {
          pos -= w
          if (g) { g.from -= w; g.to -= w }
        } else if (pos < w) {
          pos += w
          if (g) { g.from += w; g.to += w }
        }

        if (g || (!paused.current && !reduce) || Math.abs(pos - actual) > 2) {
          writePosition(el, pos, rtl, rtlType)
          written = readPosition(el, rtl, rtlType)
        } else {
          written = actual
        }
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [n, copies, rtl])

  const pause = () => {
    clearTimeout(resumeTimer.current)
    paused.current = true
  }

  const resume = (delay = 0) => {
    clearTimeout(resumeTimer.current)
    resumeTimer.current = setTimeout(() => { paused.current = false }, delay)
  }

  const slide = (step) => {
    const el = track.current
    if (!el) return
    pause()
    const card = el.querySelector('.cat-card')
    const distance = (card?.offsetWidth ?? 240) + GAP
    const from = readPosition(el, rtl, rtlTypeRef.current)
    glide.current = { from, to: from + step * distance, start: performance.now() }
    resume(2500)
  }

  if (n === 0) return null

  return (
    <section id="categories" className="section">
      <div className="container">
        <div className="section__head">
          <div>
            <h2>{t('cat.title')}</h2>
            <p>{t('cat.subtitle')}</p>
          </div>
          <div className="slider-controls">
            <button type="button" className="icon-btn icon-btn--ring" onClick={() => slide(-1)} aria-label={t('cat.prev')}>
              <span className="chev chev--prev"><Icon name="chevron" /></span>
            </button>
            <button type="button" className="icon-btn icon-btn--ring" onClick={() => slide(1)} aria-label={t('cat.next')}>
              <span className="chev chev--next"><Icon name="chevron" /></span>
            </button>
          </div>
        </div>

        <div
          className="slider slider--auto"
          ref={track}
          onPointerEnter={pause}
          onPointerLeave={() => resume(400)}
          onTouchStart={pause}
          onTouchEnd={() => resume(2500)}
          onFocus={pause}
          onBlur={() => resume(400)}
        >
          {Array.from({ length: copies }, (_, k) =>
            categories.map((c) => <CategoryCard key={`${k}-${c.id}`} category={c} hidden={k !== 1} />),
          )}
        </div>
      </div>
    </section>
  )
}
