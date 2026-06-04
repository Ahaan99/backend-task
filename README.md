# Team Task Manager — Backend

Node.js + Express + Prisma (PostgreSQL) REST API.

## Local Development

1. Get a free PostgreSQL database from [Supabase](https://supabase.com) or [Railway](https://railway.app)
2. Copy `.env.example` → `.env` and fill in your values:
   ```
   DATABASE_URL=postgresql://user:password@host:5432/dbname
   JWT_SECRET=<at least 32 random characters>
   CLIENT_URL=http://localhost:5173
   ```
3. Run migrations and start:
   ```bash
   npm install
   npx prisma migrate dev --name init
   npm run dev
   ```
4. (Optional) Seed demo data:
   ```bash
   npm run seed
   ```

## Production Deployment

### Option A — Railway (recommended)

1. Push this repo to GitHub
2. Go to [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo**
3. Select this repository
4. Click **Add a service → Database → PostgreSQL** — Railway injects `DATABASE_URL` automatically
5. In your web service → **Variables**, add:
   - `JWT_SECRET` — generate a strong secret (e.g. `openssl rand -hex 32`)
   - `CLIENT_URL` — your deployed frontend URL (e.g. `https://your-app.netlify.app`)
   - `NODE_ENV` — `production`
6. Railway reads `railway.json` and runs `npm run build` (migrate + generate) then starts the server

> The `railway.json` in this repo handles all build/start config automatically.

### Option B — Render.com

1. Push repo to GitHub
2. On Render: **New → Blueprint** → connect your repo
3. Render reads `render.yaml` and auto-provisions a PostgreSQL DB + web service
4. Set `JWT_SECRET` and `CLIENT_URL` in the Render dashboard

### Option C — Heroku

```bash
heroku create your-app-name
heroku addons:create heroku-postgresql:essential-0
heroku config:set JWT_SECRET=... CLIENT_URL=... NODE_ENV=production
git push heroku main
```

## Environment Variables

| Variable       | Required | Description                              |
|----------------|----------|------------------------------------------|
| `PORT`         | No       | Server port (default 8000)               |
| `DATABASE_URL` | Yes      | PostgreSQL connection string             |
| `JWT_SECRET`   | Yes      | Secret for signing JWTs (min 32 chars)   |
| `CLIENT_URL`   | Yes      | Frontend origin for CORS                 |
| `NODE_ENV`     | No       | Set to `production` in prod              |
