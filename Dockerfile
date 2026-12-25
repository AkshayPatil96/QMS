# The API and its database migrations, for DigitalOcean App Platform.
# See docs/deployment.md. Keep the Node version equal to .nvmrc.
FROM node:24.22.1-alpine AS build
ENV CI=true
RUN npm install --global pnpm@11.28.8
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter "@qms/api..."
RUN pnpm --filter @qms/database db:generate && pnpm --filter "@qms/api..." run build
# Install again without the build tools, from the files already downloaded.
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules \
  && pnpm install --prod --offline --frozen-lockfile --filter "@qms/api..."

FROM node:24.22.1-alpine
# Prisma's migration engine needs OpenSSL.
RUN apk add --no-cache openssl
WORKDIR /app
COPY --from=build /app .
ENV NODE_ENV=production
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
