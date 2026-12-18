import { expect, it, vi } from 'vitest';
import { emptyCareer } from '@tracker/shared';
import { json, startApi } from '../../app.test-helpers.ts';

it('validates goals and saves preferences for the local profile', async () => {
  const goals = {
    ...emptyCareer,
    priorityRoles: ['Engineer'],
    startMonth: '2027-02',
  };
  const query = vi.fn().mockResolvedValue({ rows: [{ document: goals }] });
  const request = await startApi(query);
  expect(
    (await request('/career', json('PUT', { ...goals, startMonth: '2027-13' })))
      .status,
  ).toBe(400);
  expect(query).not.toHaveBeenCalled();
  expect(await (await request('/career', json('PUT', goals))).json()).toEqual(
    goals,
  );
  expect(query.mock.calls[0]![1]).toEqual(['local', goals]);
  expect(await (await request('/career')).json()).toEqual(goals);
});
it('validates profile facts and rejects stale edits', async () => {
  const query = vi.fn().mockResolvedValue({ rowCount: 0 });
  const request = await startApi(query);
  const previous = { name: 'Original' };
  const save = (profile: unknown) =>
    request('/cvs/profile', json('PUT', { previous, profile }));
  expect(
    (await save({ entries: [{ id: 'job', name: 'Acme', kind: 'role' }] }))
      .status,
  ).toBe(422);
  expect(query).not.toHaveBeenCalled();
  expect((await save({ name: 'Updated' })).status).toBe(409);
  expect(query.mock.calls[0]![1][2]).toEqual(previous);
});
