import { useState, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { cvApi } from '../../api/cvs';
import { applicationsApi } from '../../api/applications';
import * as queries from '../../api/queries';
import { Field } from '../../components/Field/Field';
import { Card } from '../../components/Card/Card';
import { ErrorMessage } from '../../components/Feedback/Feedback';
import { PageHeading } from '../../components/PageHeading/PageHeading';

export function ImportRole() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const list = useQuery(queries.applications);
  const [job, setJob] = useState({
    company: '',
    title: '',
    url: '',
    description: '',
  });
  const dirty = useRef(false);
  useBlocker({
    shouldBlockFn: () => dirty.current && !window.confirm('Discard this role?'),
    enableBeforeUnload: true,
  });
  const read = useMutation({
    mutationFn: cvApi.posting,
    onSuccess: (value) => {
      dirty.current = true;
      setJob((old) => ({
        ...value,
        company: value.company || old.company,
        title: value.title || old.title,
        url: value.url || old.url,
      }));
    },
  });
  const save = useMutation({
    mutationFn: applicationsApi.create,
    onSuccess: async (a) => {
      client.setQueryData(queries.application(a.id).queryKey, a);
      await client.invalidateQueries(queries.applications);
      dirty.current = false;
      void navigate({
        to: '/applications/$applicationId',
        params: { applicationId: a.id },
        replace: true,
      });
    },
  });
  const duplicate = list.data?.find(
    (a) => job.url.trim() && a.jobLink === job.url.trim(),
  );
  function update(key: keyof typeof job, value: string) {
    setJob((old) => ({ ...old, [key]: value }));
    read.reset();
  }
  return (
    <form
      className="hunt hunt-form"
      onChange={() => {
        dirty.current = true;
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget));
        save.mutate({
          ...values,
          company: job.company,
          role: job.title,
          description: job.description,
          jobLink: job.url.trim(),
          status:
            values.status === 'Shortlisted' ? 'Shortlisted' : 'Discovered',
        });
      }}
    >
      <PageHeading
        title="Add an opportunity"
        subtitle="Read a public listing or enter the details yourself."
      >
        <Link className="hunt-link" to="/opportunities">
          Cancel
        </Link>
      </PageHeading>
      <fieldset disabled={read.isPending || save.isPending}>
        <Card>
          <h2>Job listing</h2>
          <Field label="Job link">
            <input
              type="url"
              maxLength={4000}
              placeholder="https://…"
              value={job.url}
              onChange={(e) => update('url', e.target.value)}
            />
          </Field>
          <div className="hunt-actions">
            <button
              type="button"
              className="secondary"
              disabled={!job.url.trim()}
              onClick={() => {
                if (
                  job.description &&
                  !window.confirm('Replace the details with the listing?')
                )
                  return;
                read.mutate({ url: job.url.trim() });
              }}
            >
              {read.isPending ? 'Reading…' : 'Read posting'}
            </button>
            <small>
              Uses Gemini. You can also paste the description below.
            </small>
          </div>
          {duplicate && (
            <p role="status">
              Already tracked as{' '}
              <Link
                to="/applications/$applicationId"
                params={{ applicationId: duplicate.id }}
              >
                {duplicate.company} · {duplicate.role}
              </Link>
            </p>
          )}
          {read.error && <ErrorMessage error={read.error.message} />}
          {read.isSuccess && (
            <p role="status">Check the imported details before saving.</p>
          )}
          <div className="grid2">
            <Field label="Company *">
              <input
                required
                pattern=".*\S.*"
                maxLength={200}
                value={job.company}
                onChange={(e) => update('company', e.target.value)}
              />
            </Field>
            <Field label="Role *">
              <input
                required
                pattern=".*\S.*"
                maxLength={200}
                value={job.title}
                onChange={(e) => update('title', e.target.value)}
              />
            </Field>
            <Field label="Location and remote policy">
              <input name="location" maxLength={500} />
            </Field>
            <Field label="Compensation">
              <input name="compensation" maxLength={500} />
            </Field>
            <Field label="Application deadline">
              <input type="date" name="deadline" />
            </Field>
            <Field label="Save as">
              <select name="status">
                <option>Discovered</option>
                <option>Shortlisted</option>
              </select>
            </Field>
          </div>
          <Field label="Job description">
            <textarea
              rows={9}
              maxLength={30000}
              value={job.description}
              onChange={(e) => update('description', e.target.value)}
            />
          </Field>
        </Card>
        {save.error && <ErrorMessage error={save.error.message} />}
        <button className="primary" disabled={!!duplicate}>
          {save.isPending ? 'Saving…' : 'Save opportunity'}
        </button>
      </fieldset>
    </form>
  );
}
