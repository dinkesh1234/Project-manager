# Smart Group Project Task Manager

A real-time collaborative workspace where student and developer teams plan, track, and build a project together—joining with only a **Name** and a **Room Code**.

## Features
- **Guest Room Auth:** Create or join a room with Name + Room Code (optional room password). Duplicate names get an automatic suffix (`Aman (2)`), and rejoining on the same device restores your identity.
- **Smart Project Planner:** Rule-based planner (`server/src/planner/templates.json`) generates **Frontend**, **Backend**, and **AI Features** tracks with Steps and Sub-steps. Adding modules later never deletes existing progress.
- **Nested Checkboxes & Conflict Safety:** Server-enforced parent/child completion rules, member/time stamps, claim/unclaim, filters (`All / Mine / Unclaimed / Pending / Done`), and optimistic version locking (`409` on concurrent edits).
- **Real-Time Sync (Socket.IO):** Live checkbox toggles, claims, online member list, activity feed, typing indicators, and chat.
- **Team Chat & File Sharing:** Paginated chat history, Highlight.js code snippet mode with Copy button, and file uploads up to 10 MB (Cloudinary in production, local fallback in dev).
- **One-Click External AI Prompt Generator:** Generates a complete, copyable master prompt for ChatGPT, Claude, or Antigravity (Whole Project or One Selected Task).
- **Data Safety:** JSON Export / Import, Owner-only Room Reset, and 90-day inactivity flagging.

---

## Local Setup

### Prerequisites
- Node.js 20+ and npm 10+
- PostgreSQL (either via **Neon**, **Docker** `docker-compose.yml`, or `npx prisma dev`)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy the example files:
- `server/.env.example` -> `server/.env`
- `client/.env.example` -> `client/.env`

**`server/.env`:**
- `PORT=4000`
- `DATABASE_URL` — Your PostgreSQL connection string
- `JWT_SECRET` — Any long random string
- `CORS_ORIGIN=http://localhost:5173`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (optional locally; if blank, uploads save to `server/uploads/`)

**`client/.env`:**
- `VITE_API_URL=http://localhost:4000` (optional in local dev since Vite proxies `/api`, `/socket.io`, and `/uploads`)

### 3. Run Database Migrations
If using Docker:
```bash
docker compose up -d
```
Then generate the Prisma client and apply migrations:
```bash
npm run prisma:generate
npm run prisma:migrate
```

### 4. Start the App
```bash
npm run dev
```
- Client: `http://localhost:5173`
- Server: `http://localhost:4000`

### 5. Run Tests & Build
```bash
npm test
npm run build
```

---

## Free Deployment Steps (Neon + Render + Vercel)

1. **Database on Neon (Free Tier):**
   - Create a project on [neon.tech](https://neon.tech) and copy the PostgreSQL connection string (`?sslmode=require`).
2. **Server on Render (Free Tier):**
   - Create a new Web Service from this repo (or use `render.yaml`).
   - Set `DATABASE_URL` (from Neon), `JWT_SECRET`, `CORS_ORIGIN` (your Vercel URL), and your Cloudinary keys.
   - Run `npx --workspace=server prisma migrate deploy` as a release/pre-deploy command or from the Render shell.
3. **Client on Vercel (Free Tier):**
   - Import the repo in Vercel with **Root Directory** set to `client` (uses `client/vercel.json` for SPA routing).
   - Set `VITE_API_URL` to your Render server URL (e.g. `https://your-app.onrender.com`).

---

## How Real-Time Works (Plain Language)
When you join a room, your browser connects to the server using **Socket.IO** and presents your guest JWT token. The server puts your connection into a private channel for that room (`room:<roomId>`). Whenever anyone ticks a task, claims a step, or sends a chat message, the server saves it to PostgreSQL first and immediately broadcasts the update to everyone else in that room. If your connection drops temporarily, the client automatically reconnects and re-syncs the latest project state.

## Known Limitations
- **Guest Auth:** There are no email/password accounts; identity relies on the guest JWT and `deviceToken` stored in `localStorage`. Clearing browser storage creates a new guest member on rejoin.
- **Render Free Tier:** Free Render web services spin down after ~15 minutes of inactivity, so the first request after idle time may take 30–60 seconds to wake up.
- **Local File Uploads:** Without Cloudinary credentials, uploaded files are stored on the server's local disk (`server/uploads/`), which is ephemeral on Render—configure Cloudinary for production persistence.
