import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { careerSchema, emptyCareer, type Career } from '@tracker/shared';
import { profileDirectory } from '../../cvs/persistence/cv-storage-paths.ts';

export function createCareerRepository(pool: Pool, owner: string) {
  return {
    async get(): Promise<Career> {
      const result = await pool.query<{ document: Career }>(
        'SELECT document FROM career_preferences WHERE owner_id=$1',
        [owner],
      );
      if (result.rows[0]) return result.rows[0].document;
      try {
        const json = await readFile(
          join(profileDirectory(owner), 'career.json'),
          'utf8',
        );
        return careerSchema.parse({ ...emptyCareer, ...JSON.parse(json) });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          return emptyCareer;
        throw error;
      }
    },
    async save(value: Career) {
      await pool.query(
        'INSERT INTO career_preferences(owner_id,document) VALUES ($1,$2) ON CONFLICT(owner_id) DO UPDATE SET document=excluded.document',
        [owner, value],
      );
      return value;
    },
  };
}
