# Imagem do app. No Coolify, não use este arquivo como build pack:
# o pack Dockerfile não cria Postgres nem as variáveis. Use Docker Compose
# (docker-compose.yaml), que o Coolify lê e preenche sozinho.
#
# Coolify / Docker — Next.js + PDF (Puppeteer via pacote sparticuz/chromium)
# Imagem enxuta: sem apt chromium (~700MB); só deps de produção no runtime.
#
# Coolify envia variáveis como --build-arg. No pack Dockerfile elas precisam virar
# ENV no stage final (o .env de runtime do compose nem sempre chega ao processo).

ARG NODE_VERSION=20-bookworm-slim

# ── Dependencies (build) ───────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS dependencies

WORKDIR /app

COPY package.json package-lock.json* ./

ENV HUSKY=0 \
    NODE_OPTIONS=--max-old-space-size=2048

# --maxsockets=1 reduz pico de RAM no npm ci (VPS pequeno / Coolify).
RUN npm ci --no-audit --no-fund --maxsockets=1

# ── Build ─────────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS builder

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules
COPY . .

# Placeholders só para o `next build` (mesmo padrão do sobrinho_predio).
# Postgres real / segredos ficam no compose em runtime — Coolify não injeta
# DATABASE_URL no build; sem default o prerender estoura o assert do sandbox.
ARG DATABASE_URL=postgresql://klieen_app:build@127.0.0.1:5432/klieen
ARG DATABASE_ADMIN_URL=postgresql://klieen_owner:build@127.0.0.1:5432/klieen
ARG POSTGRES_HOST=127.0.0.1
ARG SERVICE_PASSWORD_64_APP=build-placeholder

# NEXT_PUBLIC_* no build (Coolify --build-arg). Não exige SUPABASE_* / Cloud.
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_CHATWOOT_ALLOW_LOCALHOST
ARG NEXT_PUBLIC_CHATWOOT_BASE_URL
ARG NEXT_PUBLIC_CHATWOOT_TOKEN_PUBLIC
ARG NEXT_PUBLIC_CHATWOOT_TOKEN_DASHBOARD

# Turbopack estoura RAM em VPS pequeno; webpack é mais estável no Coolify.
# 3072 deixa folga pro kernel/swap — 4096 em VPS ~4GB costuma OOM no file tracing.
ENV NODE_ENV=production \
    HUSKY=0 \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=3072 \
    DATABASE_URL=$DATABASE_URL \
    DATABASE_ADMIN_URL=$DATABASE_ADMIN_URL \
    POSTGRES_HOST=$POSTGRES_HOST \
    SERVICE_PASSWORD_64_APP=$SERVICE_PASSWORD_64_APP \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_CHATWOOT_ALLOW_LOCALHOST=$NEXT_PUBLIC_CHATWOOT_ALLOW_LOCALHOST \
    NEXT_PUBLIC_CHATWOOT_BASE_URL=$NEXT_PUBLIC_CHATWOOT_BASE_URL \
    NEXT_PUBLIC_CHATWOOT_TOKEN_PUBLIC=$NEXT_PUBLIC_CHATWOOT_TOKEN_PUBLIC \
    NEXT_PUBLIC_CHATWOOT_TOKEN_DASHBOARD=$NEXT_PUBLIC_CHATWOOT_TOKEN_DASHBOARD

# Build e prune em RUNs separados: o prune não compete com o pico de RAM do next build.
RUN npm run build:docker
RUN npm prune --omit=dev --no-audit --no-fund

