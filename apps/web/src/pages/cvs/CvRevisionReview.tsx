import { useState } from 'react';
import type {
  Coverage,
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

  const [tab, setTab] = useState('Assessment');
  const { score, requirements, passages, summary } = draft.assessment;
  const priority = { mandatory: 0, core: 1, preferred: 2 };
  const gaps = requirements
    .filter((r) => r.status !== 'demonstrated')
    .sort((a, b) => priority[a.category] - priority[b.category]);
  const covered = requirements.filter((r) => r.status === 'demonstrated');
  const latest = draft.id === history.at(-1)?.id;
  function requirement(r: Coverage) {
    return (
      <article key={r.id}>
        <small className="cv-coverage">
          {r.category} · {r.status}
        </small>
        <h4>{r.quote}</h4>
        <p>{r.explanation}</p>
        {r.omittedSources.length > 0 && (
          <details>
            <summary>
              Available profile evidence ({r.omittedSources.length})
            </summary>
            {r.omittedSources.map((s) => (
              <blockquote key={s.id}>{s.text}</blockquote>
            ))}
          </details>
        )}
        {r.passageIds.length > 0 && (
          <details>
            <summary>CV evidence ({r.passageIds.length})</summary>
            {r.passageIds.map((id) => {
              const passage = passages.find((p) => p.id === id)!;
              return (
                <div key={id}>
                  <blockquote>{passage.text}</blockquote>
                  <details>
                    <summary>Profile sources</summary>
                    {passage.sources.map((s) => (
                      <p key={s.id}>{s.text}</p>
                    ))}
                  </details>
                </div>
              );
            })}
          </details>
        )}
        {latest &&
          r.status !== 'demonstrated' &&
          (gap === r.id ? (
            <div className="cv-stack cv-inline-edit">
              <label>
                Your experience
                <textarea
                  autoFocus
                  value={experience}
                  disabled={busy}
                  placeholder="What did you do, and what was the outcome?"
                  onChange={(e) => {
                    setExperience(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                />
              </label>
              <div className="cv-actions">
                <button
                  className="primary"
                  disabled={busy || !experience.trim()}
                  onClick={() => void revise()}
                >
                  {busy ? 'Revising…' : 'Generate revision'}
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    setGap(null);
                    setExperience('');
                    setRequestId(crypto.randomUUID());
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              className="secondary"
              disabled={busy || !!experience.trim()}
              onClick={() => {
                setGap(r.id);
                setRequestId(crypto.randomUUID());
              }}
            >
              Add experience
            </button>
          ))}
      </article>
    );
  }
  return (
    <>
      <section className="cv-verdict" aria-label="CV relevance">
        <h3>CV relevance</h3>
        <strong className="cv-score">
          {score === null ? 'Insufficient detail' : score + '/100'}
        </strong>
        {previous && (
          <p className="cv-score-change">
            Previous revision ·{' '}
            {previous.assessment.score === null
              ? 'Insufficient detail'
              : previous.assessment.score + '/100'}
          </p>
        )}
        {summary && <p>{summary}</p>}
        {summary === null && (
          <p>Gemini’s summary was unavailable for this revision.</p>
        )}
        {previous &&
          (changes.length ? (
            <ul>
              {changes.map((r) => (
                <li key={r.id}>
                  {r.quote} ·{' '}
                  {
                    previous.assessment.requirements.find((p) => p.id === r.id)
                      ?.status
                  }{' '}
                  → {r.status}
                </li>
              ))}
            </ul>
          ) : (
            <p>Requirement coverage stayed the same.</p>
          ))}
      </section>
      <div className="cv-mobile-tabs cv-view-switch">
        {['Assessment', 'CV preview'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="cv-review-columns" data-tab={tab}>
        <section aria-label="Assessment">
          <h3>Gaps to address ({gaps.length})</h3>
          {gaps.map(requirement)}
          {!requirements.length && (
            <p>No assessable requirements were identified in the posting.</p>
          )}
          {!!covered.length && (
            <details className="cv-covered">
              <summary>Covered requirements ({covered.length})</summary>
              {covered.map(requirement)}
            </details>
          )}
        </section>
        <section aria-label="Fitted CV">
          <h3>CV preview</h3>
          <iframe title="Fitted CV" src={cvApi.pdf(draft.id)} />
          <a href={cvApi.pdf(draft.id)} target="_blank" rel="noreferrer">
            Open PDF preview
          </a>
        </section>
      </div>
      {previous && (
        <details className="cv-comparison">
          <summary>Compare wording with revision {previous.revision}</summary>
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
          {!edited.length && !removed.length && <p>No wording changes.</p>}
        </details>
      )}
      {draft.details?.unmet.map((s, i) => (
        <p key={i}>Request left open · {s}</p>
      ))}
      {latest && (
        <form
          className="cv-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void revise();
          }}
        >
          <fieldset disabled={busy} className="cv-stack">
            <label>
              General revision instructions
              <textarea
                value={text}
                placeholder="For example, shorten the introduction."
                onChange={(e) => {
                  setText(e.target.value);
                  setRequestId(crypto.randomUUID());
                }}
              />
            </label>
            <button
              className="primary"
              disabled={!text.trim() && !experience.trim()}
            >
              {busy ? 'Revising…' : 'Generate revision'}
            </button>
          </fieldset>
        </form>
      )}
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
