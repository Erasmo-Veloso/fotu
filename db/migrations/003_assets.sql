CREATE TABLE assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  object_key text NOT NULL UNIQUE,
  staging_key text NOT NULL UNIQUE,
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'uploaded', 'rejected', 'cleaning')),
  is_public boolean NOT NULL DEFAULT false CHECK (is_public = false),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  cleanup_started_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assets_event_created_idx ON assets(event_id, created_at DESC);
CREATE INDEX assets_account_event_idx ON assets(account_id, event_id);
