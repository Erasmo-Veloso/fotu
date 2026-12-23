ALTER TABLE assets DROP CONSTRAINT assets_size_bytes_check;
ALTER TABLE assets ADD CONSTRAINT assets_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 52428800);
