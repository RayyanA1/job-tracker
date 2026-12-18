import { useState } from 'react';
import { useBlocker } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CvProfile, CvProfileEntry } from '@tracker/shared';
import { api } from '../../api/client';
import { profile as profileQuery } from '../../api/queries';
import { Card } from '../../components/Card/Card';
import { ErrorMessage } from '../../components/Feedback/Feedback';
import { Field } from '../../components/Field/Field';

const fields = {
  role: ['Official title', 'Dates', 'Scope'],
  achievement: ['Contribution'],
  project: ['Contribution'],
  education: ['Qualification', 'Dates'],
  skill: ['Experience'],
};
type Kind = CvProfileEntry['kind'];

export function ProfileEditor({
  initial,
  close,
}: {
  initial: CvProfile;
  close: () => void;
}) {
  const [previous] = useState(initial);
  const [profile, setProfile] = useState(initial);
  const [kind, setKind] = useState<Kind>('role');
  const client = useQueryClient();
  const dirty = previous !== profile;
  useBlocker({
    shouldBlockFn: () => dirty && !window.confirm('Discard profile edits?'),
    enableBeforeUnload: dirty,
  });
  const save = useMutation({
    mutationFn: () =>
      api<CvProfile>('/cvs/profile', 'PUT', { previous, profile }),
    onSuccess: (value) => {
      client.setQueryData(profileQuery.queryKey, value);
      close();
    },
  });
  function input(
    key:
      | 'name'
      | 'location'
      | 'phone'
      | 'email'
      | 'links'
      | 'background'
      | 'interests'
      | 'focus',
    label: string,
    large = false,
  ) {
    const props = {
      value: profile[key] ?? '',
      onChange: (e: { target: { value: string } }) =>
        setProfile({ ...profile, [key]: e.target.value }),
    };
    return (
      <Field label={label}>
        {large ? <textarea rows={3} {...props} /> : <input {...props} />}
      </Field>
    );
  }
  function add() {
    const entry: CvProfileEntry = {
      id: crypto.randomUUID(),
      kind,
      name: '',
      fields: {},
      skills: [],
      evidence: [],
    };
    setProfile({ ...profile, entries: [...profile.entries, entry] });
  }
  const roles = profile.entries.filter((item) => item.kind === 'role');
  const skills = profile.entries.filter((item) => item.kind === 'skill');
  return (
    <form
      className="hunt-form"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <fieldset disabled={save.isPending}>
        <Card>
          <h2>Professional profile</h2>
          <div className="grid2">
            {input('name', 'Name')}
            {input('location', 'Location')}
            {input('email', 'Email')}
            {input('phone', 'Phone')}
          </div>
          {input('links', 'Links')}
          <Field label="Headlines, one per line">
            <textarea
              defaultValue={profile.headlines.join('\n')}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  headlines: e.target.value
                    .split('\n')
                    .map((v) => v.trim())
                    .filter(Boolean),
                })
              }
            />
          </Field>
          {input('background', 'Background', true)}
          {input('interests', 'Interests', true)}
          {input('focus', 'CV focus', true)}
        </Card>
        <Card>
          <h2>Experience and evidence</h2>
          {profile.entries.map((entry) => {
            function patch(changes: Partial<CvProfileEntry>) {
              setProfile({
                ...profile,
                entries: profile.entries.map((item) =>
                  item === entry ? { ...entry, ...changes } : item,
                ),
              });
            }
            const fresh = !previous.entries.some(
              (item) => item.id === entry.id,
            );
            const linked = profile.entries.some(
              (item) =>
                item.roleId === entry.id ||
                item.skills.includes(entry.id) ||
                item.evidence.includes(entry.id),
            );
            return (
              <details
                key={entry.id}
                className="nested"
                open={fresh || undefined}
              >
                <summary>
                  {entry.kind} · {entry.name || 'New entry'}
                </summary>
                <Field label={entry.kind === 'role' ? 'Employer' : 'Name'}>
                  <input
                    required
                    value={entry.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </Field>
                {(entry.kind === 'project' || entry.kind === 'achievement') && (
                  <Field label="Associated role">
                    <select
                      required={entry.kind === 'achievement'}
                      value={entry.roleId ?? ''}
                      onChange={(e) =>
                        patch({ roleId: e.target.value || undefined })
                      }
                    >
                      <option value="">Choose a role</option>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name} · {role.fields['Official title']}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {[
                  ...new Set([
                    ...fields[entry.kind],
                    ...Object.keys(entry.fields),
                  ]),
                ].map((name) => (
                  <Field key={name} label={name}>
                    <textarea
                      rows={2}
                      required={
                        (entry.kind === 'role' &&
                          ['Official title', 'Dates'].includes(name)) ||
                        (['achievement', 'project'].includes(entry.kind) &&
                          name === 'Contribution')
                      }
                      value={entry.fields[name] ?? ''}
                      onChange={(e) =>
                        patch({
                          fields: { ...entry.fields, [name]: e.target.value },
                        })
                      }
                    />
                  </Field>
                ))}
                {entry.kind !== 'skill' && skills.length > 0 && (
                  <Field label="Related skills">
                    <select
                      multiple
                      value={entry.skills}
                      onChange={(e) =>
                        patch({
                          skills: Array.from(
                            e.target.selectedOptions,
                            (o) => o.value,
                          ),
                        })
                      }
                    >
                      {skills.map((skill) => (
                        <option key={skill.id} value={skill.id}>
                          {skill.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {fresh && (
                  <button
                    type="button"
                    className="remove"
                    disabled={linked}
                    onClick={() =>
                      setProfile({
                        ...profile,
                        entries: profile.entries.filter(
                          (item) => item !== entry,
                        ),
                      })
                    }
                  >
                    Discard new entry
                  </button>
                )}
              </details>
            );
          })}
          <div className="hunt-actions">
            <select
              style={{ width: 'auto' }}
              aria-label="Entry type"
              value={kind}
              onChange={(e) => setKind(e.target.value as Kind)}
            >
              {Object.keys(fields).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <button type="button" className="secondary" onClick={add}>
              Add entry
            </button>
          </div>
        </Card>
        {save.error && <ErrorMessage error={save.error.message} />}
        <div className="hunt-actions">
          <button className="primary" disabled={!dirty}>
            Save profile
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (!dirty || window.confirm('Discard profile edits?')) close();
            }}
          >
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}
