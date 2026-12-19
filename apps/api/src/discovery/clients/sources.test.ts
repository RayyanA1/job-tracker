import { afterEach, expect, it, vi } from 'vitest';
import { defaults, emptyCareer, searchSchema } from '@tracker/shared';
import { findFunding } from './search.ts';
import { headlines } from './funding.ts';
import { board, employerPage, parseBoard } from './boards.ts';
import {
  fetchPublicPage,
  fetchJobPosting,
} from '../../cvs/clients/job-posting.client.ts';

vi.mock('../../cvs/clients/job-posting.client.ts', () => ({
  fetchPublicPage: vi.fn(),
  fetchJobPosting: vi.fn(),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
const sample = {
  name: 'Acme',
  careers: 'https://jobs.ashbyhq.com/acme',
  website: 'https://acme.example',
  announcement: 'https://news.example/article',
  date: '2026-12-17',
  stage: 'Seed',
  amount: '$3M',
  investors: '',
  product: 'Cloud',
  size: '',
  evidence: 'Acme raises $3M in seed funding',
};
const now = new Date('2026-12-18T01:00:00Z');
it('recovers missing or malformed careers URLs without losing other leads', async () => {
  vi.stubEnv('GEMINI_API_KEY', 'fake');
  vi.mocked(fetchJobPosting).mockResolvedValue('');
  const rows = [
    ...['', undefined, null, 'bad', sample.careers].map((careers) => ({
      ...sample,
      careers,
    })),
    { ...sample, website: 'not a url' },
  ];
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(rows) }] } },
          ],
        }),
      ),
  );
  const leads = await findFunding(emptyCareer, defaults, now);
  expect(leads.skipped).toBe(1);
  expect(leads.values.map((v) => v.careers)).toEqual([
    '',
    '',
    '',
    '',
    sample.careers,
  ]);
  vi.mocked(fetchPublicPage).mockResolvedValue({
    html: '<a href="/careers">Join us</a>',
    url: sample.website,
  });
  expect(await employerPage(leads.values[0]!)).toBe(
    'https://acme.example/careers',
  );
});
it('keeps watchlist URL validation strict', () => {
  for (const careers of [
    '',
    'invalid',
    'http://example.com',
    'https://user:pass@example.com',
    'javascript:alert(1)',
  ])
    expect(
      searchSchema.safeParse({
        ...defaults,
        boards: [{ name: 'Acme', careers }],
      }).success,
    ).toBe(false);
});
it('pairs index headlines with the correct dated source and stage', () => {
  const html =
    '<a href="https://www.finsmes.com/2026/12/acme-raises-3m-in-seed-funding.html"><h2>Acme Raises $3M in Seed Funding</h2></a><div>UK</div><div>December 17, 2026</div>';
  expect(headlines(html, defaults, now)).toMatchObject([
    { name: 'Acme', date: sample.date, amount: '$3M', stage: 'Seed' },
  ]);
  expect(headlines(html, { ...defaults, days: 1 }, now)).toEqual([]);
  expect(headlines(html, { ...defaults, stages: 'Series A' }, now)).toEqual([]);
});
it('uses only recognised board hosts and published vacancies', () => {
  expect(board('https://jobs.lever.co.example/abc')).toBeUndefined();
  expect(board('https://jobs.eu.lever.co/test/123')?.endpoint).toContain(
    'api.eu.lever.co/v0/postings/test',
  );
  const ash = {
    jobUrl: sample.careers + '/1',
    applyUrl: sample.careers + '/1/apply',
    title: 'Engineer',
    location: 'UK',
    descriptionPlain: 'Job',
    isListed: true,
  };
  expect(
    parseBoard(sample, 'ashby', {
      jobs: [ash, { ...ash, isListed: false }],
    }).map((j) => j.apply),
  ).toEqual([ash.applyUrl]);
  expect(
    parseBoard(sample, 'greenhouse', {
      jobs: [
        {
          title: 'Engineer',
          location: { name: 'UK' },
          absolute_url: ash.jobUrl,
          content: '&lt;p&gt;Skills&lt;/p&gt;',
        },
      ],
    })[0]?.description,
  ).toBe('Skills');
  expect(
    parseBoard(sample, 'lever', [
      {
        text: 'Engineer',
        descriptionPlain: 'Job',
        hostedUrl: ash.jobUrl,
        applyUrl: ash.applyUrl,
        categories: { location: 'Remote' },
      },
    ])[0]?.apply,
  ).toBe(ash.applyUrl);
});
it('accepts a linked employer posting with an actual application action and rejects closed jobs', async () => {
  const { getJobs } = await import('./boards.ts');
  const source = { name: 'Acme', careers: 'https://acme.example/careers' };
  vi.mocked(fetchPublicPage).mockResolvedValue({
    url: source.careers,
    html: '<a href="/careers/engineer">View</a>',
  });
  const markup =
    '<h1>Solutions Engineer</h1><p>Acme remote UK. ' +
    'Customer discovery and demos. '.repeat(8) +
    '</p><a href="/apply">Apply now</a>';
  vi.mocked(fetchJobPosting).mockResolvedValue(markup);
  expect(await getJobs(source)).toMatchObject({
    complete: false,
    jobs: [
      { title: 'Solutions Engineer', apply: 'https://acme.example/apply' },
    ],
  });
  vi.mocked(fetchJobPosting).mockResolvedValue(
    markup + '<p>Applications closed</p>',
  );
  await expect(getJobs(source)).rejects.toThrow('No supported');
});
