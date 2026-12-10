FROM node:26.14.0-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci

COPY . .
RUN npm run build --workspace=@ai-calendar/web \
  && npm run build --workspace=@ai-calendar/api

FROM node:26.14.0-bookworm-slim AS runtime

ENV NODE_ENV=production \
    HOST=0.0.0.0

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --omit=dev --workspace=@ai-calendar/api --include-workspace-root=false --ignore-scripts

COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist

USER node

EXPOSE 3000

CMD ["node", "apps/api/dist/server.js"]
