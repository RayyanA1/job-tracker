import type { Pool } from 'pg';
import type {
  CvProfile,
  JobPosting,
  Requirement,
  ReviewedDraft,
  SessionSummary,
  SessionHistory,
} from '@tracker/shared';
import { rubricVersion } from '../entities/cv-assessment.ts';
import { CvError } from '../cv.errors.ts';
import { cvFilename } from '../services/cv-filename.ts';
export function createSessionRepository(pool: Pool, owner: string) {
  return {
    async create(
      posting: JobPosting,
      profile: CvProfile,
      requirements: Requirement[],
      draft: ReviewedDraft,
    ) {
      const metadata = {
        kind: 'generated',
        name: cvFilename(posting.title, posting.company),
        title: posting.title,
        company: posting.company,
        url: posting.url,
      };
      await pool.query(
        `WITH session AS (INSERT INTO cv_sessions(id,owner_id,posting,profile,requirements,rubric)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING id)
        INSERT INTO cv_versions(id,owner_id,metadata,document,session_id,revision,trimmed,assessment)
        SELECT $7,$2,$8,$9,id,1,$10,$11 FROM session`,
        [
          draft.sessionId,
          owner,
          posting,
          profile,
          JSON.stringify(requirements),
          rubricVersion,
          draft.id,
          metadata,
          draft.document,
          draft.trimmed,
          draft.assessment,
        ],
      );
    },
    async list() {
      return (
        await pool.query<SessionSummary>(
          "SELECT id, posting->>'title' AS title,posting->>'company' AS company FROM cv_sessions WHERE owner_id=$1 ORDER BY created_at DESC",
          [owner],
        )
      ).rows;
    },
    async load(id: string): Promise<SessionHistory> {
      const result = await pool.query<ReviewedDraft & { posting: JobPosting }>(
        `SELECT s.posting,v.id,v.session_id AS "sessionId",v.revision,v.document,v.trimmed,v.assessment FROM cv_sessions s JOIN cv_versions v ON v.session_id=s.id AND v.owner_id=s.owner_id WHERE s.owner_id=$1 AND s.id=$2 ORDER BY v.revision`,
        [owner, id],
      );
      if (!result.rows[0]) throw new CvError('not-found', 'Session not found.');
      return {
        posting: result.rows[0].posting,
        revisions: result.rows.map(({ posting: _, ...revision }) => revision),
      };
    },
  };
}
