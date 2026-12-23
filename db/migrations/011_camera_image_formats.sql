ALTER TABLE assets DROP CONSTRAINT assets_content_type_check;
ALTER TABLE assets ADD CONSTRAINT assets_content_type_check CHECK (content_type IN (
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'image/heic', 'image/heif', 'image/x-adobe-dng', 'image/x-canon-cr2',
  'image/x-canon-cr3', 'image/x-nikon-nef', 'image/x-sony-arw'
));
