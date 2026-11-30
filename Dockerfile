FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci
COPY . .
FROM build AS api
ENV NODE_ENV=production
EXPOSE 3001
CMD ["npm", "start", "-w", "@tracker/api"]

FROM build AS frontend-build
RUN npm run build

FROM caddy:2-alpine AS web
COPY --from=frontend-build /app/apps/web/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
