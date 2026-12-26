FROM node:22-bookworm-slim AS node-runtime

FROM python:3.12-slim-bookworm AS python-dependencies
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libgl1 libglib2.0-0 libgomp1 && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir uv
COPY worker/pyproject.toml worker/uv.lock ./worker/
COPY worker/src ./worker/src
RUN uv sync --locked --directory worker --extra production --extra imaging

FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
WORKDIR /app
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID
COPY . .
RUN npm run build

FROM python-dependencies AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PATH="/app/worker/.venv/bin:${PATH}"
WORKDIR /app
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=build --chown=1000:1000 /app/.next/standalone ./
COPY --from=build --chown=1000:1000 /app/.next/static ./.next/static
COPY --from=build --chown=1000:1000 /app/public ./public
COPY --from=build --chown=1000:1000 /app/db ./db
COPY --from=build --chown=1000:1000 /app/scripts/migrate.mjs ./scripts/migrate.mjs
COPY --from=build --chown=1000:1000 /app/scripts/fetch-face-models.py ./scripts/fetch-face-models.py
COPY --from=python-dependencies --chown=1000:1000 /app/worker ./worker
RUN install -d -o 1000 -g 1000 /app/worker/models && useradd --uid 1000 --create-home fotu && chown -R fotu:fotu /app
USER fotu
EXPOSE 3000 8081
CMD ["sh", "-c", "node scripts/migrate.mjs && node server.js"]
