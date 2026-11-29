# Deploy on Vercel (website + API in ONE project)

How it works: Vercel serves the built website (`dist/`) and runs `api/index.js` as a Function; `vercel.json` sends every
`/api/...` request to that function and every other URL to `index.html`. Same domain = login cookies just work.

> ⚠️ **Secrets first.** If a real MongoDB password or `JWT_SECRET` was ever written in `.env.example`, in the code, in a zip you
> shared or pushed to GitHub, treat it as leaked: in Atlas → *Database Access* → edit the user → **new password**, and make a
> **new** `JWT_SECRET`. Real values belong only in Vercel → Settings → Environment Variables (and your local `.env`, which git ignores).

## 1. MongoDB Atlas
1. Create a free cluster (M0) → **Database Access**: create a user (letters+numbers password) → **Network Access**: add **`0.0.0.0/0`** (Vercel has no fixed IP).
2. **Connect → Drivers**: copy the string and add the database name `/z2a` before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/z2a?retryWrites=true&w=majority`

## 2. GitHub → Vercel
1. Push the project to a **private** GitHub repo (`.env` is ignored, good).
2. vercel.com → **Add New → Project** → import the repo. Settings are read from `vercel.json`
   (Framework: Vite, build `npm run build`, output `dist`).

## 3. Environment Variables (Project → Settings → Environment Variables → Production)
| Name | Value |
|---|---|
| `MONGODB_URI` | the Atlas string from step 1 |
| `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `OWNER_EMAIL` | your e-mail (becomes Owner when you register) |
| `SEED_DEMO` | `true` for the very first deploy only (demo products), then delete it |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS` `MAIL_FROM` | your mail account (README section 3) |
| `STORE_EMAIL` | where new-order alerts go |
| `PUBLIC_URL` | optional: your custom domain, e.g. `https://www.z2a.com` (otherwise the Vercel URL is used) |

Then **Deploy** (after changing variables you must **Redeploy**).

## 4. Check
1. Open `https://YOUR-APP.vercel.app/api/health` → must show `{"ok":true,"db":true}`.
2. Register with `OWNER_EMAIL` → you are the Owner → Dashboard → add products, upload photos.
3. Place a test order → both e-mails arrive, and Dashboard → Orders → Details shows **sent**.

## If something fails
| Symptom | Fix |
|---|---|
| Red "cannot reach the server" bar / `/api/health` fails | Vercel → Project → **Logs**. Usually `MONGODB_URI` wrong or `0.0.0.0/0` missing in Atlas |
| Function crashes at start, log mentions `JWT_SECRET` | add `JWT_SECRET` and redeploy |
| `/shop` or `/admin` gives 404 after refresh | `vercel.json` missing in the repo root |
| Login works but you are signed out on refresh | open the site by `https` (cookies are Secure) |
| Photo upload says too large | limit is 3 MB per photo after cropping (the cropper keeps it far smaller); Vercel itself refuses bodies over ~4.5 MB |
| E-mails say "failed" in the dashboard | read the error there (wrong app password / port), fix the variables, redeploy, press **Send again** |
| Slow first request after a quiet period | normal "cold start" of serverless functions |

Limits to know: serverless functions have a request-body limit (~4.5 MB) and a time limit (set to 30 s in `vercel.json`);
photos are stored inside MongoDB and served through the function with a one-year CDN cache. For a very large catalogue move photos to
a service like Vercel Blob / Cloudinary.

Not covered here: everything was tested locally against a real MongoDB-compatible server (including running `api/index.js` the way
Vercel does), but not on Vercel itself, so if Vercel behaves differently send me the log line.
