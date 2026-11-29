import { useEffect, useRef } from 'react'
import { useApp } from '../src/AppContext.js'
import { useStore } from '../src/StoreContext.js'
import Icon from './Icons.jsx'
import CategoryCard from './CategoryCard.jsx'

const GAP = 16
const SPEED = 0.04      // auto glide: px per millisecond (about 40px per second)
const GLIDE_MS = 520    // duration of one arrow-button move

const ease = (t) => 1 - Math.pow(1 - t, 3) // easeOutCubic

// Home slider.
//  * glides by itself in a seamless loop (the list is repeated),
//  * pauses while you hover / touch / use the keyboard,
//  * arrow buttons move exactly one card, and you can still drag / scroll with the mouse or finger.
//
// One animation loop owns the scroll position (`pos` = distance from the start, always positive):
// the buttons only ask the loop for a "glide", so nothing fights over `scrollLeft`.
export default function Categories() {
  const { t, lang } = useApp()
  const { categories } = useStore()
  const track = useRef(null)
  const paused = useRef(false)
  const resumeTimer = useRef(0)
  const glide = useRef(null) // { from, to, start } while an arrow-button move is running
  const dir = lang === 'ar' ? -1 : 1 // scrollLeft is negative in RTL pages
  const n = categories.length
  // enough copies of the list so the loop never shows an empty gap (cards are at least ~216px wide)
  const copies = Math.max(3, Math.ceil((2 * 1200) / (Math.max(n, 1) * 216)) + 1)

  useEffect(() => {
    const el = track.current
    if (!el || n === 0) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const setWidth = () => el.scrollWidth / copies
    let pos = setWidth() // start inside the middle copy so we can also go backwards
    let written = pos
    el.scrollLeft = dir * pos
    let last = performance.now()
    let raf = 0

    const tick = (now) => {
      const dt = Math.min(now - last, 64)
      last = now
      const w = setWidth()
      if (w > 0) {
        // the user dragged / scrolled / used the wheel: adopt that position and stop any glide
        const actual = Math.abs(el.scrollLeft)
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
        // keep the position inside the middle copy: the jump to an identical copy is invisible
        if (pos >= 2 * w) { pos -= w; if (g) { g.from -= w; g.to -= w } }
        else if (pos < w) { pos += w; if (g) { g.from += w; g.to += w } }
        // write only when we moved ourselves (never while the user is dragging)
        if (g || (!paused.current && !reduce) || Math.abs(pos - actual) > 2) {
          el.scrollLeft = dir * pos
          written = Math.abs(el.scrollLeft)
        } else {
          written = actual
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [n, copies, dir])

  const pause = () => {
    clearTimeout(resumeTimer.current)
    paused.current = true
  }
  const resume = (delay = 0) => {
    clearTimeout(resumeTimer.current)
    resumeTimer.current = setTimeout(() => { paused.current = false }, delay)
  }

  // step = +1 (next) or -1 (previous): move exactly one card
  const slide = (step) => {
    const el = track.current
    if (!el) return
    pause()
    const card = el.querySelector('.cat-card')
    const distance = (card?.offsetWidth ?? 240) + GAP
    const from = Math.abs(el.scrollLeft)
    glide.current = { from, to: from + step * distance, start: performance.now() }
    resume(2500) // keep still for a moment, then continue gliding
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
