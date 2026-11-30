import { afterEach, expect, it, vi } from 'vitest';
import type { ReviewedDraft, Requirement } from '@tracker/shared';
import { createRevisionService } from './cv-revision.service.ts';
import { parseProfileJson } from '../entities/cv-profile.entity.ts';

const profile = parseProfileJson(
  JSON.stringify({
    name: 'Candidate',
    headlines: ['Engineer'],
    entries: [{ id: 'team', kind: 'skill', name: 'Teamwork' }],
  }),
);
const requirements: Requirement[] = [
  { id: 'lead', category: 'mandatory', quote: 'lead reviews' },
  { id: 'team', category: 'preferred', quote: 'teamwork' },
];
const parent: ReviewedDraft = {
  id: 'parent',
  sessionId: 'session',
  revision: 1,
  trimmed: false,
  document: {
    name: 'Candidate',
    contact: [],
    links: '',
    headline: 'Engineer',
    summary: [],
    skills: ['Teamwork'],
    experience: [],
    projects: [],
    education: [],
  },
  assessment: { requirements: [], passages: [], score: 14 },
};
const posting = {
  title: 'Engineer',
  description: 'Must lead reviews and value teamwork.',
  company: 'Acme',
  url: '',
};
function fixture() {
  const sessions = {
    create: vi.fn(),
    snapshot: vi.fn(async () => ({ profile, requirements, rubric: 1 })),
    append: vi.fn(async (d: ReviewedDraft) => d),
    list: vi.fn(),
    load: vi.fn(async () => ({ posting, revisions: [parent] })),
  };
  return { sessions, service: createRevisionService(sessions, 'owner') };
}
function responses(...values: unknown[]) {
  vi.stubEnv('GEMINI_API_KEY', 'test');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(values.shift()) }] } },
        ],
      }),
    ),
  );
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const feedback = {
  text: 'Please say I led reviews.',
  experience: '',
  requirementId: null,
  parentId: 'parent',
  requestId: 'request',
};
it('rejects attribution that strips an editorial request down to a factual substring', async () => {
  const { service, sessions } = fixture();
  responses({
    facts: [{ text: 'I led reviews.', roleId: null, replaces: [] }],
  });
  await expect(service.revise('session', feedback)).rejects.toThrow(
    'attribution',
  );
  expect(sessions.append).not.toHaveBeenCalled();
});
it('stores a lower score when a revision drops previously demonstrated coverage', async () => {
  const { service } = fixture();
  responses(
    { facts: [] },
    { headlineIndex: 0, skillIds: [], summary: [], bullets: [] },
    {
      items: requirements.map((r) => ({
        id: r.id,
        status: 'missing',
        passageIds: [],
        omittedSourceIds: r.id === 'team' ? ['team'] : [],
        explanation: 'No visible passage demonstrates this requirement.',
      })),
    },
    { summary: 'Bring your recorded teamwork experience back into the CV.' },
    { unmet: [] },
  );
  const result = await service.revise('session', {
    ...feedback,
    text: 'Remove the skills list.',
  });
  expect(result.assessment.summary).toContain('teamwork');
  expect(result.assessment.score).toBe(0);
  expect(result.details?.facts).toEqual([]);
  expect(parent.assessment.score).toBe(14);
});
