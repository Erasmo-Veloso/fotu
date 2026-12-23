ALTER TABLE assets ADD COLUMN source_provider text;
ALTER TABLE assets ADD COLUMN source_file_id text;
ALTER TABLE assets ADD CONSTRAINT assets_source_pair CHECK (
  (source_provider IS NULL AND source_file_id IS NULL) OR
  (source_provider IS NOT NULL AND source_file_id IS NOT NULL AND source_provider = 'google_drive' AND length(source_file_id) BETWEEN 1 AND 200)
);
CREATE UNIQUE INDEX assets_event_source_unique ON assets(event_id, source_provider, source_file_id)
  WHERE source_provider IS NOT NULL;
