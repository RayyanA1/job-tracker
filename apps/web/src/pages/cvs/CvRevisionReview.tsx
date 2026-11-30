import { useState } from 'react';
import type {
  CvProfileEntry,
  SessionFact,
  ReviewedDraft,
} from '@tracker/shared';
import { cvApi } from '../../api/cvs';
function PromoteFact({
  fact,
  sessionId,
}: {
  fact: SessionFact;
  sessionId: string;
}) {
  const [roles, setRoles] = useState<CvProfileEntry[] | null>(null);
  const [role, setRole] = useState(fact.roleId ?? '');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <section>
      <blockquote>{fact.text}</blockquote>
      {roles === null ? (
        <button
          onClick={async () => {
            try {
              setRoles(
                (await cvApi.profile()).entries.filter(
                  (e) => e.kind === 'role',
                ),
              );
            } catch (e) {
              setMessage((e as Error).message);
            }
          }}
        >
          Save to my profile
        </button>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await cvApi.promote(sessionId, fact.id, {
                roleId: role || null,
                kind: role ? 'achievement' : 'project',
                name,
              });
              setRoles(null);
              setMessage('Saved to your CV Profile.');
            } catch (e) {
              setMessage((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          <label>
            Associate with{' '}
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">Standalone project</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.fields['Official title']}
                </option>
              ))}
            </select>
          </label>
          <label>
            {role ? 'Achievement' : 'Project'} name
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button disabled={saving}>Confirm profile entry</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
export function CvRevisionReview({
  draft,
  history,
  onHistory,
}: {
  draft: ReviewedDraft;
  history: ReviewedDraft[];
  onHistory: (rows: ReviewedDraft[]) => void;
}) {
  const [text, setText] = useState('');
  const [experience, setExperience] = useState('');
  const [gap, setGap] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const previous = history.find((r) => r.revision === draft.revision - 1);
  const changes = previous
    ? draft.assessment.requirements.filter(
        (r) =>
          previous.assessment.requirements.find((p) => p.id === r.id)
            ?.status !== r.status,
      )
    : [];
  const priorPassages = previous?.assessment.passages ?? [];
  const edited = draft.assessment.passages.filter(
    (p) => !priorPassages.some((old) => p.text === old.text),
  );
  const removed = priorPassages.filter(
    (p) => !draft.assessment.passages.some((now) => p.text === now.text),
  );
  async function revise() {
    setError('');
    setBusy(true);
    try {
      const next = await cvApi.revise(draft.sessionId, {
        parentId: draft.id,
        requestId,
        text,
        experience,
        requirementId: gap,
      });
      onHistory([...history.filter((r) => r.revision < next.revision), next]);
      setText('');
      setExperience('');
      setGap(null);
      setRequestId(crypto.randomUUID());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const [tab, setTab] = useState('CV');
  const { score, requirements, passages } = draft.assessment;
  return (
    <>
      <p>
        <strong>
          CV relevance ·{' '}
          {score === null ? 'Insufficient detail' : score + '/100'}
        </strong>
      </p>
      {requirements
        .filter(
          (r) => r.category === 'mandatory' && r.status !== 'demonstrated',
        )
        .map((r) => (
          <p key={r.id}>
            Mandatory · {r.status} · {r.quote}
          </p>
        ))}
      <div className="cv-mobile-tabs">
        {['CV', 'Assessment'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="cv-review-columns" data-tab={tab}>
        <section aria-label="Fitted CV">
          <iframe title="Fitted CV" src={cvApi.pdf(draft.id)} />
          <a href={cvApi.pdf(draft.id)} target="_blank" rel="noreferrer">
            Open PDF preview
          </a>
        </section>
        <section aria-label="Assessment">
          <h3>Assessment</h3>
          {requirements.map((r) => (
            <article key={r.id}>
              <h4>{r.quote}</h4>
              <small>
                {r.category} · {r.status}
              </small>
              <p>{r.explanation}</p>
              {r.status !== 'demonstrated' && (
                <button
                  onClick={() => {
                    setGap(r.id);
                    setRequestId(crypto.randomUUID());
                    setTab('Assessment');
                    requestAnimationFrame(() =>
                      document.getElementById('cv-new-experience')?.focus(),
                    );
                  }}
                >
                  Add experience
                </button>
              )}
              {r.passageIds.map((id) => {
                const p = passages.find((p) => p.id === id)!;
                return (
                  <details key={id}>
                    <summary>{p.text}</summary>
                    {p.sources.map((s) => (
                      <p key={s.id}>{s.text}</p>
                    ))}
                  </details>
                );
              })}
              {r.status !== 'demonstrated' &&
                (r.omittedSources.length ? (
                  r.omittedSources.map((s) => (
                    <p key={s.id}>Additional recorded evidence · {s.text}</p>
                  ))
                ) : (
                  <p>No additional evidence identified.</p>
                ))}
            </article>
          ))}
        </section>
      </div>
      {previous && (
        <section>
          <h3>Revision comparison</h3>
          <p>
            Relevance · {previous.assessment.score ?? 'Insufficient detail'} →{' '}
            {score ?? 'Insufficient detail'}
          </p>
          {changes.length ? (
            changes.map((r) => (
              <p key={r.id}>
                {r.quote} ·{' '}
                {
                  previous.assessment.requirements.find((p) => p.id === r.id)
                    ?.status
                }{' '}
                → {r.status}
              </p>
            ))
          ) : (
            <p>Requirement coverage stayed the same.</p>
          )}
          {removed.map((p) => (
            <p key={p.id}>
              <del>{p.text}</del>
            </p>
          ))}
          {edited.map((p) => (
            <p key={p.id}>
              <ins>{p.text}</ins>
            </p>
          ))}
          {draft.details?.unmet.map((s, i) => (
            <p key={i}>Request left open · {s}</p>
          ))}
        </section>
      )}
      <form
        className="cv-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void revise();
        }}
      >
        <fieldset disabled={busy} className="cv-stack">
          <label>
            Revise this CV
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
          {gap && (
            <label>
              Experience for “{requirements.find((r) => r.id === gap)?.quote}”
              <textarea
                id="cv-new-experience"
                value={experience}
                onChange={(e) => {
                  setExperience(e.target.value);
                  setRequestId(crypto.randomUUID());
                }}
              />
            </label>
          )}
          <button disabled={!text.trim() && !experience.trim()}>
            {busy ? 'Revising…' : 'Generate revision'}
          </button>
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      {error.includes('Reload') && (
        <button
          onClick={async () => {
            try {
              onHistory((await cvApi.session(draft.sessionId)).revisions);
              setRequestId(crypto.randomUUID());
              setError('');
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Reload latest revision
        </button>
      )}
      {history
        .filter((r) => r.revision <= draft.revision)
        .flatMap((r) => r.details?.facts ?? [])
        .map((f) => (
          <PromoteFact key={f.id} fact={f} sessionId={draft.sessionId} />
        ))}
    </>
  );
}
