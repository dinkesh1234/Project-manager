# Smart Group Project Task Manager

A real-time collaborative workspace where student and developer teams plan, track, and build a project together—joining with only a **Name** and a **Room Code**.

## Features
- **Guest Room Auth:** Create or join a room with Name + Room Code (optional room password). Duplicate names get an automatic suffix (`Aman (2)`), and rejoining on the same device restores your identity.
- **Auto Features & Feature Filter:** Paste any project idea (up to 1,000,000 characters) and click **Analyze idea** to detect features from an editable library (`server/src/planner/features.json`) across any project type (School, Business, Travel, E-Commerce, Health, Other). Confirm, rename, add, or remove features without losing progress, and filter tasks by feature chip.
- **Home Screen & Simple Navigation:** Room Home shows an overall progress ring, per-feature progress chips, **What next?** task recommender, **Stuck Tasks** box, **Team View** (online status, active tasks, completed count/%, `Free / Busy`), and recent activity. Top bar on desktop and bottom bar on mobile switch between **Home**, **Tasks**, **Flow**, **Prompt Maker**, and slide-over **Chat**.
- **Simple 7-Stage Flow:** Clean vertical list of stages from `server/src/planner/flowStages.json` (**Setup → Database → Backend → Frontend → Features → Testing → Deploy**) highlighting **You are here** and **Up next**.
- **Smart Project Planner & Simpler Task List:** Rule-based planner (`server/src/planner/templates.json`) generates **Frontend**, **Backend**, and **AI** tabs. Each task is one clean row with checkbox, title, teammate tag, **"I'll do this" / "Release"**, collapsed sub-steps, and a **More (`⋯`)** menu (priority, due date, notes, feature tags, flow stage, **Mark as stuck**, edit, reorder, delete).
- **Prompt Maker (External AI Ready):** Prepares copy-ready or `.txt`-downloadable prompts in **Full**, **Compact**, **Feature**, or **Task only** mode with a **Goal** selector (**Explain**, **Step-by-step plan**, **Write code**, **Fix an error**, **Review my code**) and a pre-copy checklist. No external AI API calls are made inside the app.
- **One-Click Progress Report:** Generates a shareable summary (overall %, per-feature %, completed, pending, stuck items, and recent activity) with Copy and Download as `.txt`.
- **Real-Time Sync & Team Chat (Socket.IO):** Live checkbox toggles, claims, stuck alerts, online presence, paginated chat history, Highlight.js code snippets, and 10 MB file uploads (Cloudinary in production, local fallback in dev).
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
