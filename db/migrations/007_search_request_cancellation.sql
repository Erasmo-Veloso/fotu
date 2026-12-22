ALTER TABLE face_search_sessions ADD COLUMN request_id uuid;
ALTER TABLE face_search_sessions ADD COLUMN cancelled_at timestamptz;
CREATE UNIQUE INDEX face_search_sessions_event_request_idx ON face_search_sessions(event_id, request_id) WHERE request_id IS NOT NULL;

CREATE TABLE face_search_cancellations (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (event_id, request_id)
);
CREATE INDEX face_search_cancellations_expiry_idx ON face_search_cancellations(expires_at);
