# ─────────────────────────────────────────────
# ClaimIQ AI — Backend image
# Multi-stage: builder installs deps, runtime
# ships a minimal image without build toolchain.
# ─────────────────────────────────────────────

FROM python:3.14-slim AS builder
WORKDIR /build

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential libpq-dev curl \
 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --user -r requirements.txt gunicorn


# ───── Runtime ─────
FROM python:3.14-slim AS runtime
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH=/home/app/.local/bin:$PATH

# Runtime libs only — no compilers
RUN apt-get update && apt-get install -y --no-install-recommends \
      libpq5 curl \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd -r app && useradd -r -g app -m -d /home/app app

COPY --from=builder /root/.local /home/app/.local
COPY --chown=app:app app ./app
COPY --chown=app:app migrations ./migrations
COPY --chown=app:app seed_data.py ./seed_data.py

USER app
EXPOSE 8013

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s \
  CMD curl -fsS http://localhost:8013/health || exit 1

# gunicorn + uvicorn workers. Workers = 2*CPU+1 is the standard heuristic;
# pin to 4 here so memory is predictable and override in your orchestrator.
CMD ["gunicorn", "app.main:app", \
     "-k", "uvicorn.workers.UvicornWorker", \
     "-b", "0.0.0.0:8013", \
     "--workers", "4", \
     "--timeout", "60", \
     "--access-logfile", "-", "--error-logfile", "-"]
