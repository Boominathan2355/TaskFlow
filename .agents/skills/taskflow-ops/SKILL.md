---
name: taskflow-ops
description: Project operations agent skill for TaskFlow — runs full-stack TypeScript typechecking, ESLint, Vite/tsc builds, Docker Compose validation, and security/health checks.
---

# TaskFlow Operations Skill

Use this skill when verifying, building, or operating the TaskFlow full-stack application.

## 1. Full-Stack Code Verification
Run TypeScript, lint, and build checks for both backend and frontend:
```bash
cd /home/bn/Desktop/projects/TaskFlow/server && npm run typecheck && npm run build
cd /home/bn/Desktop/projects/TaskFlow/client && npm run typecheck && npm run lint && npm run build
```

## 2. Docker Compose Operations
Validate and run the containerized stack (`mongodb`, `server`, `client`):
```bash
cd /home/bn/Desktop/projects/TaskFlow
docker compose config
docker compose up -d --build
docker compose ps
```

## 3. Dependency & Health Audit
- Check backend health: `curl -sf http://localhost:5000/api/health`
- Check frontend status: `curl -sf -o /dev/null -w "%{http_code}\n" http://localhost:5173/`
- Run dependency audit: `cd server && npm audit --omit=dev` and `cd client && npm audit --omit=dev`
