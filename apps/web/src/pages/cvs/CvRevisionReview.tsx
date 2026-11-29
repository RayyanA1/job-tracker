import { useState } from 'react';
import type { ReviewedDraft } from '@tracker/shared';
import { cvApi } from '../../api/cvs';
export function CvRevisionReview({ draft }: { draft: ReviewedDraft }) {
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
    </>
  );
}
