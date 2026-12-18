import { expect, it } from 'vitest';
import {
  applicationSchema,
  emptyCareer,
  type Application,
} from '@tracker/shared';
import { agenda, openRoles, localDate } from './pipeline';
function item(status: Application['status'], role = 'Developer'): Application {
  return {
    ...applicationSchema.parse({ company: 'Acme', role, status }),
    id: role,
    updatedAt: '2026-12-01',
  };
}
it('ranks priority titles ahead of ratings and excludes archived and submitted roles', () => {
  const lead = item('Discovered', 'Senior Solutions Engineer');
  const top = { ...item('Shortlisted'), rating: 5 };
  const others = [
    item('Dismissed'),
    item('Expired'),
    item('Applied'),
    item('Offer'),
  ];
  expect(
    openRoles([top, ...others, lead], {
      ...emptyCareer,
      priorityRoles: ['solutions engineer'],
    }),
  ).toEqual([lead, top]);
});
it('orders outstanding tasks and future interviews without repeating deadlines after applying', () => {
  const a = {
    ...item('Preparing'),
    deadline: '2027-01-01',
    nextAction: 'Review CV',
  };
  const b = {
    ...item('Interviewing'),
    deadline: '2026-12-15',
    stages: ['Scheduled', 'Cancelled', 'Completed'].map((status) => ({
      id: status,
      status: status as 'Scheduled' | 'Cancelled' | 'Completed',
      date: '2027-01-02',
      name: status,
      summary: '',
      notes: '',
    })),
  };
  expect(
    agenda([a, b, { ...a, status: 'Dismissed' }], '2027-01-01').map(
      (t) => t.text,
    ),
  ).toEqual(['Apply for Developer', 'Scheduled', 'Review CV']);
  expect(localDate(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
});
