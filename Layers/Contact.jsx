import { useState } from 'react'
import { useApp } from '../src/AppContext.js'
import { useStore } from '../src/StoreContext.js'
import { contactInfo } from '../src/data.js'
import Icon from './Icons.jsx'

export default function Contact() {
  const { t, lang } = useApp()
  const { sendContact } = useStore()
  const [state, setState] = useState({ busy: false, ok: false, error: '' })

  // The message is e-mailed to the store (server/routes/contact.js).
  const submit = async (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    setState({ busy: true, ok: false, error: '' })
    const r = await sendContact({ name: f.get('name'), email: f.get('email'), message: f.get('message'), website: f.get('website'), lang })
    if (r.ok) {
      form.reset()
      setState({ busy: false, ok: true, error: '' })
    } else {
      setState({ busy: false, ok: false, error: r.error === 'err.mailOff' ? t('contact.unavailable') : t(r.error) })
    }
  }

  return (
    <section id="contact" className="section section--alt">
      <div className="container contact">
        <div className="contact__info">
          <h2>{t('contact.title')}</h2>
          <p>{t('contact.subtitle')}</p>
          <ul className="contact__list">
            <li><Icon name="phone" /><span><b>{t('contact.phone')}</b><bdi dir="ltr">{contactInfo.phone}</bdi></span></li>
            <li><Icon name="mail" /><span><b>{t('contact.mail')}</b><bdi dir="ltr">{contactInfo.email}</bdi></span></li>
            <li><Icon name="pin" /><span><b>{t('contact.address')}</b>{t('contact.addressValue')}</span></li>
          </ul>
        </div>

        <form className="card form contact__form" onSubmit={submit}>
          <label>
            {t('contact.name')}
            <input name="name" type="text" required maxLength={100} autoComplete="name" />
          </label>
          <label>
            {t('contact.email')}
            <input name="email" type="email" required autoComplete="email" dir="ltr" />
          </label>
          <label>
            {t('contact.message')}
            <textarea name="message" rows="4" required minLength={3} maxLength={3000} />
          </label>
          {/* hidden field: real visitors never see it, spam bots fill it */}
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hp-field" />
          {state.error && <p className="form__error" role="alert">{state.error}</p>}
          <button className="btn btn--primary" type="submit" disabled={state.busy}>{state.busy ? '…' : t('contact.send')}</button>
          {state.ok && <p className="form__ok" role="status">{t('contact.thanks')}</p>}
        </form>
      </div>
    </section>
  )
}
