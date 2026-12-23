ALTER TABLE accounts ADD COLUMN display_name text;
ALTER TABLE accounts ADD COLUMN email_verified_at timestamptz;
UPDATE accounts SET email_verified_at = created_at WHERE email_verified_at IS NULL;

CREATE TABLE account_challenges (
  token_hash char(64) PRIMARY KEY,
  email text NOT NULL CHECK (email = lower(email)),
  display_name text,
  purpose text NOT NULL CHECK (purpose IN ('signup', 'reset')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email, purpose)
);
CREATE INDEX account_challenges_expiry_idx ON account_challenges(expires_at);
