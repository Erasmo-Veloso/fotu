ARG PYTHON_BASE
FROM ${PYTHON_BASE} AS build
ARG PYTHON_BASE
RUN case "$PYTHON_BASE" in *@sha256:*) ;; *) echo 'PYTHON_BASE must be pinned by digest' >&2; exit 1;; esac
WORKDIR /build
RUN pip install --no-cache-dir uv==0.6.14
COPY pyproject.toml uv.lock ./
COPY src ./src
RUN uv sync --locked --no-dev

ARG PYTHON_BASE
FROM ${PYTHON_BASE} AS runtime
ARG PYTHON_BASE
RUN case "$PYTHON_BASE" in *@sha256:*) ;; *) echo 'PYTHON_BASE must be pinned by digest' >&2; exit 1;; esac
ENV PATH="/app/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN useradd --system --uid 10001 --create-home fotu
COPY --from=build --chown=fotu /build/.venv ./.venv
USER fotu
CMD ["fotu-worker"]
