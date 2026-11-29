import { rename, rmdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import type { CvProfileEntry } from '@tracker/shared';
import { CvError } from '../cv.errors.ts';
import { randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseProfileJson } from '../entities/cv-profile.entity.ts';
import { profileDirectory } from './cv-storage-paths.ts';

const template = new URL(
  '../../../../../cv-profile.template.json',
  import.meta.url,
);

async function readOptional(path: string) {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}

export async function loadProfile(owner: string) {
  const directory = profileDirectory(owner);
  const path = join(directory, 'profile.json');
  const existing = await readOptional(path);
  if (existing !== undefined) return parseProfileJson(existing);

  const profile = parseProfileJson(await readFile(template, 'utf8'));

  await mkdir(directory, { recursive: true, mode: 0o700 });
  const pending = join(directory, `.profile-${randomUUID()}.json`);
  await writeFile(pending, JSON.stringify(profile, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  try {
    // Publish the complete file only if another request hasn't created it.
    await link(pending, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    return parseProfileJson(await readFile(path, 'utf8'));
  } finally {
    await rm(pending, { force: true });
  }
  return profile;
}

export async function saveProfileEntry(owner: string, entry: CvProfileEntry) {
  await loadProfile(owner);
  const directory = profileDirectory(owner);
  const path = join(directory, 'profile.json');
  const lock = join(directory, '.profile-write-lock');
  let acquired = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      await mkdir(lock, { mode: 0o700 });
      acquired = true;
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      await delay(25);
    }
  }
  if (!acquired)
    throw new CvError('conflict', 'Profile is busy. Retry the save.');
  const temporary = join(directory, '.profile-' + randomUUID() + '.json');
  try {
    const original = await readFile(path, 'utf8');
    const profile = parseProfileJson(original);
    const existing = profile.entries.find((e) => e.id === entry.id);
    if (existing) {
      if (existing.fields.Contribution !== entry.fields.Contribution)
        throw new CvError('conflict', 'The saved profile entry has changed.');
      return existing;
    }
    const json =
      JSON.stringify(
        { ...profile, entries: [...profile.entries, entry] },
        null,
        2,
      ) + '\n';
    parseProfileJson(json);
    await writeFile(temporary, json, { flag: 'wx', mode: 0o600 });
    if ((await readFile(path, 'utf8')) !== original)
      throw new CvError(
        'conflict',
        'The profile changed during saving. Retry with the latest profile.',
      );
    await rename(temporary, path);
    return entry;
  } finally {
    try {
      await rm(temporary, { force: true });
    } finally {
      await rmdir(lock);
    }
  }
}
