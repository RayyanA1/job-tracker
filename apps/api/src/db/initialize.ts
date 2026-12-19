import type { Pool } from 'pg';

export async function initializeDatabase(pool: Pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS cv_profiles (
    owner_id text PRIMARY KEY, document jsonb NOT NULL
  )`);
  await pool.query(
    `CREATE TABLE IF NOT EXISTS applications (id uuid PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`,
  );
  await pool.query(`
    ALTER TABLE applications ADD COLUMN IF NOT EXISTS owner_id text NOT NULL DEFAULT 'local';
    CREATE UNIQUE INDEX IF NOT EXISTS applications_id_owner ON applications (id, owner_id);
    CREATE TABLE IF NOT EXISTS career_preferences (
      owner_id text PRIMARY KEY, document jsonb NOT NULL
    );
    CREATE TABLE IF NOT EXISTS discovery_settings (id boolean PRIMARY KEY DEFAULT true CHECK(id), data jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS discovery_runs (started timestamptz PRIMARY KEY, data jsonb NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS one_discovery_run ON discovery_runs ((data->>'state')) WHERE data->>'state'='Running';
    CREATE TABLE IF NOT EXISTS discovery_companies (careers text PRIMARY KEY, data jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS discovery_reviews (fingerprint text PRIMARY KEY, reviewed timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS discovery_matches (id uuid PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE, data jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS cv_versions (
      id uuid PRIMARY KEY,
      owner_id text NOT NULL,
      metadata jsonb NOT NULL,
      document jsonb,
      saved boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, owner_id)
    );
    CREATE TABLE IF NOT EXISTS cv_sessions (
      id uuid PRIMARY KEY, owner_id text NOT NULL, posting jsonb NOT NULL,
      profile jsonb NOT NULL, requirements jsonb NOT NULL, rubric integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner_id,id)
    );
    ALTER TABLE cv_versions ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES cv_sessions(id),
      ADD COLUMN IF NOT EXISTS revision integer, ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES cv_versions(id),
      ADD COLUMN IF NOT EXISTS trimmed boolean, ADD COLUMN IF NOT EXISTS assessment jsonb;
    ALTER TABLE cv_versions ADD COLUMN IF NOT EXISTS request_id uuid, ADD COLUMN IF NOT EXISTS details jsonb;
    CREATE UNIQUE INDEX IF NOT EXISTS cv_session_requests ON cv_versions(owner_id,session_id,request_id);
    CREATE UNIQUE INDEX IF NOT EXISTS cv_session_revisions ON cv_versions(owner_id,session_id,revision);
    CREATE TABLE IF NOT EXISTS application_cv_links (
      application_id uuid NOT NULL,
      owner_id text NOT NULL,
      cv_id uuid NOT NULL,
      PRIMARY KEY (application_id, owner_id),
      FOREIGN KEY (application_id, owner_id) REFERENCES applications (id, owner_id) ON DELETE CASCADE,
      FOREIGN KEY (cv_id, owner_id) REFERENCES cv_versions (id, owner_id)
    );
  `);
}
