# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
WORKDIR /app

# Collect only the files npm needs to install dependencies. Docker caches the
# install layer below by the content of these files, so editing source code no
# longer re-downloads every package — only a package.json/lockfile change does.
FROM base AS manifests
COPY . /src
# The app builds from git submodules; fail early with a clear message if missing.
RUN set -e; cd /src; \
    for d in packages/Vibe-Workflow/packages/workflow-builder packages/Open-Poe-AI/packages/agents packages/Open-AI-Design-Agent/packages/design-agent; do \
      [ -f "$d/package.json" ] || { echo "ERROR: $d is missing. Submodules are not initialized. Run: git submodule update --init --recursive (or clone with --recurse-submodules), then rebuild." >&2; exit 1; }; \
    done; \
    for f in package.json package-lock.json \
             packages/studio/package.json \
             packages/Vibe-Workflow/packages/workflow-builder/package.json \
             packages/Open-Poe-AI/packages/agents/package.json \
             packages/Open-AI-Design-Agent/packages/design-agent/package.json; do \
      mkdir -p "/manifests/$(dirname "$f")" && cp "$f" "/manifests/$f"; \
    done

# Install dependencies
FROM base AS deps
COPY --from=manifests /manifests ./
# The npm cache mount keeps downloaded packages between builds, so a retry
# after a network failure resumes instead of starting from scratch.
RUN --mount=type=cache,target=/root/.npm \
    npm install --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000

# Build sub-packages and the app
FROM deps AS builder
COPY . .
RUN npm run build:packages
RUN npm run build

# Production runner
FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000
CMD ["npm", "start"]
