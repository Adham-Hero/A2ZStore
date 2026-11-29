import { useState } from 'react'
import { useApp } from '../../src/AppContext.js'
import { useStore } from '../../src/StoreContext.js'
import { MAX_SOURCE_BYTES } from '../../src/photo.js'
import Photo from '../Photo.jsx'
import ImageCropper from './ImageCropper.jsx'

// Photo picker for products and categories:
//   choose a file -> crop / zoom / rotate -> upload -> the saved photo is shown from the server (what customers will get).
export default function ImageField({ label, value, onChange }) {
  const { t, notify } = useApp()
  const { uploadImage } = useStore()
  const [file, setFile] = useState(null)       // file being cropped
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(null) // cropped photo that failed to upload (for "Try again")
  const [error, setError] = useState('')
  const [broken, setBroken] = useState(false)  // the saved photo could not be loaded back

  const pick = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return notify(t('err.image'), 'error')
    if (f.size > MAX_SOURCE_BYTES) return notify(t('err.imageBig'), 'error')
    setError('')
    setFile(f)
  }

  const upload = async (blobs) => {
    setBusy(true)
    setError('')
    const r = await uploadImage(blobs.large, blobs.small)
    setBusy(false)
    if (r.ok) {
      setPending(null)
      setBroken(false)
      onChange(r.url)
    } else {
      setPending(blobs)
      setError(t(r.error))
    }
  }

  return (
    <div className="photo">
      <div className="photo__preview">
        <Photo key={value} src={value} alt="" onBroken={() => setBroken(true)} />
      </div>
      <div className="photo__side">
        <b>{label}</b>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={busy} />
        <small>{busy ? t('common.uploading') : t('p.photoHint')}</small>
        {error && (
          <span className="form__error" role="alert">
            {error}{' '}
            {pending && <button type="button" className="link-btn" onClick={() => upload(pending)}>{t('crop.retry')}</button>}
          </span>
        )}
        {broken && value && <span className="form__error" role="alert">{t('crop.broken')}</span>}
        {value && <button type="button" className="link-btn" onClick={() => { setBroken(false); onChange('') }}>{t('p.removePhoto')}</button>}
      </div>

      {file && (
        <ImageCropper
          file={file}
          onCancel={() => setFile(null)}
          onError={() => { setFile(null); notify(t('err.image'), 'error') }}
          onDone={(blobs) => { setFile(null); upload(blobs) }}
        />
      )}
    </div>
  )
}
