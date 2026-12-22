# Reproducible deploy and operations

## Local checks

Use Node 22.15.0 (`.nvmrc`) and npm 10.9.2, Python 3.12.8, and uv 0.6.14. Run `npm ci`; worker dependencies are exactly resolved by `worker/uv.lock` with `uv sync --locked`. Resolve reviewed Node 22.15.0 Alpine and Python 3.12.8 slim Bookworm base images to registry digests, then build with `docker build --pull=false --build-arg NODE_BASE='node:22.15.0-alpine3.21@sha256:<verified-digest>' -t fotu-web:pilot -f Dockerfile .` and `docker build --pull=false --build-arg PYTHON_BASE='python:3.12.8-slim-bookworm@sha256:<verified-digest>' -t fotu-worker:pilot -f worker/Dockerfile worker`. Digest placeholders must be replaced with verified values. Dockerfiles reject tag-only base references and install from lockfiles. Record the resulting pushed image digest; never deploy a mutable tag.

Record source commit, tool versions, model artifact SHA-256/provenance, image digest and config revision in the restricted evidence index. Verify build once, push to a private registry, promote the same digest across environments. Rollback by redeploying the previous approved digest and matching config/database compatibility; record operator/time and perform health and smoke checks after rollback.

## AWS/ECS production requirements

These are operator setup tasks, not configured credentials or a claim of production readiness. Use separate least-privilege task roles: web access only to required database/cache and scoped object operations; worker access only to its queue, required object prefixes and model artifact. Keep secrets in AWS Secrets Manager or SSM Parameter Store and inject via ECS secret references. Do not put secret values in task definitions, environment files, image layers, logs or this repository. Restrict KMS key use, registry pull, network egress, security groups and operator deploy permissions. Enable encrypted RDS/S3/queues/log groups, lifecycle and deletion policies, CloudTrail and alarms. Review cross-region transfer and data residency with Angola counsel before any transfer. Pin task image by `@sha256:` digest; restrict task-definition changes and deployment to reviewed identities.

## Verification commands

- Structured redacted log allowlist: `printf '%s\n' '{"event":"pilot_check","status":"ok","duration_ms":12,"service":"web","version":"<commit>"}' | node scripts/redacted-log.mjs`. A field such as `email`, `token`, `photo`, or `embedding` must exit 2.
- Health: `HEALTH_URL=http://127.0.0.1:3000/api/health scripts/check-health.sh`. The endpoint must return JSON `{"status":"ok"}` or `{"status":"healthy"}`; if absent, deployment is NO-GO until implemented and tested.
- Alert thresholds: `node scripts/check-metrics.mjs /secure/path/aggregate-metrics.json ops/metrics-limits.example.json`. Input contains only aggregate `error_rate`, `inconclusive_rate`, and `latency_p95_ms`. Example thresholds are placeholders and must be approved before pilot; failed or missing metrics are NO-GO.
- PostgreSQL backup/archive verification: `DATABASE_URL="$DATABASE_URL" BACKUP_FILE=/secure/path/fotu.dump scripts/verify-backup.sh`. For a destructive restore test, additionally set `RESTORE_DATABASE_URL` only to a disposable database whose name contains `fotu_restore_check`; the script drops that database's public schema. `pg_restore --list` alone is not a restore test.

Never pass live data through shell history, command logs or CI. Ensure PostgreSQL client binaries exist. A failed/missing archive, failed restore, health/alert check, redaction check or evidence record blocks GO. Production backup retention, RPO/RTO, restore isolation and deletion reconciliation require documented AWS configuration and a witnessed restore before pilot.
