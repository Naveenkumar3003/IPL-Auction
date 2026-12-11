# CrickAuction (React Frontend + Node.js/JS Backend)

Standalone replica of CrickAuction separated into:
- `frontend/`: React 19 + Vite 6 + Tailwind CSS v4
- `backend/`: Node.js (v22+) + Express + `ws` WebSockets + built-in `node:sqlite`

## Setup & Run

1. **Install dependencies** (requires Node.js 22+ for built-in `node:sqlite`):
   ```bash
   npm run install:all
   ```

2. **Configure environment variables**:
   - Copy `frontend/.env.example` to `frontend/.env` and set your Firebase config (`VITE_FIREBASE_*`) and `VITE_DIRECTORY_API_URL=http://127.0.0.1:8787` (or leave empty to use Vite's `/api` and `/ws` proxy).
   - Copy `backend/.env.example` to `backend/.env` and set `FIREBASE_PROJECT_ID`, `ADMIN_EMAIL`, and `GROQ_API_KEY`.

3. **Start Backend & Frontend** (in two terminals):
   ```bash
   npm run dev:backend
   ```
   ```bash
   npm run dev:frontend
   ```
