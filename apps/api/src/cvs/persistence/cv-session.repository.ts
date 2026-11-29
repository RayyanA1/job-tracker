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
    async snapshot(id: string) {
      const { rows } = await pool.query<{
        profile: CvProfile;
        requirements: Requirement[];
        rubric: number;
      }>(
        'SELECT profile,requirements,rubric FROM cv_sessions WHERE owner_id=$1 AND id=$2',
        [owner, id],
      );
      if (!rows[0]) throw new CvError('not-found', 'Session not found.');
      return rows[0];
    },
    async append(draft: ReviewedDraft) {
      const feedback = draft.details!.feedback;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          'SELECT id FROM cv_sessions WHERE owner_id=$1 AND id=$2 FOR UPDATE',
          [owner, draft.sessionId],
        );
        const args = [owner, draft.sessionId];
        const replay = await client.query<ReviewedDraft>(
          'SELECT id,session_id AS "sessionId",revision,document,trimmed,assessment,details FROM cv_versions WHERE owner_id=$1 AND session_id=$2 AND request_id=$3',
          [...args, feedback.requestId],
        );
        if (replay.rows[0]) {
          await client.query('COMMIT');
          return replay.rows[0];
        }
        const latest = await client.query<{ id: string }>(
          'SELECT id FROM cv_versions WHERE owner_id=$1 AND session_id=$2 ORDER BY revision DESC LIMIT 1',
          args,
        );
        if (latest.rows[0]?.id !== feedback.parentId)
          throw new CvError(
            'conflict',
            'A newer revision is available. Reload the latest revision.',
          );
        await client.query(
          `INSERT INTO cv_versions(owner_id,session_id,id,parent_id,revision,metadata,document,trimmed,assessment,details,request_id)
          SELECT owner_id,session_id,$3,id,revision+1,metadata,$4,$5,$6,$7,$8 FROM cv_versions WHERE owner_id=$1 AND session_id=$2 AND id=$9`,
          [
            ...args,
            draft.id,
            draft.document,
            draft.trimmed,
            draft.assessment,
            draft.details,
            feedback.requestId,
            feedback.parentId,
          ],
        );
        await client.query('COMMIT');
        return draft;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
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
        `SELECT s.posting,v.id,v.session_id AS "sessionId",v.revision,v.document,v.trimmed,v.assessment,v.details FROM cv_sessions s JOIN cv_versions v ON v.session_id=s.id AND v.owner_id=s.owner_id WHERE s.owner_id=$1 AND s.id=$2 ORDER BY v.revision`,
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
