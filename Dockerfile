# syntax = docker/dockerfile:1

# 2 bosqichli (build + final): SnapDeploy'ning bepul "Small" (512 MB) konteyneri
# ko'pi bilan 2 bosqichga ruxsat beradi. Fly.io va Render uchun ham xuddi shu fayl.
# Node versiyasini kerak bo'lsa o'zgartiring.
ARG NODE_VERSION=22.21.1

# --- 1) Build: bog'liqliklar va Prisma Client ---
FROM node:${NODE_VERSION}-slim AS build

LABEL fly_launch_runtime="Node.js/Prisma"

ENV NODE_ENV="production"
WORKDIR /app

# Prisma uchun openssl kerak
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y openssl && \
    rm -rf /var/lib/apt/lists /var/cache/apt/archives

# Node modullar
COPY package-lock.json package.json ./
RUN npm ci

# Prisma Client
COPY prisma ./prisma
RUN npx prisma generate

# Ilova kodi
COPY . .

# --- 2) Final: ishga tushiriladigan image ---
FROM node:${NODE_VERSION}-slim

ENV NODE_ENV="production"
WORKDIR /app

RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y openssl && \
    rm -rf /var/lib/apt/lists /var/cache/apt/archives

COPY --from=build --chown=node:node /app /app

EXPOSE 3000
USER node
CMD [ "npm", "run", "start" ]
