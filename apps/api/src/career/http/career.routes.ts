import { Router } from 'express';
import { careerSchema } from '@tracker/shared';
import type { createCareerRepository } from '../persistence/career.repository.ts';
import { formatValidationIssues } from '../../http/validation.ts';

export function createCareerRouter(
  repository: ReturnType<typeof createCareerRepository>,
) {
  const router = Router();
  router.get('/', async (_req, res) => {
    res.set('Cache-Control', 'private, no-store').json(await repository.get());
  });
  router.put('/', async (req, res) => {
    const parsed = careerSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: formatValidationIssues(parsed.error.issues) });
      return;
    }
    res.json(await repository.save(parsed.data));
  });
  return router;
}
