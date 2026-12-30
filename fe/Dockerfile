# Multi-stage build for React frontend
# Build stage — debian-slim so Playwright's Chromium has its libc/X deps.
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install npm deps + Playwright Chromium (used by scripts/prerender.mjs).
# --with-deps pulls in the system libs Chromium needs (libnss3, libatk, fonts, ...).
RUN npm ci && npx playwright install --with-deps chromium

# Build arguments for Vite env vars (read at npm run build time via ARG)
# ARG-only: values are NOT persisted in the final image (no ENV promotion)
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_FEATURE_SENTRY=false
ARG VITE_FEATURE_PAYMENTS=false
ARG VITE_FEATURE_EMAIL_NOTIFICATIONS=true
ARG VITE_FEATURE_GA4=false
ARG VITE_FEATURE_POSTHOG=false
ARG VITE_SENTRY_DSN=
ARG VITE_SENTRY_RELEASE=
ARG VITE_GA4_MEASUREMENT_ID=
ARG VITE_POSTHOG_KEY=
ARG VITE_POSTHOG_HOST=
ARG VITE_METRILARK_PROJECT_ID=
# Toggle prerender (default on). Pass --build-arg PRERENDER=false to skip.
# fe/nginx/default.conf has no SPA shell fallback for marketing routes.
# PRERENDER=false serves 404 for /pricing, /blog, /features/* and /docs/mcp.
ARG PRERENDER=true

# Copy source code
COPY . .

# Build + prerender public routes to static HTML for SEO.
# The Sentry token is a BuildKit secret, never an ARG: the CI cache pushes every
# builder layer to the registry. Source maps are uploaded and deleted inside this
# one step (vite.config.ts), so no layer holds them. Without a token neither runs.
RUN --mount=type=secret,id=sentry_auth_token,required=false \
    export SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)"; \
    if [ "$PRERENDER" = "true" ]; then npm run build:prerender; else npm run build; fi

# Runtime stage - serve with nginx
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html

# Copy custom nginx config
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

# Graceful quit must finish inside the deploy's 45s stop window; long proxied requests are closed after 30s.
CMD ["nginx", "-g", "daemon off; worker_shutdown_timeout 30s;"]
