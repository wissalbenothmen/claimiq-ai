# ─────────────────────────────────────────────
# ClaimIQ AI — Frontend image
# Build the SPA, serve via nginx with SPA fallback.
# ─────────────────────────────────────────────

FROM node:20-alpine AS builder
WORKDIR /build
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Allow the API base to be set at build time. Defaults to the dev proxy.
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build


# ───── Runtime ─────
FROM nginx:1.31-alpine AS runtime

# SPA-friendly nginx config: route every unknown path to /index.html so
# React Router can handle it client-side.
RUN printf 'server {\n\
  listen 80;\n\
  server_name _;\n\
  root /usr/share/nginx/html;\n\
  index index.html;\n\
  gzip on;\n\
  gzip_types text/plain text/css application/javascript application/json image/svg+xml;\n\
  location / {\n\
    try_files $uri $uri/ /index.html;\n\
  }\n\
  location ~* \\.(?:js|css|woff2?|svg|png|jpg|jpeg|gif|webp)$ {\n\
    expires 30d;\n\
    add_header Cache-Control "public, immutable";\n\
  }\n\
}\n' > /etc/nginx/conf.d/default.conf

COPY --from=builder /build/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://localhost/ >/dev/null || exit 1
