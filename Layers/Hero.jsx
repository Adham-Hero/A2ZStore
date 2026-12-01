import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../src/AppContext.js'
import { useStore } from '../src/StoreContext.js'
import Icon from './Icons.jsx'
import Logo from './Logo.jsx'
import Categories from './Categories.jsx'
import Offers from './Offers.jsx'
import About from './About.jsx'
// import Contact from './Contact.jsx'

// ---- Background video -------------------------------------------------------------------------
// Put your video at  public/Video/hero.mp4  (H.264, muted, 10-20 s loop, 1080p, ideally under 8 MB).
// If the file is missing (or the visitor uses data-saver / "reduce motion") the animated gradient is shown instead.
const HERO_VIDEO = `${import.meta.env.BASE_URL}Video/hero.mp4`

function HeroBackground() {
  const video = useRef(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [skip] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || Boolean(navigator.connection?.saveData),
  )

  // pause the video while the hero is off screen (saves battery and data)
  useEffect(() => {
    const el = video.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.play().catch(() => {})
      else el.pause()
    })
    io.observe(el)
    return () => io.disconnect()
  }, [skip, failed])

  return (
    <div className="hero__bg" aria-hidden="true">
      <div className="hero__fallback" />
      {!skip && !failed && (
        <video
          ref={video}
          className={`hero__video ${ready ? 'is-ready' : ''}`}
          autoPlay muted loop playsInline preload="auto" disablePictureInPicture
          onLoadedData={() => setReady(true)}
          onError={() => setFailed(true)}
        >
          <source src={HERO_VIDEO} type="video/mp4" onError={() => setFailed(true)} />
        </video>
      )}
      <div className="hero__veil" />
    </div>
  )
}

// Home page: video hero with a frosted-glass panel (logo + slogan), categories slider, offers, about, contact.
const Hero = () => {
  const { t } = useApp()
  const { user } = useStore()

  return (
    <>
      <section id="home" className="hero">
        <HeroBackground />
        <div className="hero__glass">
          <Logo height={90} />
          <span className="hero__rule" aria-hidden="true" />
          <h1 className="hero__slogan">
            {t('tagline').split(' · ').map((line) => <span key={line}>{line}</span>)}
          </h1>
          <p className="hero__sub">{t('hero.subtitle')}</p>
          <div className="hero__actions">
            <Link to="/shop" className="btn btn--primary">{t('hero.shop')}</Link>
            {!user && <Link to="/login" className="btn btn--outline">{t('nav.signin')}</Link>}
          </div>
        </div>
        <a href="#categories" className="hero__scroll" aria-label={t('hero.scroll')}><Icon name="chevron" /></a>
      </section>

      <Categories />
      <Offers />
      <About />
      {/* <Contact /> */}
    </>
  )
}

export default Hero
