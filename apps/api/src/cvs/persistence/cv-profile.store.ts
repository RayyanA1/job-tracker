import type { Pool } from 'pg';
import type { CvProfile, CvProfileEntry } from '@tracker/shared';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CvError } from '../cv.errors.ts';
import { parseProfileJson } from '../entities/cv-profile.entity.ts';
import { profileDirectory } from './cv-storage-paths.ts';

export async function loadProfile(
  pool: Pool,
  owner: string,
): Promise<CvProfile> {
  const select = 'SELECT document FROM cv_profiles WHERE owner_id=$1';
  const existing = await pool.query<{ document: CvProfile }>(select, [owner]);
  if (existing.rows[0]) return existing.rows[0].document;

  let json: string;
  try {
    json = await readFile(
      join(profileDirectory(owner), 'profile.json'),
      'utf8',
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    json = await readFile(
      new URL('../../../../../cv-profile.template.json', import.meta.url),
      'utf8',
    );
  }
  const profile = parseProfileJson(json);
  await pool.query(
    'INSERT INTO cv_profiles(owner_id, document) VALUES ($1,$2) ON CONFLICT DO NOTHING',
    [owner, profile],
  );
  return (await pool.query<{ document: CvProfile }>(select, [owner])).rows[0]!
    .document;
}

export async function saveProfileEntry(
  pool: Pool,
  owner: string,
  entry: CvProfileEntry,
) {
  await loadProfile(pool, owner);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{ document: CvProfile }>(
      'SELECT document FROM cv_profiles WHERE owner_id=$1 FOR UPDATE',
      [owner],
    );
    const profile = result.rows[0]!.document;
    const existing = profile.entries.find((item) => item.id === entry.id);
    if (existing && existing.fields.Contribution !== entry.fields.Contribution)
      throw new CvError('conflict', 'The saved profile entry has changed.');
    if (!existing) {
      const updated = parseProfileJson(
        JSON.stringify({ ...profile, entries: [...profile.entries, entry] }),
      );
      await client.query(
        'UPDATE cv_profiles SET document=$2 WHERE owner_id=$1',
        [owner, updated],
      );
    }
    await client.query('COMMIT');
    return existing ?? entry;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function replaceProfile(
  pool: Pool,
  owner: string,
  previous: CvProfile,
  profile: CvProfile,
) {
  const result = await pool.query(
    'UPDATE cv_profiles SET document=$2 WHERE owner_id=$1 AND document=$3::jsonb RETURNING owner_id',
    [owner, profile, previous],
  );
  if (!result.rowCount)
    throw new CvError(
      'conflict',
      'Your profile has changed. Reload before editing again.',
    );
  return profile;
}
