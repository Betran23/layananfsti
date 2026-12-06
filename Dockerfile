# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Portal Layanan FSTI ITK - image produksi kecil.
# - Next.js standalone (hanya dependensi yang terpakai ikut ke image)
# - Chromium headless-shell (~217 MB) khusus fitur PDF surat, bukan Chrome penuh
# - Akun demo dibuat lewat migrasi SQL (tanpa tsx/@prisma/client tambahan)
# - Biner Prisma platform lain dipangkas
# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
# Prisma butuh OpenSSL untuk memilih engine yang tepat.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
 && rm -rf /var/lib/apt/lists/*

# --- deps: dependensi build (tanpa unduhan Chromium) ------------------------
FROM base AS deps
ENV PUPPETEER_SKIP_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# --- build: Prisma Client + Next.js standalone ------------------------------
FROM base AS build
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG DATABASE_URL="postgresql://postgres:postgres@db:5432/fsti_layanan"
ENV DATABASE_URL=$DATABASE_URL
RUN npx prisma generate && npm run build
# Chromium headless-shell diunduh langsung (versi mengikuti puppeteer-core).
RUN CHS_VERSION="$(sed -n "s/.*'chrome-headless-shell': '\([^']*\)'.*/\1/p" node_modules/puppeteer-core/lib/puppeteer/revisions.js | head -1)" \
 && test -n "$CHS_VERSION" \
 && curl -fsSL -o /tmp/chs.zip "https://storage.googleapis.com/chrome-for-testing-public/${CHS_VERSION}/linux64/chrome-headless-shell-linux64.zip" \
 && mkdir -p /opt/chs \
 && unzip -q /tmp/chs.zip -d /opt/chs \
 && rm /tmp/chs.zip \
 && test -x /opt/chs/chrome-headless-shell-linux64/chrome-headless-shell

# Siapkan hanya file yang dibutuhkan runtime (dipangkas SEBELUM masuk layer final).
RUN mkdir -p /export \
 && cp -a .next/standalone /export/standalone \
 && rm -rf /export/standalone/node_modules/typescript \
           /export/standalone/node_modules/@img/sharp-libvips-linuxmusl-x64 \
 && cp -a node_modules/@prisma /export/@prisma \
 && rm -rf /export/@prisma/engines/libquery_engine-* \
 && find /export/@prisma/client/runtime -type f -name "libquery_engine-*" \
      ! -name "*debian-openssl-3.0.x*" -delete \
 && find /export/@prisma/client/runtime -type f \
      \( -name "query_engine_bg.*.wasm-base64.*" -o -name "query_compiler_bg.*.wasm-base64.*" \) \
      ! -name "*postgresql*" -delete \
 && cp -a node_modules/prisma /export/prisma \
 && rm -f /export/prisma/libquery_engine-*

# --- runner -----------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PUPPETEER_EXECUTABLE_PATH=/opt/chrome-headless-shell/chrome-headless-shell

# Pustaka sistem untuk Chromium headless-shell.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates fonts-liberation fonts-dejavu-core \
      libasound2 libatk-bridge2.0-0 libatk1.0-0 libcups2 libdbus-1-3 \
      libdrm2 libgbm1 libglib2.0-0 libnspr4 libnss3 \
      libpango-1.0-0 libx11-6 libx11-xcb1 libxcb1 libxcomposite1 \
      libxcursor1 libxdamage1 libxext6 libxfixes3 libxi6 libxkbcommon0 \
      libxrandr2 libxrender1 libxss1 libxtst6 \
    && rm -rf /var/lib/apt/lists/*

# Chromium headless-shell dari tahap build.
COPY --from=build /opt/chs/chrome-headless-shell-linux64 /opt/chrome-headless-shell

# Server standalone + aset statis (sudah dipangkas di tahap build).
COPY --from=build /export/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# Prisma CLI (migrate deploy) + schema engine + client ter-generate.
COPY --from=build /app/prisma ./prisma
COPY --from=build /export/prisma ./node_modules/prisma
COPY --from=build /export/@prisma ./node_modules/@prisma

# Berkas lampiran KP: persist lewat volume compose.
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
VOLUME /app/uploads

EXPOSE 3000
# Migrasi idempoten (termasuk akun demo), lalu server standalone.
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && node server.js"]
