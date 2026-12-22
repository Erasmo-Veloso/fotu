-- Biometric records are worker-only. Never select these columns in public API projections.
ALTER TABLE assets ADD CONSTRAINT assets_event_id_id_unique UNIQUE (event_id, id);
ALTER TABLE events ADD COLUMN face_indexing_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE events ADD COLUMN face_biometric_processing_authorized boolean NOT NULL DEFAULT false;
ALTER TABLE events ADD COLUMN face_biometric_notice_version text;
ALTER TABLE events ADD COLUMN face_biometric_authorized_at timestamptz;
ALTER TABLE events ADD COLUMN face_biometric_authorized_by uuid REFERENCES accounts(id) ON DELETE RESTRICT;
ALTER TABLE events ADD CONSTRAINT events_face_biometric_authorization_check CHECK (
  NOT face_biometric_processing_authorized OR
  (face_biometric_notice_version IS NOT NULL AND face_biometric_authorized_at IS NOT NULL
    AND face_biometric_authorized_by IS NOT NULL)
);

-- Individual permission to submit a selfie/search is separate from event-wide
-- authorization to process faces found in uploaded event photos.
CREATE TABLE face_search_consents (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  participant_key text NOT NULL CHECK (length(participant_key) BETWEEN 1 AND 200),
  selfie_search_consented boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, participant_key)
);
CREATE TABLE face_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  face_index integer NOT NULL CHECK (face_index >= 0),
  provider text NOT NULL CHECK (length(provider) BETWEEN 1 AND 100),
  model_version text NOT NULL CHECK (length(model_version) BETWEEN 1 AND 200),
  model_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  embedding double precision[] NOT NULL CHECK (cardinality(embedding) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, asset_id, face_index),
  FOREIGN KEY (event_id, asset_id) REFERENCES assets(event_id, id) ON DELETE CASCADE
);
CREATE INDEX face_embeddings_event_idx ON face_embeddings(event_id);

CREATE TABLE face_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, id)
);
CREATE TABLE face_group_memberships (
  event_id uuid NOT NULL,
  group_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, asset_id),
  FOREIGN KEY (event_id, group_id) REFERENCES face_groups(event_id, id) ON DELETE CASCADE,
  FOREIGN KEY (event_id, asset_id) REFERENCES assets(event_id, id) ON DELETE CASCADE
);
CREATE INDEX face_group_memberships_asset_idx ON face_group_memberships(event_id, asset_id);
