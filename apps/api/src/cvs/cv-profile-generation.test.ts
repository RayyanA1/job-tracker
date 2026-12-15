import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../utils/logger.ts';
import * as gemini from './clients/gemini.client.ts';
import { buildDocument } from './services/cv-generation.ts';
import { parseProfileJson } from './entities/cv-profile.entity.ts';
import { renderCv } from './rendering/cv-pdf.renderer.ts';

const profile = parseProfileJson(
  JSON.stringify({
    name: 'Example Candidate',
    email: 'private@example.com',
    headlines: ['Software Engineer', 'Backend Engineer'],
    background: 'Develops internal tooling.',
    entries: [
      {
        id: 'typescript',
        name: 'TypeScript',
        kind: 'skill',
        evidence: ['latency'],
      },
      {
        id: 'role',
        name: 'Example Company',
        kind: 'role',
        fields: {
          'Official title': 'Software Engineer',
          Dates: '2022 - Present',
        },
      },
      {
        id: 'latency',
        name: 'Search performance',
        kind: 'achievement',
        roleId: 'role',
        fields: {
          Contribution: 'Improved search performance using TypeScript.',
          Metric: 'Reduced median latency by 15%.',
        },
        skills: ['typescript'],
      },
      {
        id: 'tool',
        name: 'Example Tool',
        kind: 'project',
        roleId: 'role',
        fields: { Contribution: 'Built a reporting tool.' },
      },
    ],
  }),
);
const job = {
  url: 'https://example.com/jobs/example',
  description: 'Senior AWS Engineer using AWS and TypeScript',
  title: 'Senior AWS Engineer',
  company: 'Applicant Inc',
};

describe('profile and CV generation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads the blank JSON template without introducing any facts', async () => {
    const template = await readFile(
      new URL('../../../../cv-profile.template.json', import.meta.url),
      'utf8',
    );
    expect(parseProfileJson(template)).toMatchObject({
      name: '',
      headlines: [],
      entries: [],
    });
  });

  it('rejects invalid skill references in JSON', () => {
    expect(() =>
      parseProfileJson(
        JSON.stringify({
          entries: [
            {
              id: 'example',
              name: 'Example',
              kind: 'project',
              fields: { Contribution: 'Built a tool.' },
              skills: ['unknown'],
            },
          ],
        }),
      ),
    ).toThrow('unknown skill ID unknown');
  });

  it('refuses a skill suggested by the job that has no profile source', async () => {
    const request = vi.spyOn(gemini, 'requestGeminiJson').mockResolvedValue({
      headlineIndex: 0,
      skillIds: ['aws'],
      summary: [],
      bullets: [],
    });
    await expect(buildDocument(profile, job)).rejects.toThrow(
      'outside your profile',
    );
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('sends the CV focus as a priority that cannot be cited as evidence', async () => {
    const focus = 'Lead with AI evaluation work.';
    const request = vi.spyOn(gemini, 'requestGeminiJson').mockResolvedValue({
      headlineIndex: 0,
      skillIds: [],
      summary: [{ text: 'Leads AI evaluation work.', sourceIds: ['focus'] }],
      bullets: [],
    });
    await expect(buildDocument({ ...profile, focus }, job)).rejects.toThrow(
      'outside your profile',
    );
    const input = request.mock.calls[0]![0].input as {
      focus?: string;
      facts: { id: string }[];
    };
    expect(input.focus).toBe(focus);
    expect(input.facts.map(({ id }) => id)).not.toContain('focus');
  });

  it.each([
    ['', 'gemini-3.8-flash', { thinkingLevel: 'LOW' }],
    ['gemini-3.1-flash-lite', 'gemini-3.1-flash-lite', undefined],
  ])(
    'configures claim verification with GEMINI_MODEL=%j and logs both calls',
    async (modelOverride, model, thinkingConfig) => {
      vi.stubEnv('GEMINI_API_KEY', 'test-key');
      vi.stubEnv('GEMINI_MODEL', modelOverride);
      const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
      const reply = (result: unknown) =>
        Response.json({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(result) }] } },
          ],
        });
      const fetchModel = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          reply({
            headlineIndex: 0,
            skillIds: [],
            summary: [{ text: 'Led a team.', sourceIds: ['background'] }],
            bullets: [],
          }),
        )
        .mockResolvedValueOnce(reply({ supported: [false] }));
      vi.stubGlobal('fetch', fetchModel);
      try {
        const result = await buildDocument(profile, job);
        expect(result.summary).toEqual([]);
        expect(fetchModel).toHaveBeenCalledTimes(2);
        const [draftConfig, verificationConfig] = fetchModel.mock.calls.map(
          ([, request]) => JSON.parse(String(request?.body)).generationConfig,
        );
        expect(draftConfig).not.toHaveProperty('thinkingConfig');
        expect(verificationConfig.thinkingConfig).toEqual(thinkingConfig);
        expect(info.mock.calls).toEqual(
          ['draft', 'verification'].map((stage) => [
            { stage, model, elapsedMs: expect.any(Number), succeeded: true },
            'Gemini CV request finished',
          ]),
        );
      } finally {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        info.mockRestore();
      }
    },
  );

  it('preserves historical titles and replaces unsupported rewrites with profile wording', async () => {
    const request = vi
      .spyOn(gemini, 'requestGeminiJson')
      .mockResolvedValueOnce({
        headlineIndex: 1,
        skillIds: ['typescript'],
        summary: [{ text: 'Managed 3 teams.', sourceIds: ['background'] }],
        bullets: [
          { id: 'latency', text: 'Cut median latency by 85%.' },
          { id: 'tool', text: 'Built a reporting tool with Kubernetes.' },
        ],
      })
      .mockResolvedValueOnce({ supported: [false, true, false] });
    const result = await buildDocument(profile, job);
    expect(result.headline).toBe('Backend Engineer');
    expect(result.summary).toEqual([]);
    expect(result.skills).toEqual(['TypeScript']);
    expect(result.experience[0]).toMatchObject({
      title: 'Software Engineer',
      bullets: [
        {
          claim: {
            text: 'Improved search performance using TypeScript. Reduced median latency by 15%.',
          },
        },
        { project: 'Example Tool', claim: { text: 'Built a reporting tool.' } },
      ],
    });
    expect(JSON.stringify(request.mock.calls)).not.toContain(
      'private@example.com',
    );
    expect((await renderCv(result)).pages).toBe(1);
  });
});
