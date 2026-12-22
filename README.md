# Dua-Web

Personal LangGraph agent (backend: `KRFbrothers/LangGraph`, Cloud Run) ka web UI.
Vite + React + TypeScript + Tailwind. Free hosting: Cloudflare Pages ya Vercel.

## Abhi kya hai (PR 1 + PR 2)

- Google Sign-In (sirf owner) -> backend JWT. `401` aaya to logout aur login page.
- Sidebar: `GET /v1/threads`, "Nayi chat".
- Live chat: `POST /v1/threads/{id}/runs/stream` (SSE). `token` live dikhta hai, `sources` chips ban jaate hain.
- Cold start: 2 second se zyada lage to "Agent wake up ho raha hai...".
- Markdown safe hai: raw HTML render nahi hota, `javascript:` links hat jaate hain.

- `/mail` aur `/event`: `approval_required` aane par chat mein Approve/Reject card. Button `POST /v1/threads/{id}/runs/resume` bhejta hai.
  Ek action par sirf ek request (double-click lock). Expiry (15 min) ki line dikhti hai. 409 (purana ya pehle se decide) aur 503 (server par write band) par card saaf message ke saath band ho jaata hai. Naya message bhejte hi purana khula card band.
- Composer ke upar quick command chips: `/pdf`, `/web`, `/dono`, `/task`, `/mail`, `/event`.

Pata hai: page reload karne par khula Approve card wapas nahi dikhta (backend abhi khula approval padhne ka endpoint nahi deta). Tab Telegram ya test page se Approve karo, ya command dobara bhejo.

Baad mein: PR 3 (Brief, PDFs, Drive sync, PWA, deploy config).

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

## Backend side ki setting (ek baar)

1. Cloud Run par `CORS_ALLOWED_ORIGINS` set karo, comma se alag, jaise
   `http://localhost:5173,https://dua-web.pages.dev`. Khaali = browser se calls block.
2. Google Cloud Console > Credentials > wo OAuth client jo `GOOGLE_CLIENT_ID` hai >
   **Authorized JavaScript origins** mein wahi origins daalo. Iske bina Google button error dega.
