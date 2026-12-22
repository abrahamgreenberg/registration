# The public demo site: the real extension running in a web page.
# Build:  docker build -t registration .      Serves on port 8080.

FROM node:24-alpine AS build
WORKDIR /app
RUN npm install --global pnpm@11.17.0
COPY package.json pnpm-lock.yaml ./
# The postinstall step (wxt prepare) reads the config and sources, so copy
# them first; the dependency layer is cached until the lockfile changes.
COPY tsconfig.json wxt.config.ts ./
COPY src ./src
COPY public ./public
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY scripts/demo ./scripts/demo
RUN pnpm build && node scripts/demo/build-site.mjs

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist-demo /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
