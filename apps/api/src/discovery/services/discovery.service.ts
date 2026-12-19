import { createHash } from 'node:crypto';
import {
  applicationSchema,
  type Application,
  type Career,
  type CvProfile,
  type SearchRun,
  type Source,
  type SearchSettings,
  type Funded,
} from '@tracker/shared';
import type { DiscoveryRepository } from '../persistence/discovery.repository.ts';
import {
  normal,
  canonical,
  duplicate,
  rank,
  recent,
  safeMatch,
  supported,
  titleMatch,
  type Listing,
} from '../entities/matching.ts';
import {
  getJobs,
  announcement,
  employerPage,
  board,
} from '../clients/boards.ts';
import {
  assess,
  findBoards,
  findFunding,
  profileEvidence,
} from '../clients/search.ts';
import { logger } from '../../utils/logger.ts';

const clients = {
  getJobs,
  announcement,
  employerPage,
  assess,
  findBoards,
  findFunding,
};
function problem(error: unknown) {
  if (
    error instanceof SyntaxError ||
    (error instanceof Error && error.name === 'ZodError')
  )
    return 'Unexpected provider response';
  if (
    error instanceof Error &&
    /^(Board |Web search |GEMINI_API_KEY|No supported|Gemini |Incomplete assessment|Missing assessment)/.test(
      error.message,
    )
  )
    return error.message.slice(0, 120);
  return 'Could not verify source';
}
function key(s: Source) {
  return board(s.careers)?.endpoint ?? canonical(s.careers);
}
function bounded(job: Listing) {
  return {
    ...job,
    location: job.location.slice(0, 500),
    pay: job.pay.slice(0, 500),
    description: job.description.slice(0, 30000),
  };
}
export function discoveryService(
  repo: DiscoveryRepository,
  career: () => Promise<Career>,
  profile: () => Promise<CvProfile>,
  applications: () => Promise<Application[]>,
  providers = clients,
) {
  async function webSources(
    run: SearchRun,
    c: Career,
    s: SearchSettings,
    companies: Funded[],
    sources: Source[],
    now: Date,
  ) {
    run.calls++;
    try {
      const found = await providers.findFunding(c, s, now);
      if (!found.grounded)
        run.issues.push(
          'Funding search missing search metadata. Only independently checked sources included.',
        );
      if (found.skipped)
        run.issues.push('Incomplete funding leads skipped: ' + found.skipped);
      if (!found.reports) run.issues.push('Funding index unavailable');
      for (const f of found.values) {
        try {
          const report = found.reports?.find(
            (r) => r.announcement === f.announcement && r.name === f.name,
          );
          const { page, url } = report
            ? {
                page: report.date + ' ' + report.evidence,
                url: report.announcement,
              }
            : await providers.announcement(f.announcement);
          if (!url.startsWith('https://')) throw new Error();
          const evidence =
            normal(f.evidence).length >= 15 &&
            normal(page).includes(normal(f.evidence))
              ? f.evidence
              : (page
                  .split(/[\n.!?]/)
                  .find(
                    (line) =>
                      normal(line).includes(normal(f.name)) &&
                      /rais|fund|financ|invest|secured|round/i.test(line) &&
                      line.length >= 15 &&
                      line.length <= 400,
                  ) ?? '');
          if (!supported({ ...f, evidence }, page, s, now)) throw new Error();
          const careers = await providers
            .employerPage(f)
            .catch(() => f.website);
          const company = {
            ...f,
            careers,
            announcement: url,
            evidence,
            checked: run.started,
          };
          await repo.funded(company);
          const previous = companies.findIndex(
            (item) => item.careers === careers,
          );
          if (previous >= 0 && companies[previous]!.date > company.date)
            continue;
          if (previous >= 0) companies.splice(previous, 1);
          companies.unshift(company);
          run.funded++;
        } catch {
          run.issues.push(
            f.name + ': Funding announcement could not be confirmed',
          );
        }
      }
    } catch (e) {
      run.issues.push('Funding search · ' + problem(e));
    }
    run.calls++;
    try {
      const found = await providers.findBoards(c);
      if (!found.grounded)
        run.issues.push(
          'Web search missing search metadata. Employer feeds checked independently.',
        );
      if (found.skipped)
        run.issues.push('Incomplete employer leads skipped: ' + found.skipped);
      sources.push(...found.values);
    } catch (e) {
      run.issues.push('Web search · ' + problem(e));
    }
  }

  async function execute(run: SearchRun) {
    const now = new Date(run.started);
    let failed = false;
    try {
      const [{ settings: s, companies, matches, hasKey }, c, items] =
        await Promise.all([repo.load(), career(), applications()]);
      const sources: Source[] = [...s.boards];
      if (s.web) await webSources(run, c, s, companies, sources, now);
      const funded = companies.filter(
        (f) =>
          recent(f.date, s.days, now) &&
          s.stages
            .split(',')
            .some((stage) => normal(stage) === normal(f.stage)),
      );
      sources.unshift(
        ...funded.slice(0, 12).map(({ name, careers }) => ({ name, careers })),
      );
      for (const m of matches)
        if (!m.closed) {
          const a = items.find((a) => a.id === m.id);
          if (
            a &&
            ['Discovered', 'Shortlisted', 'Preparing'].includes(a.status)
          )
            sources.push({ name: a.company, careers: m.source });
        }
      const boards = [
        ...new Map(sources.reverse().map((v) => [key(v), v])).values(),
      ].reverse();
      if (!boards.length) run.issues.push('No employer boards available');
      const candidates: Listing[] = [];
      for (let i = 0; i < boards.length; i += 4) {
        if (Date.now() - now.getTime() > 600000) {
          run.issues.push('Board time limit reached');
          break;
        }
        await Promise.all(
          boards.slice(i, i + 4).map(async (source) => {
            try {
              const { jobs, complete } = await providers.getJobs(source);
              run.boards++;
              run.checked += jobs.length;
              if (!complete)
                run.issues.push(source.name + ': Partial careers page scan');

              for (const m of matches.filter(
                (m) =>
                  !m.closed &&
                  key({ name: '', careers: m.source }) === key(source),
              )) {
                const active = jobs.some(
                  (j) => canonical(j.url) === canonical(m.url),
                );
                if (active || complete)
                  await repo.check(m.id, !active, run.started);
              }
              for (const j of jobs) {
                const job = bounded(j);
                if (
                  job.title.trim() &&
                  job.title.length <= 200 &&
                  job.description &&
                  rank(job, c) &&
                  !duplicate(items, job)
                )
                  candidates.push(job);
              }
            } catch (e) {
              run.issues.push(source.name + ' · ' + problem(e));
            }
          }),
        );
        await repo.update(run);
      }

      if (s.ai && !hasKey)
        run.issues.push('AI assessment requires GEMINI_API_KEY');
      else if (candidates.length) {
        const facts = s.ai
          ? profileEvidence(await profile())
          : { background: '', experience: [] };
        const reviewed = await repo.reviewed();
        const fingerprint = (job: Listing) =>
          createHash('sha256')
            .update(JSON.stringify([job, c, facts]))
            .digest('hex');
        const score = (job: Listing) =>
          rank(job, c) + (funded.some((f) => key(f) === key(job)) ? 5 : 0);
        const selected: Listing[] = [];
        for (const candidate of candidates.sort(
          (a, b) => score(b) - score(a) || a.url.localeCompare(b.url),
        )) {
          if (
            reviewed.has(fingerprint(candidate)) ||
            selected.some(
              (j) =>
                canonical(j.url) === canonical(candidate.url) ||
                (normal(j.name) === normal(candidate.name) &&
                  normal(j.title) === normal(candidate.title)),
            )
          )
            continue;
          selected.push(candidate);
          if (selected.length >= s.limit) break;
        }
        for (let i = 0; i < selected.length; i += 5) {
          const batch = selected.slice(i, i + 5);
          if (s.ai) run.calls++;
          try {
            const results = s.ai
              ? await providers.assess(batch, c, facts, funded)
              : batch.map(titleMatch);
            for (const [index, job] of batch.entries()) {
              const result = results[index]!;
              if (s.ai && !safeMatch(job, result, c)) {
                await repo.reject(fingerprint(job));
                continue;
              }
              if (duplicate(items, job)) continue;
              const input = applicationSchema.parse({
                company: job.name,
                role: job.title,
                jobLink: job.url,
                description: job.description,
                location: job.location,
                compensation: job.pay,
                status: 'Discovered',
              });
              await repo.add(input, {
                source: job.careers,
                url: job.url,
                apply: job.apply,
                checked: run.started,
                published: job.published,
                assessment: result,
                unread: result.strong,
                closed: false,
              });
              items.push({ ...input, id: '', updatedAt: run.started });
              run.added++;
            }
          } catch (e) {
            run.issues.push('Assessment · ' + problem(e));
            break;
          }
        }
      }
    } catch {
      run.issues.push('Search interrupted while loading or storing data');
      failed = true;
    }
    run.state =
      failed || !run.boards
        ? 'Failed'
        : run.issues.length
          ? 'Partial'
          : 'Complete';
    run.finished = new Date().toISOString();
    await repo.update(run);
  }
  async function start(daily = false) {
    if (daily && !(await repo.settings()).daily) return false;
    const run: SearchRun = {
      started: new Date().toISOString(),
      finished: '',
      state: 'Running',
      issues: [],
      added: 0,
      checked: 0,
      calls: 0,
      funded: 0,
      boards: 0,
    };
    if (!(await repo.begin(run, daily))) return false;
    void execute(run).catch(() =>
      logger.error('Could not finalise discovery run'),
    );
    return true;
  }
  return { start, execute };
}
