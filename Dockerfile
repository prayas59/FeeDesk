FROM node:24-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci

FROM dependencies AS source
COPY tsconfig.base.json ./
COPY apps ./apps

FROM source AS api-build
RUN npm run build -w @feedesk/api

FROM source AS api-tests
ENV NODE_ENV=test
CMD ["npm", "run", "test:integration"]

FROM source AS web-build
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @feedesk/web

FROM dependencies AS production-dependencies
RUN npm prune --omit=dev --no-audit

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

FROM runtime AS api
COPY --from=api-build /app/apps/api/dist ./apps/api/dist
EXPOSE 3001
CMD ["npm", "run", "start", "-w", "@feedesk/api"]

FROM runtime AS web
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=web-build /app/apps/web/.next ./apps/web/.next
COPY apps/web/next.config.mjs ./apps/web/next.config.mjs
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "@feedesk/web"]
