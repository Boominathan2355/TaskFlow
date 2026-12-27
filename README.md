# TaskFlow

A full-stack **TypeScript** project management and workflow tracking application with real-time Socket.io collaboration, Docker Compose deployment, and Telegram Bot Server integration.

## Features

- **Project & Kanban Management**: Create projects with custom workflow stages, track progress, and reorder tasks via drag-and-drop (`@dnd-kit`).
- **Task Details & Collaboration**: Rich Markdown descriptions and comments (with `@mentions`), image paste uploads, priority/type tags, due dates, votes, and watchers.
- **Real-Time Updates**: Authenticated Socket.io rooms for live board updates, activity logs, and in-app notifications.
- **Role-Based Access Control**: Global and per-project `Admin`, `Member`, and `Viewer` roles, plus Admin User & Storage management.
- **Telegram Integration**: Connect user accounts via one-time deep links, receive real-time task notifications in Telegram, and handle interactive Accept/Decline approvals.
- **Security Hardening**: Helmet HTTP headers, auth rate limiting, `CLIENT_URL`-restricted CORS, constant-time `X-Api-Key` verification for bot webhooks, authenticated file uploads, and path-traversal protection.

## Tech Stack

### Frontend (`client/`)
- **React 19 + TypeScript (strict)**
- **Vite 7** & **Tailwind CSS**
- **Socket.io Client**, **Axios**, **React Router 7**, **Lucide React**
- **ESLint** (TypeScript + React Hooks)

### Backend (`server/`)
- **Node.js 20 + Express + TypeScript (strict)**
- **MongoDB & Mongoose**
- **Socket.io** (JWT handshake auth)
- **JWT (`jsonwebtoken`)** & **bcryptjs**
- **Multer**, **Helmet**, **express-rate-limit**

## Quick Start with Docker (Recommended)

1. **Copy environment template**:
   ```bash
   cp .env.example .env
   ```
   Update `JWT_SECRET` (and optionally `TELEGRAM_BOT_SERVER_URL` / `TELEGRAM_BACKEND_SECRET`) in `.env`.

2. **Start the full stack** (`mongodb`, `server`, and `client` Nginx reverse proxy):
   ```bash
   docker compose up -d --build
   ```

3. **Access the app**:
   - Frontend: `http://localhost:5173`
   - Backend API / Health: `http://localhost:5000/api/health`

4. **Stop containers**:
   ```bash
   docker compose down
   ```

## Local Development

### Prerequisites
- **Node.js** (v20+)
- **MongoDB** (local or MongoDB Atlas)

### 1. Backend (`server/`)
```bash
cd server
npm install
```
Create `server/.env`:
```env
PORT=5000
MONGODB_URI=your_mongodb_uri
JWT_SECRET=your_jwt_secret
CLIENT_URL=http://localhost:5173
TELEGRAM_BOT_SERVER_URL=
TELEGRAM_BACKEND_SECRET=
```
Start the backend in dev mode:
```bash
npm run dev
```

### 2. Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
The Vite dev server runs on `http://localhost:5173`.

## Verification Commands

- **Backend**:
  ```bash
  cd server
  npm run typecheck
  npm run build
  ```
- **Frontend**:
  ```bash
  cd client
  npm run typecheck
  npm run lint
  npm run build
  ```

## Telegram Bot Server Integration

- **User endpoints (JWT authenticated)**:
  - `GET /api/telegram/status` — Check connection status
  - `POST /api/telegram/connect` — Generate 10-minute linking code & Telegram deep link
  - `DELETE /api/telegram/disconnect` — Unlink Telegram account
  - `POST /api/telegram/approval` — Send an Accept/Decline approval message
- **Bot server callbacks (`X-Api-Key` authenticated)**:
  - `POST /telegram/webhook/register/` — Completes user account linking (`accept` / `decline`)
  - `POST /telegram/webhook/decision/` — Processes approval button responses (`accept` / `decline`)

## Project Structure

```text
TaskFlow/
├── .agents/               # Workspace agent rules & taskflow-ops skill
├── client/                # React + TypeScript + Vite frontend (+ Dockerfile & nginx.conf)
├── server/                # Express + TypeScript + Mongoose backend (+ Dockerfile)
├── docker-compose.yml     # MongoDB + Server + Client orchestration
├── .env.example           # Environment variable template
├── package.json           # Root Docker helper scripts
└── README.md
```

## License

This project is licensed under the [ISC License](LICENSE).
