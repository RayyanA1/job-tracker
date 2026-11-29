import { afterEach, expect, it, vi } from 'vitest';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveProfileEntry, loadProfile } from './cv-profile.store.ts';
afterEach(() => vi.unstubAllEnvs());
it('serializes simultaneous additions and retrying a promotion preserves one entry', async () => {
  const root = await mkdtemp(join(tmpdir(), 'cv-profile-write-'));
  vi.stubEnv('CV_PROFILE_DIR', root);
  const entry = (id: string) => ({
    id,
    kind: 'project' as const,
    name: id,
    fields: { Contribution: 'I ran the project.' },
    skills: [],
    evidence: [],
  });
  try {
    await Promise.all(
      ['first', 'second', 'first'].map((id) =>
        saveProfileEntry('owner', entry(id)),
      ),
    );
    const saved = await loadProfile('owner');
    expect(
      saved.entries
        .filter((e) => ['first', 'second'].includes(e.id))
        .map((e) => e.id)
        .sort(),
    ).toEqual(['first', 'second']);
    expect((await stat(join(root, 'owner', 'profile.json'))).mode & 0o777).toBe(
      0o600,
    );
    expect(
      (await loadProfile('other')).entries.find((e) => e.id === 'first'),
    ).toBeUndefined();
    await expect(
      saveProfileEntry('owner', { ...entry('bad'), kind: 'achievement' }),
    ).rejects.toThrow('parent role');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
