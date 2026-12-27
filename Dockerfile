# Stage 1: Build Frontend
FROM node:20-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Stage 2: Build Backend
FROM node:20-alpine AS server-builder
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server/tsconfig.json server/server.ts ./
COPY server/config ./config
COPY server/controllers ./controllers
COPY server/middleware ./middleware
COPY server/models ./models
COPY server/routes ./routes
COPY server/services ./services
COPY server/types ./types
COPY server/utils ./utils
RUN npm run build

# Stage 3: Production Runtime (serves API + SPA)
FROM node:20-alpine AS runner
WORKDIR /app/server

ENV NODE_ENV=production
ENV SERVE_CLIENT=true
ENV NODE_OPTIONS="--dns-result-order=ipv4first"

COPY server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=server-builder /app/server/dist ./dist
COPY --from=client-builder /app/client/dist /app/client/dist

RUN mkdir -p /app/server/uploads && chown -R node:node /app

USER node

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:${PORT:-5000}/api/health || exit 1

CMD ["node", "dist/server.js"]
