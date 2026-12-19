import type { Pool } from 'pg';
import {
  defaults,
  type Discovery,
  type SearchSettings,
  type SearchRun,
  type Funded,
  type Match,
  type ApplicationInput,
} from '@tracker/shared';
import { randomUUID } from 'node:crypto';

export function discoveryRepository(pool: Pool, owner: string) {
  async function settings() {
    return (
      (
        await pool.query<{ data: SearchSettings }>(
          'SELECT data FROM discovery_settings',
        )
      ).rows[0]?.data ?? defaults
    );
  }
  async function recover() {
    await pool.query(
      `UPDATE discovery_runs SET data=data||jsonb_build_object('state','Failed','finished',now(),'issues',jsonb_build_array('Search interrupted or timed out')) WHERE data->>'state'='Running' AND started<now()-interval '30 minutes'`,
    );
  }
  async function load(): Promise<Discovery> {
    await recover();
    const runs = await pool.query<{ data: SearchRun }>(
      'SELECT data FROM discovery_runs ORDER BY started DESC LIMIT 30',
    );
    const companies = await pool.query<{ data: Funded }>(
      "SELECT data FROM discovery_companies ORDER BY data->>'date' DESC",
    );
    const matches = await pool.query<{ data: Match }>(
      "SELECT data FROM discovery_matches ORDER BY data->>'checked' DESC",
    );
    return {
      settings: await settings(),
      companies: companies.rows.map((r) => r.data),
      matches: matches.rows.map((r) => r.data),
      runs: runs.rows.map((r) => r.data),
      hasKey: !!process.env.GEMINI_API_KEY?.trim(),
    };
  }
  return {
    load,
    settings,
    async reviewed() {
      const rows = await pool.query<{ fingerprint: string }>(
        "SELECT fingerprint FROM discovery_reviews WHERE reviewed>now()-interval '14 days'",
      );
      return new Set(rows.rows.map((r) => r.fingerprint));
    },
    async reject(fingerprint: string) {
      await pool.query(
        'INSERT INTO discovery_reviews(fingerprint) VALUES($1) ON CONFLICT(fingerprint) DO UPDATE SET reviewed=now()',
        [fingerprint],
      );
    },
    async configure(value: SearchSettings) {
      await pool.query(
        'INSERT INTO discovery_settings(data) VALUES($1) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
        [value],
      );
    },
    async begin(run: SearchRun, daily: boolean) {
      await recover();
      const result = await pool.query(
        `INSERT INTO discovery_runs(started,data)
 SELECT $1,$2 WHERE NOT $3::boolean OR NOT EXISTS(SELECT 1 FROM discovery_runs WHERE started>now()-interval '24 hours') ON CONFLICT DO NOTHING`,
        [run.started, run, daily],
      );
      return !!result.rowCount;
    },
    async update(run: SearchRun) {
      await pool.query(
        "UPDATE discovery_runs SET data=$2 WHERE started=$1 AND data->>'state'='Running'",
        [run.started, run],
      );
    },
    async funded(company: Funded) {
      await pool.query(
        "INSERT INTO discovery_companies(careers,data) VALUES($1,$2) ON CONFLICT(careers) DO UPDATE SET data=excluded.data WHERE discovery_companies.data->>'date'<=excluded.data->>'date'",
        [company.careers, company],
      );
    },
    async add(input: ApplicationInput, details: Omit<Match, 'id'>) {
      const id = randomUUID();
      await pool.query(
        `WITH inserted AS (INSERT INTO applications(id,data,owner_id) VALUES ($1,$2,$3) RETURNING id)
 INSERT INTO discovery_matches(id,data) SELECT id,$4 FROM inserted`,
        [id, input, owner, { ...details, id }],
      );
    },
    async check(id: string, closed: boolean, checked: string) {
      await pool.query(
        `WITH changed AS (UPDATE discovery_matches SET data=data||$2::jsonb WHERE id=$1 RETURNING id)
 UPDATE applications SET data=jsonb_set(data,'{status}','"Expired"'),updated_at=now()
 WHERE $3 AND id IN(SELECT id FROM changed) AND data->>'status'='Discovered'`,
        [id, { checked, closed }, closed],
      );
    },
    async read() {
      await pool.query(
        `UPDATE discovery_matches SET data=data||'{"unread":false}'::jsonb WHERE data->>'unread'='true'`,
      );
    },
    async decide(id: string, status: 'Shortlisted' | 'Dismissed') {
      const result = await pool.query(
        `UPDATE applications SET data=jsonb_set(data,'{status}',to_jsonb($2::text)),updated_at=now()
 WHERE id=$1 AND owner_id=$3 AND data->>'status'='Discovered' AND EXISTS(SELECT 1 FROM discovery_matches WHERE id=$1)`,
        [id, status, owner],
      );
      return !!result.rowCount;
    },
  };
}
export type DiscoveryRepository = ReturnType<typeof discoveryRepository>;
