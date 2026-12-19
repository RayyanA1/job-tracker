import assert from 'node:assert/strict';
import { defaults, applicationSchema } from '@tracker/shared';
import { createPool } from '../apps/api/src/db/postgres.client.ts';
import { initializeDatabase } from '../apps/api/src/db/initialize.ts';
import { discoveryRepository } from '../apps/api/src/discovery/persistence/discovery.repository.ts';
import { createApplicationsRepository } from '../apps/api/src/applications/persistence/application.repository.ts';
import { titleMatch } from '../apps/api/src/discovery/entities/matching.ts';

const pool = createPool();
const db = await pool.connect();
try {
  await db.query('BEGIN');
  const schema = 'waymark_discovery_test_' + process.pid;
  await db.query('CREATE SCHEMA ' + schema);
  await db.query('SET LOCAL search_path TO ' + schema);
  await initializeDatabase(db);
  await initializeDatabase(db);
  const repo = discoveryRepository(db, 'local');
  const applications = createApplicationsRepository(db, 'local');
  const settings = { ...defaults, daily: true, web: false, ai: false };
  await repo.configure(settings);
  assert.deepEqual(await repo.settings(), settings);
  const started = new Date().toISOString();
  const run = {
    started,
    state: 'Running',
    added: 0,
    issues: [],
    checked: 0,
    funded: 0,
    calls: 0,
    boards: 0,
    finished: '',
  };
  assert.equal(await repo.begin(run, true), true);
  const next = { ...run, started: new Date(Date.now() + 1000).toISOString() };
  assert.equal(await repo.begin(next, false), false);
  await repo.update({ ...run, state: 'Complete', finished: started });
  assert.equal(await repo.begin(next, true), false);
  assert.equal(await repo.begin(next, false), true);
  const careers = 'https://example.org/careers';
  const input = applicationSchema.parse({
    company: 'Acme',
    role: 'Engineer',
    jobLink: careers + '/1',
    status: 'Discovered',
  });
  const details = {
    url: input.jobLink,
    apply: input.jobLink + '/apply',
    checked: started,
    source: careers,
    assessment: titleMatch(input),
    unread: true,
    closed: false,
    published: '',
  };
  await repo.add(input, details);
  const { id } = (await repo.load()).matches[0];
  assert.equal((await applications.find(id)).status, 'Discovered');
  await repo.read();
  assert.equal((await repo.load()).matches[0].unread, false);
  assert.equal(await repo.decide(id, 'Shortlisted'), true);
  assert.equal(await repo.decide(id, 'Dismissed'), false);
  await repo.check(id, true, started);
  assert.equal((await applications.find(id)).status, 'Shortlisted');
  assert.equal((await repo.load()).matches[0].closed, true);
  await repo.add(
    { ...input, jobLink: careers + '/2' },
    { ...details, url: careers + '/2' },
  );
  const second = (await repo.load()).matches.find((m) => m.id !== id);
  await repo.check(second.id, true, started);
  assert.equal((await applications.find(second.id)).status, 'Expired');
  await repo.reject('fixture');
  assert.ok((await repo.reviewed()).has('fixture'));
  console.log('Discovery database checks passed.');
} finally {
  await db.query('ROLLBACK');
  db.release();
  await pool.end();
}
