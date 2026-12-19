import { useState } from 'react';
import { Link, useSearch } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Search, Radio, ArrowRight } from 'lucide-react';
import type {
  Application,
  Discovery,
  Match,
  SearchRun,
  Source,
} from '@tracker/shared';
import { applications } from '../../api/queries';
import { Card } from '../../components/Card/Card';
import { PageHeading } from '../../components/PageHeading/PageHeading';
import { Field } from '../../components/Field/Field';
import { ErrorMessage } from '../../components/Feedback/Feedback';
import {
  useDiscovery,
  recommendations,
  isNew,
  when,
  type Action,
} from './useDiscovery';
import { DiscoverySettings } from './DiscoverySettings';
import './Discover.css';

export const views = [
  'Recommended',
  'Funding radar',
  'Watchlist',
  'History',
  'Settings',
] as const;
function runLabel(run: SearchRun | undefined) {
  return run
    ? run.state +
        ' · ' +
        when(run.started) +
        ' · ' +
        run.checked +
        ' listings checked · ' +
        run.added +
        ' added'
    : 'No searches yet';
}
function external(url: string, title: string) {
  return (
    <a className="hunt-link" href={url} target="_blank" rel="noreferrer">
      {title}
      <ArrowUpRight size={14} />
    </a>
  );
}
function watch(data: Discovery, action: Action, source: Source) {
  const { boards } = data.settings;
  const followed = boards.some((s) => s.careers === source.careers);
  return (
    <button
      className="secondary compact"
      disabled={action.isPending}
      onClick={() =>
        action.mutate({
          path: 'settings',
          body: {
            ...data.settings,
            boards: followed
              ? boards.filter((b) => b.careers !== source.careers)
              : [...boards, { name: source.name, careers: source.careers }],
          },
        })
      }
    >
      {followed ? 'Unwatch' : 'Watch company'}
    </button>
  );
}
export function MatchDetails({
  match,
  showApply = true,
}: {
  match: Match;
  showApply?: boolean;
}) {
  const result = match.assessment;
  return (
    <details className="match-details">
      <summary>
        {result.strong ? 'Why this role fits' : 'Listing details'}
      </summary>
      {Object.entries({
        Technical: result.technical,
        'Career direction': result.career,
        'Transferable experience': result.transfer,
        'Entrepreneurial value': result.entrepreneurship,
        'Company potential': result.potential,
        'Eligibility and timing': result.eligibility,
        'Potential gaps': result.gap,
        'How to position yourself': result.positioning,
        'Listing evidence': result.evidence,
      }).map(
        ([key, value]) =>
          value && (
            <p key={key}>
              <strong>{key}</strong> {value}
            </p>
          ),
      )}
      <p>
        Checked {when(match.checked)}
        {match.published && ' · Published ' + match.published.slice(0, 10)}
      </p>
      {match.closed ? (
        <p>Listing no longer on the employer board.</p>
      ) : (
        showApply && external(match.apply, 'Apply directly')
      )}
    </details>
  );
}
export function RecordMatch({ id }: { id: string }) {
  const { discovery } = useDiscovery();
  const match = discovery.data?.matches.find((m) => m.id === id);
  return match ? (
    <Card>
      <h2>Discovery review</h2>
      <MatchDetails match={match} />
    </Card>
  ) : null;
}
function jobLink(a: Application) {
  return (
    <Link to="/applications/$applicationId" params={{ applicationId: a.id }}>
      {a.role}
    </Link>
  );
}
function Vacancy({
  a,
  m,
  data,
  action,
}: {
  a: Application;
  m: Match;
  data: Discovery;
  action: Action;
}) {
  const f = data.companies.find((f) => f.careers === m.source);
  return (
    <Card>
      <div className="eyebrow">
        {isNew({ a, m }) ? 'NEW · ' : ''}
        {m.assessment.strong
          ? 'PRIORITY ' + m.assessment.priority + ' / 5'
          : 'TITLE MATCH'}{' '}
        · {a.status.toUpperCase()}
      </div>
      <h2>{jobLink(a)}</h2>
      <p className="hunt-caption">
        {[a.company, a.location, a.compensation].filter(Boolean).join(' · ')}
      </p>
      {f &&
        external(
          f.announcement,
          [f.stage, f.amount, f.date].filter(Boolean).join(' · '),
        )}
      <p>{m.assessment.career || m.assessment.eligibility}</p>
      <MatchDetails match={m} showApply={false} />
      <div className="discover-actions">
        {external(m.apply, 'Apply directly')}
        {a.status === 'Discovered' &&
          ['Shortlisted', 'Dismissed'].map((status) => (
            <button
              className="secondary compact"
              key={status}
              disabled={action.isPending}
              onClick={() =>
                action.mutate({ path: m.id + '/decision', body: { status } })
              }
            >
              {status === 'Shortlisted' ? 'Shortlist' : 'Dismiss'}
            </button>
          ))}
        {watch(data, action, { name: a.company, careers: m.source })}
      </div>
    </Card>
  );
}
function Watchlist({ data, action }: { data: Discovery; action: Action }) {
  return (
    <Card>
      <h2>Watched companies</h2>
      <p className="hunt-caption">
        Add an Ashby, Greenhouse or Lever board, or an employer careers page
        with public job links. These companies are checked every run.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const input = new FormData(form);
          const careers = String(input.get('careers')).trim();
          const boards = [
            ...data.settings.boards.filter((s) => s.careers !== careers),
            { careers, name: String(input.get('name')) },
          ];
          action.mutate(
            { path: 'settings', body: { ...data.settings, boards } },
            { onSuccess: () => form.reset() },
          );
        }}
      >
        <div className="grid2">
          <Field label="Company">
            <input required name="name" maxLength={150} />
          </Field>
          <Field label="Careers URL">
            <input required name="careers" type="url" placeholder="https://…" />
          </Field>
        </div>
        <div className="hunt-actions">
          <button className="primary" disabled={action.isPending}>
            Watch company
          </button>
        </div>
      </form>
      {data.settings.boards.map((b) => (
        <div className="hunt-row" key={b.careers}>
          <div className="hunt-info">{external(b.careers, b.name)}</div>
          {watch(data, action, b)}
        </div>
      ))}
    </Card>
  );
}