# ── Runtime ───────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Coolify --build-arg → ENV no container.
# Sandbox Postgres local: não exige SUPABASE_* (legado Cloud removido do build).
ARG COOLIFY_URL
ARG COOLIFY_FQDN
ARG COOLIFY_BRANCH
ARG COOLIFY_RESOURCE_UUID
ARG PROFILE_ENCRYPTION_KEY
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_CHATWOOT_ALLOW_LOCALHOST
ARG NEXT_PUBLIC_CHATWOOT_BASE_URL
ARG NEXT_PUBLIC_CHATWOOT_TOKEN_PUBLIC
ARG NEXT_PUBLIC_CHATWOOT_TOKEN_DASHBOARD
ARG ASAAS_API_KEY
ARG ASAAS_API_URL
ARG ASAAS_WEBHOOK_TOKEN
ARG CRON_SECRET
ARG ADMIN_SENHA_EXTRA
ARG EVOLUTION_MANAGED_BASE_URL
ARG EVOLUTION_MANAGED_GLOBAL_API_KEY
ARG N8N_BOOKING_WEBHOOK_URL
ARG N8N_BOOKING_WEBHOOK_HEADER_NAME
ARG N8N_BOOKING_WEBHOOK_HEADER_VALUE
ARG REDIS_URL

ENV COOLIFY_URL=$COOLIFY_URL \
    COOLIFY_FQDN=$COOLIFY_FQDN \
    COOLIFY_BRANCH=$COOLIFY_BRANCH \
    COOLIFY_RESOURCE_UUID=$COOLIFY_RESOURCE_UUID \
    PROFILE_ENCRYPTION_KEY=$PROFILE_ENCRYPTION_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_CHATWOOT_ALLOW_LOCALHOST=$NEXT_PUBLIC_CHATWOOT_ALLOW_LOCALHOST \
    NEXT_PUBLIC_CHATWOOT_BASE_URL=$NEXT_PUBLIC_CHATWOOT_BASE_URL \
    NEXT_PUBLIC_CHATWOOT_TOKEN_PUBLIC=$NEXT_PUBLIC_CHATWOOT_TOKEN_PUBLIC \
    NEXT_PUBLIC_CHATWOOT_TOKEN_DASHBOARD=$NEXT_PUBLIC_CHATWOOT_TOKEN_DASHBOARD \
    ASAAS_API_KEY=$ASAAS_API_KEY \
    ASAAS_API_URL=$ASAAS_API_URL \
    ASAAS_WEBHOOK_TOKEN=$ASAAS_WEBHOOK_TOKEN \
    CRON_SECRET=$CRON_SECRET \
    ADMIN_SENHA_EXTRA=$ADMIN_SENHA_EXTRA \
    EVOLUTION_MANAGED_BASE_URL=$EVOLUTION_MANAGED_BASE_URL \
    EVOLUTION_MANAGED_GLOBAL_API_KEY=$EVOLUTION_MANAGED_GLOBAL_API_KEY \
    N8N_BOOKING_WEBHOOK_URL=$N8N_BOOKING_WEBHOOK_URL \
    N8N_BOOKING_WEBHOOK_HEADER_NAME=$N8N_BOOKING_WEBHOOK_HEADER_NAME \
    N8N_BOOKING_WEBHOOK_HEADER_VALUE=$N8N_BOOKING_WEBHOOK_HEADER_VALUE \
    REDIS_URL=$REDIS_URL

# PDF: pacote sparticuz/chromium traz o binário; só libs mínimas (sem apt chromium ~700MB).
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-liberation \
    libasound2 \
    libgbm1 \
    libnss3 \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /tmp/.chromium /app/data \
  && chown -R node:node /tmp/.chromium /app/data

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV XDG_CONFIG_HOME=/tmp/.chromium
ENV XDG_CACHE_HOME=/tmp/.chromium
# Storage local (business-assets etc.). Volume Coolify monta em /app/data.
ENV KLIEEN_DATA_DIR=/app/data

COPY --from=builder --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/public ./public
# Boot: bootstrap-db → install-full-schema (db/migrations). apply-schema/db/schema é legado.
COPY --from=builder --chown=node:node \
  /app/scripts/bootstrap-db.mjs \
  /app/scripts/install-full-schema.mjs \
  /app/scripts/docker-entrypoint.sh \
  ./scripts/
COPY --from=builder --chown=node:node /app/db/migrations ./db/migrations
# Templates Auth (confirmação / convite / recovery) lidos em runtime pelo SMTP.
COPY --from=builder --chown=node:node /app/docs/email-templates ./docs/email-templates

USER node

EXPOSE 3000

CMD ["npm", "run", "start"]
