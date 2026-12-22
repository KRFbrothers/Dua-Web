# Dua-Web

Personal LangGraph agent (backend: `KRFbrothers/LangGraph`, Cloud Run) ka web UI.
Vite + React + TypeScript + Tailwind. Free hosting: Cloudflare Pages ya Vercel.

## Abhi kya hai (PR 1 + PR 2 + PR 3)

- Google Sign-In (sirf owner) -> backend JWT. `401` aaya to logout aur login page.
- Sidebar: `GET /v1/threads`, "Nayi chat".
- Live chat: `POST /v1/threads/{id}/runs/stream` (SSE). `token` live dikhta hai, `sources` chips ban jaate hain.
- Cold start: 2 second se zyada lage to "Agent wake up ho raha hai...".
- Markdown safe hai: raw HTML render nahi hota, `javascript:` links hat jaate hain.

- `/mail` aur `/event`: `approval_required` aane par chat mein Approve/Reject card. Button `POST /v1/threads/{id}/runs/resume` bhejta hai.
  Ek action par sirf ek request (double-click lock). Expiry (15 min) ki line dikhti hai. 409 (purana ya pehle se decide) aur 503 (server par write band) par card saaf message ke saath band ho jaata hai. Naya message bhejte hi purana khula card band.
- Composer ke upar quick command chips: `/pdf`, `/web`, `/dono`, `/task`, `/mail`, `/event`.

Pata hai: page reload karne par khula Approve card wapas nahi dikhta (backend abhi khula approval padhne ka endpoint nahi deta). Tab Telegram ya test page se Approve karo, ya command dobara bhejo.

- Header mein 3 tab: **Chat**, **Brief**, **PDFs**. Chat tab badalne par bhi chalti rehti hai.
- Brief tab: `GET /v1/briefs/today`. "Dobara banao" = `POST /v1/jobs/morning-brief?force=true` (Gemini ki ek aur call). Aaj ka brief na ho to "Abhi banao" (`force=false`).
- PDFs tab: `GET /v1/docs/status`, `GET /v1/docs`, upload (`POST /v1/docs/upload`, field `file`, browser mein pehle 20 MB aur PDF check), delete (`DELETE /v1/docs/{id}`, poochh kar; Drive wali PDF par button band).
- Drive: `GET /v1/docs/drive/status`, "Drive se sync karo" = `POST /v1/docs/drive/sync` baar baar jab tak `remaining > 0`, har round ki live line. Jis round mein ek bhi nayi/badli file index na ho, wahin ruk jaata hai (warna har baar fail hone wali files ki wajah se loop kabhi khatam na hota). Max 20 round.
- PWA: `manifest.webmanifest` + icons, mobile par "Add to Home Screen". Service worker nahi hai (offline kaam nahi karega).
- Deploy config: Cloudflare Pages (`public/_headers`, SPA fallback apne aap) aur Vercel (`vercel.json`).

## Local chalana

```bash
npm install
cp .env.example .env.local   # values bharo
npm run dev                  # http://localhost:5173
npm test
```

## Env vars

| Var | Kya |
| --- | --- |
| `VITE_API_BASE_URL` | Cloud Run URL, aakhir mein `/` nahi |
| `VITE_GOOGLE_CLIENT_ID` | Wahi client ID jo backend ke `GOOGLE_CLIENT_ID` mein hai |
| `VITE_DEV_API_KEY` | Sirf `npm run dev` ke liye. Production build mein set ho to build fail hota hai |

`VITE_*` values browser bundle mein jaati hain, isliye inmein koi secret mat daalo.

## Deploy (free)

Dono mein se **ek** chuno. Build command `npm run build`, output folder `dist`, Node 22 (`.node-version` file hai).

### Cloudflare Pages
1. dash.cloudflare.com > Workers & Pages > Create > Pages > Connect to Git > `KRFbrothers/Dua-Web`.
2. Framework preset: **Vite** (ya None). Build command `npm run build`, output `dist`.
3. Environment variables (Production): `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`. `VITE_DEV_API_KEY` **mat** daalo.
4. Save and Deploy. Address milega: `https://<project-naam>.pages.dev`.

### Vercel
1. vercel.com > Add New > Project > Import `KRFbrothers/Dua-Web` (Hobby plan, free).
2. Framework Vite apne aap aata hai (`vercel.json` mein bhi likha hai).
3. Environment Variables: wahi do. Deploy. Address: `https://<project-naam>.vercel.app`.

`VITE_*` build ke time bundle mein jaate hain. Inhe badlo to dobara deploy (Redeploy) karna padta hai.

## Backend side ki setting (ek baar)

1. Cloud Run par `CORS_ALLOWED_ORIGINS` set karo, comma se alag, jaise
   `http://localhost:5173,https://dua-web.pages.dev`. Khaali = browser se calls block.
2. Google Cloud Console > Credentials > wo OAuth client jo `GOOGLE_CLIENT_ID` hai >
   **Authorized JavaScript origins** mein wahi origins daalo. Iske bina Google button error dega.
