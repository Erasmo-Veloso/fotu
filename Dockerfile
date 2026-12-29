ARG NODE_BASE
FROM ${NODE_BASE} AS deps
ARG NODE_BASE
RUN case "$NODE_BASE" in *@sha256:*) ;; *) echo 'NODE_BASE must be pinned by digest' >&2; exit 1;; esac
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

ARG NODE_BASE
FROM ${NODE_BASE} AS build
ARG NODE_BASE
RUN case "$NODE_BASE" in *@sha256:*) ;; *) echo 'NODE_BASE must be pinned by digest' >&2; exit 1;; esac
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

ARG NODE_BASE
FROM ${NODE_BASE} AS runtime
ARG NODE_BASE
RUN case "$NODE_BASE" in *@sha256:*) ;; *) echo 'NODE_BASE must be pinned by digest' >&2; exit 1;; esac
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN addgroup -S -g 1001 fotu && adduser -S -u 1001 -G fotu fotu
COPY --from=build --chown=fotu:fotu /app/.next/standalone ./
COPY --from=build --chown=fotu:fotu /app/.next/static ./.next/static
USER fotu
EXPOSE 3000
CMD ["node", "server.js"]
