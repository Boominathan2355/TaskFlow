---
trigger: always_on
---

# TaskFlow Project Standards

TaskFlow is a full-stack **TypeScript + Docker** project management application (`client/` React + Vite + Tailwind, `server/` Express + Mongoose + Socket.io).

## Code & TypeScript Standards
- Both `client/` and `server/` use strict TypeScript (`strict: true`). Do not introduce `.js`/`.jsx` source files under `client/src/` or `server/`.
- Run `npm run typecheck`, `npm run lint`, and `npm run build` in `client/`, and `npm run typecheck` and `npm run build` in `server/` after any code changes.

## Security & Architecture Rules
- **Authentication & Authorization**: Every API route (except `/api/auth/signup`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/auth/reset-password/:token`, and `/api/health`) must require `authenticate`. Never return password reset tokens/links in HTTP responses.
- **CORS & Socket.io**: Restrict CORS origins via `CLIENT_URL` and require valid JWT tokens in Socket.io `io.use(...)` handshake auth.
- **Uploads**: Require authentication on `POST /api/upload` and enforce path-traversal checks (`path.basename` + `UPLOADS_DIR + path.sep`) on file deletion.
- **Deployment**: Use `docker-compose.yml` (`mongodb`, `server`, `client` Nginx reverse proxy). Never commit `.env` files.
