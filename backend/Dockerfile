FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build?schema=public npx prisma generate --config prisma7.config.ts
RUN npm run build

FROM build AS migration
ENV NODE_ENV=production

FROM node:24-bookworm-slim AS production-dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/generated/prisma ./src/generated/prisma
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma7.config.ts ./prisma7.config.ts
COPY --from=build /app/docker-entrypoint.mjs ./docker-entrypoint.mjs
COPY package.json ./package.json

EXPOSE 3000
ENTRYPOINT ["node", "docker-entrypoint.mjs"]
CMD ["serve"]
