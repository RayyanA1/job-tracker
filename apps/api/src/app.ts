import { discoveryRepository } from './discovery/persistence/discovery.repository.ts';
import { discoveryService } from './discovery/services/discovery.service.ts';
import { discoveryRouter } from './discovery/http/discovery.routes.ts';
import { createCareerRouter } from './career/http/career.routes.ts';
import { createCareerRepository } from './career/persistence/career.repository.ts';
import { createRevisionService } from './cvs/services/cv-revision.service.ts';
import { createSessionRepository } from './cvs/persistence/cv-session.repository.ts';
import express from 'express';
import type { Pool } from 'pg';
import { handleApiError } from './http/error-handler.ts';
import { createApplicationsRouter } from './applications/http/application.routes.ts';
import { createApplicationsRepository } from './applications/persistence/application.repository.ts';
import { createCvRouter } from './cvs/http/cv.routes.ts';
import { createCvAttachmentRepository } from './cvs/persistence/cv-attachment.repository.ts';
import { createCvPdfStore } from './cvs/persistence/cv-pdf.store.ts';
import {
  loadProfile,
  saveProfileEntry,
  replaceProfile,
} from './cvs/persistence/cv-profile.store.ts';
import { createCvVersionRepository } from './cvs/persistence/cv-version.repository.ts';
import { createCvDraftService } from './cvs/services/cv-draft.service.ts';
import { createCvLibraryService } from './cvs/services/cv-library.service.ts';
import { createJobPostingImporter } from './cvs/services/job-posting.service.ts';
import { createHealthRouter } from './health/routes.ts';
import { logger } from './utils/logger.ts';

export function createApp(pool: Pool) {
  const app = express();
  const owner = 'local';
  app.use((req, res, next) => {
    const { method, path } = req;

    res.once('finish', () => {
      logger.info(`${method} ${path} ${res.statusCode}`);
    });

    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.use(
    '/api/health',
    createHealthRouter(() => pool.query('SELECT 1')),
  );
  const applications = createApplicationsRepository(pool, owner);
  const career = createCareerRepository(pool, owner);
  app.use('/api/applications', createApplicationsRouter(applications));
  app.use('/api/career', createCareerRouter(career));
  const sessions = createSessionRepository(pool, owner);
  const versions = createCvVersionRepository(pool, owner);
  const loadOwnerProfile = () => loadProfile(pool, owner);
  const discovery = discoveryRepository(pool, owner);
  const service = discoveryService(
    discovery,
    career.get,
    loadOwnerProfile,
    applications.list,
  );
  app.use('/api/discovery', discoveryRouter(discovery, service.start));
  app.locals.dailySearch = () =>
    service
      .start(true)
      .catch(() => logger.error('Daily discovery check failed'));
  app.use(
    '/api/cvs',
    createCvRouter({
      revisions: createRevisionService(sessions, (entry) =>
        saveProfileEntry(pool, owner, entry),
      ),
      sessions,
      versions,
      replaceProfile: (previous, profile) =>
        replaceProfile(pool, owner, previous, profile),
      loadProfile: loadOwnerProfile,
      importPosting: createJobPostingImporter(),
      createDraft: createCvDraftService({
        loadProfile: loadOwnerProfile,
        sessions,
      }),
      library: createCvLibraryService(versions, createCvPdfStore(owner)),
      attachments: createCvAttachmentRepository(pool, owner),
    }),
  );
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(handleApiError);
  return app;
}