export function DiscoverySummary() {
  const { discovery, latest } = useDiscovery();
  const list = useQuery(applications);
  const data = discovery.data;
  if (discovery.error) return <ErrorMessage error={discovery.error.message} />;
  if (!data) return null;
  const jobs = recommendations(data, list.data ?? []).filter(isNew);
  const funded = jobs.filter((x) =>
    data.companies.some(
      (f) =>
        f.careers === x.m.source &&
        Date.now() - Date.parse(f.date) < data.settings.days * 86400000,
    ),
  );
  return (
    <Card className="discovery-summary">
      <div className="section-heading">
        <h2>
          <Radio size={18} />{' '}
          {jobs.length
            ? jobs.length +
              ' new strong ' +
              (jobs.length === 1 ? 'match' : 'matches')
            : 'Discover roles'}
        </h2>
        <Link className="hunt-link" to="/discover">
          Open Discover <ArrowRight size={16} />
        </Link>
      </div>
      <p className="hunt-caption">
        {runLabel(latest)} ·{' '}
        {data.settings.daily ? 'Daily searches on' : 'Manual search'}
      </p>
      {jobs.slice(0, 3).map(({ a }) => (
        <p key={a.id}>
          {jobLink(a)} · {a.company}
        </p>
      ))}
      <Link
        className="hunt-link"
        to="/discover"
        search={{ view: 'Funding radar' }}
      >
        {funded.length
          ? funded.length + ' new matches at funded companies'
          : 'Explore recently funded companies'}
      </Link>
    </Card>
  );
}

