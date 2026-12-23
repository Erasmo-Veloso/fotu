ALTER TABLE events ADD COLUMN public_gallery_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE events ADD COLUMN public_gallery_authorized_at timestamptz;
ALTER TABLE events ADD COLUMN public_gallery_authorized_by uuid REFERENCES accounts(id) ON DELETE RESTRICT;
ALTER TABLE events ADD CONSTRAINT events_public_gallery_authorization_check CHECK (
  NOT public_gallery_enabled OR
  (public_gallery_authorized_at IS NOT NULL AND public_gallery_authorized_by IS NOT NULL)
);
