import { Router } from 'express';
import { z } from 'zod';
import { searchSchema } from '@tracker/shared';
import type { DiscoveryRepository } from '../persistence/discovery.repository.ts';
import { formatValidationIssues } from '../../http/validation.ts';
export function discoveryRouter(
  repo: DiscoveryRepository,
  start: () => Promise<boolean>,
) {
  const router = Router();
  router.get('/', async (_req, res) => {
    res.set('Cache-Control', 'private, no-store').json(await repo.load());
  });
  router.put('/settings', async (req, res) => {
    const parsed = searchSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: formatValidationIssues(parsed.error.issues) });
      return;
    }
    await repo.configure(parsed.data);
    res.json({ ok: true });
  });
  router.post('/run', async (_req, res) => {
    if (!(await start())) {
      res.status(409).json({ error: 'Search already running' });
      return;
    }
    res.status(202).json({ ok: true });
  });
  router.post('/read', async (_req, res) => {
    await repo.read();
    res.json({ ok: true });
  });
  router.post('/:id/decision', async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    const status = z
      .enum(['Shortlisted', 'Dismissed'])
      .safeParse(req.body?.status);
    if (!id.success || !status.success) {
      res.status(400).json({ error: 'Invalid decision' });
      return;
    }
    if (!(await repo.decide(id.data, status.data))) {
      res
        .status(409)
        .json({
          error: 'Role already reviewed. Refresh to see the latest status.',
        });
      return;
    }
    res.json({ ok: true });
  });
  return router;
}
