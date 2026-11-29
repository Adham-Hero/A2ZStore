import { useState } from 'react'
import Logo from './Logo.jsx'

const isOurs = (src) => typeof src === 'string' && src.startsWith('/api/images/')

// One place for every picture on the site (products, categories, thumbnails).
//  * Always the same 4:5 shape (see src/photo.js), so it looks the same on every device and is never cut.
//  * Phones get the small copy, bigger screens the large one (srcset).
//  * No photo, or a photo that fails to load -> the Z2A logo on a branded background (never a broken-image icon).
export default function Photo({ src, alt = '', className = '', sizes = '(max-width: 640px) 46vw, 280px', thumb = false, priority = false, onBroken }) {
  return (
    <div className={`photo-box ${className}`}>
      <PhotoImage key={src || 'none'} src={src} alt={alt} sizes={sizes} thumb={thumb} priority={priority} onBroken={onBroken} />
    </div>
  )
}

function PhotoImage({ src, alt, sizes, thumb, priority, onBroken }) {
  const [broken, setBroken] = useState(false)
  if (!src || broken) {
    return <span className="photo-box__ph" aria-hidden="true"><Logo height={20} /></span>
  }
  const ours = isOurs(src)
  return (
    <img
      src={ours && thumb ? `${src}?size=small` : src}
      srcSet={ours && !thumb ? `${src}?size=small 480w, ${src} 1000w` : undefined}
      sizes={ours && !thumb ? sizes : undefined}
      alt={alt}
      width="800"
      height="1000"
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      onError={() => {
        setBroken(true)
        onBroken?.()
      }}
    />
  )
}
