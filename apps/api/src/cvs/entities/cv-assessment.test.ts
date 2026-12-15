import { describe, it, expect } from 'vitest';
import type { Coverage } from '@tracker/shared';
import { relevance } from './cv-assessment.ts';
const row = (category: Coverage['category'], status: Coverage['status']) => ({
  category,
  status,
});
describe('rubric v1', () => {
  it('weights a required commercial licence and driving experience above teamwork', () => {
    expect(
      relevance([
        row('mandatory', 'missing'),
        row('core', 'missing'),
        row('preferred', 'demonstrated'),
      ]),
    ).toBe(10);
  });
  it('gives half credit for exposure and full credit for direct evidence', () => {
    expect(
      relevance([row('core', 'partial'), row('core', 'demonstrated')]),
    ).toBe(75);
    expect(
      relevance([
        row('core', 'demonstrated'),
        row('mandatory', 'demonstrated'),
      ]),
    ).toBe(100);
  });
  it('withholds scores for sparse postings', () =>
    expect(relevance([row('core', 'partial')])).toBeNull());
});

import { vi, afterEach } from 'vitest';
import { assess, extractRequirements } from './cv-assessment.ts';
import { parseProfileJson } from './cv-profile.entity.ts';
import { logger } from '../../utils/logger.ts';
import type { CvDocument, Requirement } from '@tracker/shared';
const profile = parseProfileJson(
  JSON.stringify({
    headlines: ['Engineer'],
    entries: [{ id: 'team', kind: 'skill', name: 'Team collaboration' }],
  }),
);
const cv: CvDocument = {
  name: 'Candidate',
  contact: [],
  links: '',
  headline: 'Engineer',
  summary: [],
  skills: ['Team collaboration'],
  experience: [],
  projects: [],
  education: [],
};
const reqs: Requirement[] = [
  { id: 'licence', category: 'mandatory', quote: 'commercial licence' },
  { id: 'drive', category: 'core', quote: 'driving experience' },
  { id: 'teamwork', category: 'preferred', quote: 'work as a team' },
];
const items = reqs.map((r) => ({
  id: r.id,
  status: r.id === 'teamwork' ? 'demonstrated' : 'missing',
  passageIds: r.id === 'teamwork' ? ['skill-team'] : [],
  omittedSourceIds: [],
  explanation:
    r.id === 'teamwork'
      ? 'Team collaboration directly supports teamwork.'
      : 'The CV shows no driving qualification.',
}));
function provider(data: unknown) {
  vi.stubEnv('GEMINI_API_KEY', 'fixture');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }],
      }),
    ),
  );
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it('assesses the driving posting against only visible software CV evidence', async () => {
  provider({ items });
  const result = await assess(reqs, cv, profile);
  expect(result.score).toBe(10);
  expect(result.summary).toBeNull();
  expect(
    result.passages.find((p) => p.id === 'skill-team')?.sources[0]?.id,
  ).toBe('team');
});
it.each([
  items.slice(1),
  [items[0], items[0], items[2]],
  [items[0], items[1], { ...items[2], passageIds: ['trimmed-bullet'] }],
  [items[0], items[1], { ...items[2], omittedSourceIds: ['invented'] }],
])('rejects incomplete or unresolvable evidence', async (...rows) => {
  provider({ items: rows });
  const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
  await expect(assess(reqs, cv, profile)).rejects.toMatchObject({
    code: 'provider-failed',
  });
  expect(warn).toHaveBeenCalledWith(
    expect.objectContaining({ stage: 'assessment', response: rows }),
    'Gemini CV review failed validation',
  );
});
it('rejects an altered posting quote', async () => {
  const response = [{ quote: 'lead incident response', category: 'core' }];
  provider({ items: response });
  const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
  await expect(
    extractRequirements('participate in incident response'),
  ).rejects.toMatchObject({ code: 'provider-failed' });
  expect(warn).toHaveBeenCalledWith(
    {
      stage: 'requirements',
      reason: 'quote not in posting: lead incident response',
      response,
    },
    'Gemini CV review failed validation',
  );
});
