import { useState } from 'react';
import { Link, useBlocker } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Career } from '@tracker/shared';
import { career } from '../../api/queries';
import { api } from '../../api/client';
import { Card } from '../../components/Card/Card';
import { PageHeading } from '../../components/PageHeading/PageHeading';
import { Field } from '../../components/Field/Field';
import { ErrorMessage, Toast } from '../../components/Feedback/Feedback';

export function CareerPage() {
  const query = useQuery(career);
  if (query.error) return <ErrorMessage error={query.error.message} />;
  if (!query.data) return <p>Loading goals…</p>;
  return <Goals saved={query.data} />;
}

function Goals({ saved }: { saved: Career }) {
  const client = useQueryClient();
  const [dirty, setDirty] = useState(false);
  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm('Discard your unsaved goals?'),
    enableBeforeUnload: dirty,
  });
  const save = useMutation({
    mutationFn: (value: Career) => api<Career>('/career', 'PUT', value),
    onSuccess: (value) => {
      client.setQueryData(career.queryKey, value);
      setDirty(false);
    },
  });
  function field(key: keyof Career, label: string, rows = 0) {
    const value = saved[key];
    const props = {
      name: key,
      defaultValue: Array.isArray(value) ? value.join('\n') : value,
      maxLength: 5000,
    };
    return (
      <Field label={label}>
        {rows ? (
          <textarea {...props} rows={rows} />
        ) : (
          <input {...props} type={key === 'startMonth' ? 'month' : 'text'} />
        )}
      </Field>
    );
  }
  return (
    <form
      className="hunt hunt-form"
      onChange={() => {
        setDirty(true);
        save.reset();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const roles = (key: string) =>
          String(data.get(key))
            .split(/[,\n]/)
            .map((s) => s.trim())
            .filter(Boolean);
        save.mutate({
          ...saved,
          ...Object.fromEntries(data),
          priorityRoles: roles('priorityRoles'),
          otherRoles: roles('otherRoles'),
        });
      }}
    >
      <PageHeading
        title="Career goals"
        subtitle="Set your direction and keep your search criteria in one place."
      >
        <Link className="hunt-link secondary" to="/cvs/profile">
          My profile
        </Link>
      </PageHeading>
      <fieldset disabled={save.isPending}>
        <Card>
          <h2>Direction</h2>
          {field('goal', 'What do you want from your next role?', 2)}
          {field('ambition', 'Long-term ambition', 2)}
          {field('development', 'Experience you want to gain', 3)}
        </Card>
        <Card>
          <h2>Role preferences</h2>
          <p className="hunt-caption">
            Enter one title per line. The dashboard highlights listings
            containing a priority title. Other preferences are for reference.
          </p>
          <div className="grid2">
            {field('priorityRoles', 'Priority titles', 7)}
            {field('otherRoles', 'Other titles to consider', 7)}
          </div>
          {field('skills', 'Strengths to use', 3)}
        </Card>
        <Card>
          <h2>Requirements and availability</h2>
          <div className="grid2">
            <Field label="Working arrangement">
              <select name="workMode" defaultValue={saved.workMode}>
                {['Flexible', 'Remote only', 'Hybrid', 'On-site'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            {field('location', 'Location and eligibility')}
            {field('startMonth', 'Target start month')}
            {field('compensation', 'Compensation expectations')}
            {field('travel', 'Travel tolerance')}
          </div>
          {field('constraints', 'Deal-breakers and details to verify', 3)}
        </Card>
        <Card>
          <h2>Professional background</h2>
          <p className="hunt-caption">
            Private notes for applications. These stay separate from your CV
            facts.
          </p>
          {field('narrative', 'Your career story', 4)}
          {field(
            'examples',
            'Examples of leadership, customer work and results',
            5,
          )}
          {field('writingStyle', 'Writing preferences', 2)}
        </Card>
        {save.error && <ErrorMessage error={save.error.message} />}
        {save.isSuccess && <Toast message="Career goals saved" />}
        <button className="primary">
          {save.isPending ? 'Saving…' : 'Save career goals'}
        </button>
      </fieldset>
    </form>
  );
}
