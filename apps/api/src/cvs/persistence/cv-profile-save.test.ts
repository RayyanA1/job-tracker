import type { Pool } from 'pg';
import { expect, it, vi } from 'vitest';
import { loadProfile, saveProfileEntry } from './cv-profile.store.ts';

it('reads the stored profile and rolls back an invalid addition', async () => {
  const document = { name: 'Saved', entries: [] };
  const rows = [{ document }];
  const client = {
    query: vi.fn().mockResolvedValue({ rows }),
    release: vi.fn(),
  };
  const pool = {
    query: vi.fn().mockResolvedValue({ rows }),
    connect: async () => client,
  } as unknown as Pool;
  expect(await loadProfile(pool, 'local')).toEqual(document);
  await expect(
    saveProfileEntry(pool, 'local', {
      id: 'achievement',
      kind: 'achievement',
      name: 'Achievement',
      fields: { Contribution: 'Delivered project' },
      skills: [],
      evidence: [],
    }),
  ).rejects.toThrow('parent role');
  expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
  expect(client.release).toHaveBeenCalledOnce();
});
