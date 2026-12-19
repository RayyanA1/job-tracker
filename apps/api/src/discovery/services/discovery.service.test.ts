import { it, expect, vi } from 'vitest';
import {
  defaults,
  emptyCareer,
  applicationSchema,
  type SearchRun,
  type Match,
  type Application,
  type CvProfile,
} from '@tracker/shared';
import { discoveryService } from './discovery.service.ts';
import {
  rank,
  safeMatch,
  titleMatch,
  duplicate,
} from '../entities/matching.ts';
import type { DiscoveryRepository } from '../persistence/discovery.repository.ts';

const company = {
  name: 'Acme',
  careers: 'https://jobs.ashbyhq.com/acme',
  website: 'https://acme.example',
  announcement: 'https://news.example/acme',
  stage: 'Seed',
  amount: '$5M',
  date: new Date().toISOString().slice(0, 10),
  investors: '',
  size: '',
  product: 'Cloud',
  evidence: 'Acme raises $5M in Seed funding',
};
const job = {
  ...company,
  title: 'Solutions Engineer',
  description: 'Technical demos',
  location: 'Remote UK',
  pay: '',
  url: company.careers + '/1',
  apply: company.careers + '/1/apply',
  published: '',
};
const assessment = {
  ...titleMatch(job),
  strong: true,
  eligible: true,
  priority: 5,
  evidence: 'Remote UK',
  index: 0,
};
const career = {
  ...emptyCareer,
  priorityRoles: ['Solutions Engineer'],
  location: 'UK',
  workMode: 'Remote only' as const,
};
const match: Match = {
  id: 'a',
  assessment,
  apply: job.apply,
  url: job.url,
  source: job.careers,
  published: '',
  closed: false,
  unread: true,
  checked: '',
};
function setup() {
  const settings = { ...defaults, boards: [] };
  const data = {
    settings,
    companies: [],
    matches: [] as Match[],
    runs: [],
    hasKey: true,
  };
  const seen: Application[] = [];
  const repo: DiscoveryRepository = {
    load: async () => data,
    settings: async () => settings,
    reviewed: async () => new Set(),
    begin: vi.fn(async () => true),
    update: vi.fn(),
    add: vi.fn(),
    configure: vi.fn(),
    reject: vi.fn(),
    read: vi.fn(),
    funded: vi.fn(),
    decide: vi.fn(),
    check: vi.fn(),
  };
  const run: SearchRun = {
    started: new Date().toISOString(),
    finished: '',
    issues: [],
    added: 0,
    boards: 0,
    calls: 0,
    checked: 0,
    funded: 0,
    state: 'Running',
  };
  const providers = {
    getJobs: vi.fn(async () => ({ jobs: [job, job], complete: true })),
    announcement: vi.fn(async () => ({
      url: company.announcement,
      page: company.evidence + ' ' + company.date,
    })),
    employerPage: vi.fn(async () => company.careers),
    assess: vi.fn(async () => [assessment]),
    findBoards: vi.fn(async () => ({ values: [], grounded: true, skipped: 0 })),
    findFunding: vi.fn(async () => ({
      values: [company],
      reports: [],
      skipped: 0,
      grounded: true,
    })),
  };
  const service = discoveryService(
    repo,
    async () => career,
    async () => ({ entries: [], background: '' }) as unknown as CvProfile,
    async () => seen,
    providers,
  );
  return { repo, providers, run, data, seen, service };
}
it('links a confirmed funding event to a single ranked vacancy and preserves direct apply', async () => {
  const { service, run, repo, providers } = setup();
  expect(await service.start(true)).toBe(false);
  expect(repo.begin).not.toHaveBeenCalled();
  await service.execute(run);
  expect(run).toMatchObject({
    added: 1,
    boards: 1,
    funded: 1,
    state: 'Complete',
    calls: 3,
  });
  expect(providers.assess.mock.calls[0]).toMatchObject([
    [job],
    career,
    expect.anything(),
    [expect.objectContaining({ name: 'Acme' })],
  ]);
  expect(repo.add).toHaveBeenCalledWith(
    expect.objectContaining({ status: 'Discovered', role: job.title }),
    expect.objectContaining({ apply: job.apply, unread: true }),
  );
});
it('never presents a funding report alone as an opening', async () => {
  const { service, run, repo, providers } = setup();
  providers.getJobs.mockResolvedValue({ jobs: [], complete: true });
  await service.execute(run);
  expect(repo.funded).toHaveBeenCalledOnce();
  expect(repo.add).not.toHaveBeenCalled();
});
it('excludes unverifiable funding, records the failure and never invents a listing', async () => {
  const { service, run, repo, providers } = setup();
  providers.announcement.mockResolvedValue({
    url: company.announcement,
    page: 'Nothing here',
  });
  await service.execute(run);
  expect(run.issues.join(' ')).toMatch(/could not be confirmed/);
  expect(repo.funded).not.toHaveBeenCalled();
  expect(repo.add).not.toHaveBeenCalled();
});
it.each(['failed', 'partial', 'closed', 'active'])(
  'handles a %s board without losing prior decisions',
  async (mode) => {
    const { service, run, repo, providers, data, seen } = setup();
    data.matches.push(match);
    seen.push({
      ...applicationSchema.parse({
        company: company.name,
        role: job.title,
        status: 'Shortlisted',
        jobLink: job.url,
      }),
      id: 'a',
      updatedAt: '',
    });
    if (mode === 'failed')
      providers.getJobs.mockRejectedValue(new Error('blocked'));
    else
      providers.getJobs.mockResolvedValue({
        jobs: mode === 'active' ? [job] : [],
        complete: mode !== 'partial',
      });
    await service.execute(run);
    expect(repo.add).not.toHaveBeenCalled();
    if (mode === 'active' || mode === 'closed')
      expect(repo.check).toHaveBeenCalledWith(
        'a',
        mode === 'closed',
        run.started,
      );
    else {
      expect(repo.check).not.toHaveBeenCalled();
      expect(run.state).toBe(mode === 'failed' ? 'Failed' : 'Partial');
    }
  },
);
it('respects disabled AI and does not alert on title-only matches', async () => {
  const { service, run, repo, providers, data } = setup();
  data.settings.ai = false;
  await service.execute(run);
  expect(providers.assess).not.toHaveBeenCalled();
  expect(repo.add).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ unread: false }),
  );
});
it('requires eligibility evidence and deduplicates tracking links', () => {
  expect(safeMatch(job, { ...assessment, evidence: 'invented' }, career)).toBe(
    false,
  );
  expect(
    safeMatch({ ...job, description: 'US only' }, assessment, career),
  ).toBe(false);
  expect(
    duplicate(
      [
        {
          company: 'Alias',
          role: 'Different',
          jobLink: job.url + '?utm_source=feed',
        },
      ],
      job,
    ),
  ).toBe(true);
});
it('applies remote and UK filters before spending the assessment budget', () => {
  expect(rank({ ...job, title: 'Solutions Engineering Manager' }, career)).toBe(
    0,
  );
  expect(rank({ ...job, location: 'Germany (Remote)' }, career)).toBe(0);
  expect(rank({ ...job, location: 'London, UK' }, career)).toBe(0);
  expect(
    rank(
      { ...job, location: 'EMEA remote', description: 'UK hires welcome' },
      career,
    ),
  ).toBeGreaterThan(0);
  expect(
    rank(
      { ...job, title: 'Senior Solutions Engineer', location: 'UK (Remote)' },
      career,
    ),
  ).toBeGreaterThan(0);
});
