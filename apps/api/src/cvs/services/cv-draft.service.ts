import type { CvProfile, JobPosting } from '@tracker/shared';
import { randomUUID } from 'node:crypto';
import type { createSessionRepository } from '../persistence/cv-session.repository.ts';
import { extractRequirements, assess } from '../entities/cv-assessment.ts';
import { fitCv } from '../rendering/cv-pdf-fit.ts';

import { buildDocument } from './cv-generation.ts';

type Dependencies = {
  loadProfile: () => Promise<CvProfile>;
  sessions: ReturnType<typeof createSessionRepository>;
};

export function createCvDraftService({ loadProfile, sessions }: Dependencies) {
  return async function createDraft(job: JobPosting) {
    const profile = await loadProfile();
    const document = await buildDocument(profile, job);
    const fitted = await fitCv(document);
    const requirements = await extractRequirements(job.description);
    const assessment = await assess(requirements, fitted.document, profile);
    const draft = {
      id: randomUUID(),
      sessionId: randomUUID(),
      revision: 1,
      document: fitted.document,
      trimmed: fitted.trimmed,
      assessment,
    };
    await sessions.create(job, profile, requirements, draft);
    return draft;
  };
}
