# VPS deployment

The production Compose stack runs the Fotu web app, PostgreSQL, Redis, private MinIO storage, both Python workers and Caddy. The pinned MinIO and client images come from a community build of MinIO's archived source, as upstream no longer publishes its community Docker images. Only Caddy publishes host ports. Its `X-Real-IP` header is used by the application for request limits.

## DNS and HTTPS

Create an `A` record for the app hostname and another for the storage hostname. Both must resolve to this VPS. Allow inbound TCP 80 and 443 in the provider firewall. Caddy obtains and renews the TLS certificates automatically.

A temporary hostname for a preview is `<VPS-IP>.sslip.io`, with `storage.<VPS-IP>.sslip.io` for object storage. This provides HTTPS for a preview. Use a domain you control before inviting photographers. Google Drive consent and production email sending need their own external configuration and verification.

## Install and configure

Install Docker Engine with the Compose plugin on Ubuntu 24.04. Clone the Fotu repository and run the following from its root directory.

```bash
cp deploy/.env.production.example deploy/.env.production
```

Edit `deploy/.env.production`. Set `APP_HOST`, `STORAGE_HOST`, an operational `ACME_EMAIL`, the Google OAuth client ID, and long random passwords/tokens. Generate secrets with `openssl rand -hex 32`. Keep this file private. It is ignored by Git.

After the app hostname is decided, add `https://<APP_HOST>` to the Google OAuth client's authorised JavaScript origins. Add the host to the OAuth consent configuration and use the authorised test user while the app remains in testing. The app requests `drive.readonly`; public distribution can require Google's restricted-scope review.

The default S3-compatible store is the private MinIO service in this stack. To use Cloudflare R2 instead, set `S3_ENDPOINT` to the account's R2 S3 API endpoint, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_REGION=auto`. Keep the R2 bucket private and configure bucket CORS to allow only `https://<APP_HOST>` with `PUT`, `GET`, and `HEAD` methods and the `content-type` header. The app uploads with short-lived signed `PUT` URLs.

Set `RESEND_API_KEY` and `FOTU_MAIL_FROM` after verifying a sender domain with Resend. Without those values, production account registration and password recovery cannot send email.

Build the image, download the face models into the persistent Docker volume, then start the stack.

```bash
docker compose --env-file deploy/.env.production -f deploy/compose.yaml build
docker compose --env-file deploy/.env.production -f deploy/compose.yaml --profile model-setup run --rm fetch-models
docker compose --env-file deploy/.env.production -f deploy/compose.yaml up -d
docker compose --env-file deploy/.env.production -f deploy/compose.yaml ps
```

The web service applies numbered SQL migrations once before starting. PostgreSQL, Redis, MinIO, models and Caddy certificates use persistent Docker volumes. Back up the PostgreSQL database and any local MinIO data to a location outside this VPS before uploading real events. A VPS disk by itself is not a backup.

Inspect logs with `docker compose --env-file deploy/.env.production -f deploy/compose.yaml logs -f web face-index face-search caddy`. Do not publish port 3000, 5432, 6379, 9000, 9001 or 8081 directly.