export function Discover() {
  const [hiringOnly, setHiringOnly] = useState(false);
  const { view = 'Recommended' } = useSearch({ from: '__root__' });
  const { discovery, action, latest, running } = useDiscovery();
  const list = useQuery(applications);
  const data = discovery.data;
  if (discovery.error || list.error)
    return <ErrorMessage error={(discovery.error ?? list.error)!.message} />;
  if (!data || !list.data) return <p>Loading discovery…</p>;
  const jobs = recommendations(data, list.data);
  const newCount = jobs.filter(isNew).length;
  const companies = data.companies.filter(
    (f) =>
      Date.now() - Date.parse(f.date) < data.settings.days * 86400000 &&
      data.settings.stages
        .split(',')
        .some((stage) => stage.trim().toLowerCase() === f.stage.toLowerCase()),
  );
  const hiring = companies.filter((f) =>
    jobs.some((j) => j.m.source === f.careers),
  );
  return (
    <div className="hunt discover">
      <PageHeading
        title="Discover"
        subtitle={
          data.settings.daily
            ? 'Daily searches enabled'
            : 'Manual search · Enable daily searches in Settings'
        }
      >
        <button
          className="primary hunt-link"
          disabled={running || action.isPending}
          onClick={() => action.mutate({ path: 'run' })}
        >
          <Search size={16} />
          {running ? 'Searching…' : 'Run search'}
        </button>
      </PageHeading>
      <nav aria-label="Discovery views">
        {views.map((v) => (
          <Link
            key={v}
            to="/discover"
            search={{ view: v }}
            className={view === v ? 'chosen' : ''}
          >
            {v}
            {v === 'Recommended' && newCount > 0 ? ' (' + newCount + ')' : ''}
          </Link>
        ))}
      </nav>
      <div className="discover-status" role="status">
        {runLabel(latest)}{' '}
        {latest?.issues.length ? (
          <Link to="/discover" search={{ view: 'History' }}>
            Review {latest.issues.length}{' '}
            {latest.issues.length === 1 ? 'issue' : 'issues'}
          </Link>
        ) : null}
      </div>
      {!data.hasKey && (data.settings.web || data.settings.ai) && (
        <p>
          Set GEMINI_API_KEY or turn off both Gemini options for board-only
          searches.
        </p>
      )}
      {action.error && <ErrorMessage error={action.error.message} />}
      {view === 'Recommended' && (
        <>
          <div className="section-heading">
            <p className="hunt-caption">
              Ranked by career fit. Confirm details on the employer’s site
              before applying.
            </p>
            {!!newCount && (
              <button
                className="secondary compact"
                disabled={action.isPending}
                onClick={() => action.mutate({ path: 'read' })}
              >
                Mark all read
              </button>
            )}
          </div>
          {jobs.length ? (
            jobs.map((j) => (
              <Vacancy key={j.a.id} {...j} data={data} action={action} />
            ))
          ) : (
            <Card>
              <h2>
                {latest
                  ? 'No active recommendations'
                  : 'Find roles at growing companies'}
              </h2>
              <p className="hunt-caption">
                Search your watchlist and look for recently funded employers.
                Adjust your <Link to="/career">career goals</Link> to guide
                matching.
              </p>
            </Card>
          )}
        </>
      )}
      {view === 'Funding radar' && (
        <>
          <p className="hunt-caption">
            Funding announced in the last {data.settings.days} days. Companies
            with an open match appear first. Funding details are extracted from
            public reports.
          </p>
          {companies.length > 0 && (
            <label className="discover-toggle">
              <input
                type="checkbox"
                checked={hiringOnly}
                onChange={(e) => setHiringOnly(e.target.checked)}
              />
              Only companies with matching vacancies ({hiring.length})
            </label>
          )}
          {hiringOnly && companies.length > 0 && !hiring.length && (
            <p>
              No matching vacancies confirmed. You can still watch these
              companies for future openings.
            </p>
          )}
          {!companies.length && (
            <Card>
              <h2>No confirmed announcements yet</h2>
              <p>
                Enable web search in Settings and run a search. Check History
                for inaccessible sources.
              </p>
            </Card>
          )}
          {(hiringOnly
            ? hiring
            : [...hiring, ...companies.filter((f) => !hiring.includes(f))]
          ).map((f) => {
            const openings = jobs.filter((j) => j.m.source === f.careers);
            return (
              <Card key={f.careers}>
                <div className="section-heading">
                  <h2>{f.name}</h2>
                  {watch(data, action, f)}
                </div>
                <p className="hunt-caption">
                  {[f.stage, f.amount, f.date, f.investors, f.size]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p>{f.product}</p>
                <div className="discover-actions">
                  {external(f.announcement, 'Funding source')}
                  {external(f.website, 'Website')}
                  {f.careers !== f.website &&
                    external(f.careers, 'Careers page')}
                </div>
                <small>Announcement checked {when(f.checked)}</small>
                {openings.length ? (
                  openings.map(({ a, m }) => (
                    <div className="hunt-row" key={a.id}>
                      <div className="hunt-info">
                        {jobLink(a)}
                        <small>
                          {[a.location, 'Checked ' + when(m.checked)]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </div>
                      {external(m.apply, 'Apply directly')}
                    </div>
                  ))
                ) : (
                  <p className="hunt-caption">No matched vacancies on file.</p>
                )}
              </Card>
            );
          })}
        </>
      )}
      {view === 'Watchlist' && <Watchlist data={data} action={action} />}
      {view === 'Settings' && (
        <DiscoverySettings settings={data.settings} action={action} />
      )}
      {view === 'History' &&
        (data.runs.length ? (
          data.runs.map((run) => (
            <Card key={run.started}>
              <h2>
                {run.state} · {when(run.started)}
              </h2>
              <p className="hunt-caption">
                {run.boards} employer boards · {run.checked} listings ·{' '}
                {run.funded} funding reports · {run.added}{' '}
                {run.added === 1 ? 'role' : 'roles'} added · {run.calls} Gemini
                requests attempted
              </p>
              {run.issues.map((issue, i) => (
                <p key={i}>{issue}</p>
              ))}
            </Card>
          ))
        ) : (
          <p>No searches yet.</p>
        ))}
    </div>
  );
}
