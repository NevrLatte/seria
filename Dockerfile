# syntax=docker/dockerfile:1.7
# SERIA – obraz produkcyjny (Next.js standalone) + obraz narzędziowy do migracji/seeda.
#   docker compose up --build
# Za firmowym proxy z inspekcją TLS można przekazać dodatkowy certyfikat CA:
#   docker build --secret id=extra_ca,src=/ścieżka/ca.crt .

FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ── zależności (pełne, z devDependencies – potrzebne do budowania i migracji)
FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -f /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
    npm ci --no-audit --no-fund

# ── budowanie
FROM deps AS build
COPY . .
ENV NEXT_STANDALONE=1
RUN npx prisma generate && npx next build

# ── obraz narzędziowy: migracje i (opcjonalnie) seed demonstracyjny
FROM build AS tools
ENV NODE_ENV=production
CMD ["npx", "prisma", "migrate", "deploy"]

# ── obraz uruchomieniowy: tylko serwer standalone, bez kodu źródłowego i devDependencies
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S seria && adduser -S -G seria seria
COPY --from=build --chown=seria:seria /app/.next/standalone ./
COPY --from=build --chown=seria:seria /app/.next/static ./.next/static
COPY --from=build --chown=seria:seria /app/public ./public
USER seria
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
