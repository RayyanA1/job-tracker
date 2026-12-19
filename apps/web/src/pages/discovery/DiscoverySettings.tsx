import { useState } from 'react';
import { useBlocker } from '@tanstack/react-router';
import type { SearchSettings } from '@tracker/shared';
import { Card } from '../../components/Card/Card';
import { Field } from '../../components/Field/Field';
import type { Action } from './useDiscovery';

export function DiscoverySettings({
  settings,
  action,
}: {
  settings: SearchSettings;
  action: Action;
}) {
  const [dirty, setDirty] = useState(false);
  useBlocker({
    shouldBlockFn: () => dirty && !window.confirm('Discard search settings?'),
    enableBeforeUnload: dirty,
  });
  function field(
    name: 'days' | 'limit' | 'sectors' | 'stages' | 'companySize' | 'minimum',
    label: string,
  ) {
    const number = typeof settings[name] === 'number';
    return (
      <Field label={label}>
        <input
          type={number ? 'number' : 'text'}
          min={1}
          max={name === 'limit' ? 30 : 365}
          required={number || name === 'sectors' || name === 'stages'}
          name={name}
          defaultValue={settings[name]}
        />
      </Field>
    );
  }
  return (
    <form
      className="hunt-form"
      onChange={() => {
        setDirty(true);
        action.reset();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const value = {
          ...settings,
          ...Object.fromEntries(form),
          days: Number(form.get('days')),
          limit: Number(form.get('limit')),
          daily: form.has('daily'),
          web: form.has('web'),
          ai: form.has('ai'),
        };
        action.mutate(
          { path: 'settings', body: value },
          { onSuccess: () => setDirty(false) },
        );
      }}
    >
      <fieldset disabled={action.isPending}>
        <Card>
          <h2>Search schedule and usage</h2>
          <label className="discover-toggle">
            <input
              name="daily"
              type="checkbox"
              defaultChecked={settings.daily}
            />
            Run daily while the backend is running
          </label>
          <label className="discover-toggle">
            <input name="web" type="checkbox" defaultChecked={settings.web} />
            Find employers and funding announcements with Google Search via
            Gemini
          </label>
          <label className="discover-toggle">
            <input name="ai" type="checkbox" defaultChecked={settings.ai} />
            Assess roles with Gemini using my profile and career goals
          </label>
          <p className="hunt-caption">
            Web search sends target titles, work preferences and funding
            criteria. Assessments include your career notes and experience. Your
            configured API plan may charge for usage.
          </p>
          {field('limit', 'Maximum roles to assess per run (1–30)')}
          <p className="hunt-caption">
            Up to two web requests and one assessment request per five roles.
            Without AI assessment, title matches appear for manual review
            without strong match alerts.
          </p>
        </Card>
        <Card>
          <h2>Funding radar</h2>
          <div className="grid2">
            {field('days', 'Announcement window in days (1–365)')}
            {field('minimum', 'Preferred minimum funding')}
            {field('stages', 'Rounds, separated by commas')}
            {field('sectors', 'Industries')}
            {field('companySize', 'Preferred company size')}
          </div>
        </Card>
        <button className="primary">Save settings</button>{' '}
        {action.isSuccess && !dirty && (
          <span role="status">Settings saved</span>
        )}
      </fieldset>
    </form>
  );
}
