-- Public, event-scoped selfie searches are transient and never create accounts/sessions.
CREATE TABLE face_search_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  consented_at timestamptz NOT NULL,
  consent_notice_version text NOT NULL CHECK (length(consent_notice_version) BETWEEN 1 AND 120),
  result_status text CHECK (result_status IN ('matches', 'no_results', 'ambiguous')),
  results jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  CHECK (expires_at > created_at),
  CHECK (results IS NULL OR jsonb_typeof(results) = 'array')
);
CREATE INDEX face_search_sessions_expiry_idx ON face_search_sessions(expires_at);
CREATE INDEX face_search_sessions_event_idx ON face_search_sessions(event_id, id);

-- Thresholds are cosine similarities and stay within the provider's [0,1] range.
ALTER TABLE events ADD COLUMN face_search_threshold double precision NOT NULL DEFAULT 0.55
  CHECK (face_search_threshold >= 0 AND face_search_threshold <= 1);
