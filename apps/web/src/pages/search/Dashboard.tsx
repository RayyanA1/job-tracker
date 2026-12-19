import { DiscoverySummary } from '../discovery/Discover';
import { useState } from 'react';
import { Link, useSearch, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, Compass, Plus, Target } from 'lucide-react';
import {
  isOpportunity,
  opportunityStatuses,
  type Application,
  type Career,
} from '@tracker/shared';
import * as queries from '../../api/queries';
import { Card } from '../../components/Card/Card';
import { PageHeading } from '../../components/PageHeading/PageHeading';
import { Badge } from '../../components/Badge/Badge';
import { ErrorMessage } from '../../components/Feedback/Feedback';
import { agenda, localDate, openRoles, priorityTitle } from './pipeline';
import './Search.css';

function AddRole() {
  return (
    <Link className="primary hunt-link" to="/opportunities/new">
      <Plus size={17} />
      Add role
    </Link>
  );
}

function Roles({
  roles,
  career,
}: {
  roles: Application[];
  career: Career | undefined;
}) {
  return roles.map((a) => (
    <Link
      className="hunt-row"
      key={a.id}
      to="/applications/$applicationId"
      params={{ applicationId: a.id }}
    >
      <span className="hunt-logo">{a.company.slice(0, 1).toUpperCase()}</span>
      <span className="hunt-info">
        <strong>{a.role}</strong>
        <small>
          {[a.company, a.location, a.compensation].filter(Boolean).join(' · ')}
        </small>
        {priorityTitle(a.role, career) && (
          <small className="priority">Priority title</small>
        )}
        {a.status === 'Dismissed' && a.dismissalReason && (
          <small>{a.dismissalReason}</small>
        )}
      </span>
      <Badge status={a.status} />
      <ArrowRight size={16} />
    </Link>
  ));
}

export function Dashboard() {
  const list = useQuery(queries.applications);
  const goals = useQuery(queries.career);
  const items = list.data ?? [];
  const roles = openRoles(items, goals.data);
  const today = localDate();
  const tasks = agenda(items, today);
  const metrics = [
    ['To review', 'Discovered'],
    ['Shortlisted', 'Shortlisted'],
    ['In preparation', 'Preparing'],
    ['Interviewing', 'Interviewing'],
  ] as const;
  return (
    <div className="hunt">
      <PageHeading
        eyebrow={new Date()
          .toLocaleDateString('en-GB', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })
          .toUpperCase()}
        title="Your job search"
        subtitle="Review opportunities and plan your next steps."
      >
        <AddRole />
      </PageHeading>
      {list.error && <ErrorMessage error={list.error.message} />}
      {goals.error && <ErrorMessage error={goals.error.message} />}
      {list.isPending ? (
        <p role="status">Loading dashboard…</p>
      ) : (
        list.data && (
          <>
            <section className="hunt-metrics">
              {metrics.map(([name, status]) => (
                <Link
                  key={name}
                  to={
                    status === 'Interviewing'
                      ? '/applications'
                      : '/opportunities'
                  }
                  search={
                    status === 'Interviewing' ? { status } : { stage: status }
                  }
                >
                  <span>{name}</span>
                  <strong>
                    {items.filter((a) => a.status === status).length}
                  </strong>
                </Link>
              ))}
            </section>
            <DiscoverySummary />
            <div className="hunt-columns">
              <Card>
                <div className="section-heading">
                  <h2>Open opportunities</h2>
                  <Link className="hunt-link" to="/opportunities">
                    View all <ArrowRight size={15} />
                  </Link>
                </div>
                {roles.length ? (
                  <>
                    <p className="hunt-caption">
                      Priority titles first, then your rating and recent
                      updates.
                    </p>
                    <Roles roles={roles.slice(0, 6)} career={goals.data} />
                  </>
                ) : (
                  <div className="hunt-empty">
                    <Compass size={32} />
                    <h2>Save a role to explore</h2>
                    <p>
                      Import a listing or paste its details to keep it here
                      while you decide.
                    </p>
                    <Link
                      className="secondary hunt-link"
                      to="/opportunities/new"
                    >
                      Import a role
                    </Link>
                  </div>
                )}
              </Card>
              <div>
                <Card>
                  <div className="section-heading">
                    <h2>Next up</h2>
                    <CalendarDays size={19} />
                  </div>
                  {tasks.length ? (
                    tasks.map((t, i) => (
                      <Link
                        key={i}
                        to="/applications/$applicationId"
                        params={{ applicationId: t.id }}
                        className="hunt-row"
                      >
                        <span className="hunt-info">
                          <small
                            className={
                              t.date && t.date < today ? 'late' : 'priority'
                            }
                          >
                            {!t.date
                              ? 'No due date'
                              : t.date === today
                                ? 'Today'
                                : (t.date < today ? 'Overdue · ' : '') +
                                  new Date(
                                    t.date + 'T12:00',
                                  ).toLocaleDateString('en-GB', {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                          </small>
                          <strong>{t.text}</strong>
                          <small>{t.company}</small>
                        </span>
                      </Link>
                    ))
                  ) : (
                    <p className="hunt-caption">
                      Your deadlines, follow-ups and interviews will appear
                      here.
                    </p>
                  )}
                </Card>
                <Card>
                  <div className="section-heading">
                    <h2>Search focus</h2>
                    <Target size={20} />
                  </div>
                  <p className="hunt-caption">
                    {goals.data?.goal ||
                      'Set your career goals and priority roles.'}
                  </p>
                  {goals.data && (
                    <p className="hunt-caption">
                      {[
                        goals.data.workMode,
                        goals.data.location,
                        goals.data.startMonth &&
                          'Target start ' + goals.data.startMonth,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  <Link className="hunt-link" to="/career">
                    Edit goals <ArrowRight size={15} />
                  </Link>
                </Card>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}

export function Opportunities() {
  const list = useQuery(queries.applications);
  const goals = useQuery(queries.career);
  const { stage } = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const items = (list.data ?? []).filter((a) => isOpportunity(a.status));
  const roles = (
    stage
      ? items.filter((a) => a.status === stage)
      : openRoles(items, goals.data)
  ).filter((a) =>
    [a.company, a.role, a.location]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <div className="hunt">
      <PageHeading
        title="Opportunities"
        subtitle="Select a role to shortlist it, prepare your CV or record an application."
      >
        <AddRole />
      </PageHeading>
      <Card>
        <div className="hunt-filter">
          <input
            type="search"
            aria-label="Search opportunities"
            placeholder="Search company, role or location"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Opportunity status"
            value={stage ?? ''}
            onChange={(e) =>
              void navigate({
                to: '/opportunities',
                search: {
                  stage: opportunityStatuses.find((s) => s === e.target.value),
                },
              })
            }
          >
            <option value="">All open roles</option>
            {opportunityStatuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {list.error ? (
          <ErrorMessage error={list.error.message} />
        ) : list.isPending ? (
          <p>Loading roles…</p>
        ) : roles.length ? (
          <Roles roles={roles} career={goals.data} />
        ) : (
          <p className="hunt-empty">No opportunities in this view.</p>
        )}
      </Card>
    </div>
  );
}
