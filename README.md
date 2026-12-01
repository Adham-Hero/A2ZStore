# Z2A Store — React + Node.js + MongoDB

Bilingual (English / Arabic) online store: React website, Express API, MongoDB, admin dashboard with roles,
photos with a built-in cropper, video hero, order e-mails, ready for Vercel or any Node host.

## 1. Run it on your computer

Needs **Node.js 20+** and a **MongoDB** (Docker `docker compose up -d mongo`, a local install, or MongoDB Atlas).

```bash
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env   -> then edit .env
npm run dev                 # website http://localhost:5173  +  API on :5000
```
The first account you register becomes the **Owner** (or set `OWNER_EMAIL`). An empty database gets demo products on first start.

## 2. Put it online
* **Vercel (website + API in one project):** follow **`VERCEL_DEPLOY.md`**.
* **Any Node host / VPS / Docker:** `npm run build` then `npm start` (serves the site and the API on one port),
  or `docker compose up --build -d`. Set `NODE_ENV=production` and a strong `JWT_SECRET` (the server refuses to start without it).

## 3. E-mails (orders → store + customer)
When an order is placed the customer gets a confirmation (in the language they used on the site) and the store gets a
"new order" alert with the full details, the customer's phone/e-mail/address and a link to the dashboard.
Replying to the store's alert replies to the customer. The "Contact us" form also arrives in the store's inbox.

You need an SMTP account (any provider). Put these in `.env` / your host's Environment Variables:

| Variable | Example |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` · `smtp-relay.brevo.com` · `smtp.zoho.com` |
| `SMTP_PORT` | `465` (SSL) or `587` (STARTTLS) |
| `SMTP_USER` / `SMTP_PASS` | the mailbox login. **Gmail: use an App Password** (Google Account → Security → 2-Step Verification → App passwords) |
| `MAIL_FROM` | `Z2A Store <shop@your-domain.com>` |
| `STORE_EMAIL` | where alerts go (default `OWNER_EMAIL`) |
| `STORE_EMAIL_LANG` | `en` or `ar` (language of the store's alerts) |

* Gmail works for a start (about 500 mails/day). For a real shop use your own domain with Brevo/Zoho/SendGrid so mails don't land in spam.
* **An e-mail problem never loses an order.** The dashboard → Orders → Details shows *Customer: sent/failed* and *Store: sent/failed*, with the error and a **Send again** button.
* Without `SMTP_HOST` orders work normally, no mails are sent, and the dashboard says "not sent".

## 4. Photos (products and categories)
In the dashboard choose a photo → the **cropper** opens: drag to move, wheel / pinch / slider to zoom, rotate, **Fill the frame**
(crops the edges) or **Fit whole photo** (keeps everything, with a soft blurred copy behind it). The result is always the
store's **4:5** shape, so every card, page and thumbnail shows exactly the same picture on phones, tablets and PCs.
Two copies are stored (1000×1250 and 480×600) and phones automatically get the small one. If a photo ever fails to load, the
Z2A logo is shown instead of a broken-image icon. Open pages refresh their catalogue about every minute and when the visitor returns to the tab.

## 5. Homepage video
Put your video at **`public/Video/hero.mp4`** (MP4/H.264, muted, 10–20 s loop, 1080p, ideally < 8 MB — ffmpeg command in
`public/Video/PUT_HERO_VIDEO_HERE.txt`). The logo + slogan sit on a frosted-glass panel over it. Without the file (or with
data-saver / "reduce motion") a slow animated gradient is shown. The video pauses when it is off screen.

## 6. Environment variables
See `.env.example` (never put real secrets in that file — only in `.env` or your host's settings).
`MONGODB_URI` · `JWT_SECRET` · `OWNER_EMAIL` · `PUBLIC_URL` · `SMTP_*` · `MAIL_FROM` · `STORE_EMAIL` · `STORE_EMAIL_LANG` · `SEED_DEMO` · `COOKIE_SECURE` · `TRUST_PROXY`

## 7. Scripts
`npm run dev` · `npm run build` · `npm start` · `npm run seed` (`seed:force` replaces products/categories) ·
`npm test` (needs a MongoDB, uses databases named `z2a_test*`) · `npm run lint`

## 8. Layout
```
api/index.js       Vercel Function (the whole API)        vercel.json   rewrites + function settings
server/            Express + Mongoose  (routes/, models/, mail.js, emailTemplates.js, notify.js, tests/)
src/               React app: StoreProvider (API), api.js, i18n.js, photo.js, CSS
Layers/            pages & components (Hero, Categories, Auth, admin/ImageCropper ...)
public/Img/        logo files        public/Video/   hero.mp4 goes here
docs/todo.txt      the original notes
```

## 9. Security
Helmet + CSP, rate limits (login, register, contact), cross-site writes refused, server-side validation, prices/stock always from
the database, passwords hashed (bcrypt), httpOnly cookies, uploads limited to real JPG/PNG/WebP, all customer text escaped in e-mails.
