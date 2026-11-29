import { CvRevisionReview } from './CvRevisionReview';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  SessionSummary,
  ReviewedDraft,
  CvVersion,
  JobPosting,
} from '@tracker/shared';
import { cvApi } from '../../api/cvs';
import { Card } from '../../components/Card/Card';
import { Field } from '../../components/Field/Field';
import { PageHeading } from '../../components/PageHeading/PageHeading';
import { CvProfileView } from './CvProfileView';
import './CvLibraryPage.css';

const blankJob = { url: '', company: '', title: '', description: '' };

export function CvLibraryPage({
  application,
  onReturn,
}: {
  application: { id: string; job: JobPosting } | null;
  onReturn: () => void;
}) {
  const [showProfile, setShowProfile] = useState(false);
  const [job, setJob] = useState(application?.job ?? blankJob);
  const [versions, setVersions] = useState<CvVersion[]>([]);
  const [draft, setDraft] = useState<ReviewedDraft | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [history, setHistory] = useState<ReviewedDraft[]>([]);
  const [saved, setSaved] = useState<CvVersion | null>(null);
  const [attachedId, setAttachedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(!!application);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    cvApi
      .sessions()
      .then((rows) => {
        if (active) setSessions(rows);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    cvApi
      .list()
      .then((list) => {
        if (active)
          setVersions((current) => [
            ...current,
            ...list.filter((item) => !current.some((cv) => cv.id === item.id)),
          ]);
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function perform(action: string, run: () => Promise<void>) {
    setError('');
    setNotice('');
    setBusy(action);
    try {
      await run();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy('');
    }
  }

  function update(field: keyof JobPosting, value: string) {
    setJob((job) => ({ ...job, [field]: value }));
  }

  function importPosting() {
    return perform('Reading posting…', async () => {
      const result = await cvApi.posting(job.url.trim());
      setJob({
        ...result,
        company: result.company || job.company,
        title: result.title || job.title,
      });
      setNotice('Posting imported. Review the details before generating.');
    });
  }

  function generate(event: FormEvent) {
    event.preventDefault();
    void perform('Generating draft…', async () => {
      const created = await cvApi.draft(job);
      setDraft(created);
      setHistory([created]);
      setCreating(false);
      setSessions((rows) => [
        { id: created.sessionId, title: job.title, company: job.company },
        ...rows,
      ]);
      setSaved(null);
      setNotice('Draft ready. Review the wording and its profile sources.');
    });
  }

  function save() {
    if (!draft) return;
    void perform('Saving PDF…', async () => {
      const version = await cvApi.save(draft.id);
      setSaved(version);
      setVersions((current) => [
        version,
        ...current.filter((cv) => cv.id !== version.id),
      ]);
      setNotice('CV saved to the library.');
    });
  }

  function attach(version: CvVersion) {
    if (!application) return;
    void perform('Attaching CV…', async () => {
      await cvApi.attach(application.id, version.id);
      setAttachedId(version.id);
      setNotice('CV attached to this application.');
    });
  }

  const header = (
    <>
      {application && (
        <button type="button" className="back" onClick={onReturn}>
          Back to application
        </button>
      )}
      <PageHeading
        title="CV Library"
        subtitle="Create and keep track of the CV versions you use."
      >
        <button
          className="primary"
          onClick={() => {
            setShowProfile(false);
            setDraft(null);
            setSaved(null);
            setCreating(true);
          }}
          disabled={creating && !showProfile}
        >
          Create CV
        </button>
      </PageHeading>
      <nav className="cv-view-switch" aria-label="CV Library views">
        <button
          type="button"
          aria-pressed={!showProfile}
          onClick={() => setShowProfile(false)}
        >
          Saved Versions
        </button>
        <button
          type="button"
          aria-pressed={showProfile}
          onClick={() => setShowProfile(true)}
        >
          CV Profile
        </button>
      </nav>
    </>
  );

  if (showProfile) {
    return (
      <div className="cv-stack">
        {header}
        <CvProfileView />
      </div>
    );
  }

  return (
    <div className="cv-stack">
      {header}
      {error && (
        <p className="cv-error" role="alert">
          {error}
        </p>
      )}
      {(busy || notice) && <p role="status">{busy || notice}</p>}
      {creating && (
        <Card className="cv-stack">
          <h2>Create a tailored CV</h2>
          <form onSubmit={generate} className="cv-stack">
            <fieldset disabled={!!busy} className="editor-fields cv-stack">
              <div className="cv-actions">
                <Field label="Job URL">
                  <input
                    type="url"
                    value={job.url}
                    onChange={(event) => update('url', event.target.value)}
                  />
                </Field>
                <button
                  className="secondary"
                  type="button"
                  onClick={importPosting}
                  disabled={!job.url.trim()}
                >
                  Read posting
                </button>
              </div>
              <div className="cv-fields">
                <Field label="Job title">
                  <input
                    required
                    maxLength={200}
                    value={job.title}
                    onChange={(event) => update('title', event.target.value)}
                  />
                </Field>
                <Field label="Company">
                  <input
                    maxLength={200}
                    value={job.company}
                    onChange={(event) => update('company', event.target.value)}
                  />
                </Field>
              </div>
              <Field label="Job description">
                <textarea
                  required
                  rows={8}
                  maxLength={30_000}
                  placeholder="Read the posting or paste the job description here."
                  value={job.description}
                  onChange={(event) =>
                    update('description', event.target.value)
                  }
                />
              </Field>
              <button className="primary">Generate draft</button>
            </fieldset>
          </form>
        </Card>
      )}
      {draft && (
        <Card className="cv-stack">
          <h2>
            {job.title} · {job.company}
          </h2>
          <label>
            Revision{' '}
            <select
              aria-label="Revision"
              value={draft.id}
              onChange={(e) => {
                setDraft(history.find((r) => r.id === e.target.value)!);
                setSaved(null);
              }}
            >
              {history.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.revision}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={!!busy || saved?.id === draft.id}
            onClick={save}
          >
            Save this version
          </button>
          <CvRevisionReview
            key={draft.sessionId}
            draft={draft}
            history={history}
            onHistory={(rows) => {
              setHistory(rows);
              setDraft(rows.at(-1)!);
              setSaved(null);
            }}
          />
        </Card>
      )}
      {sessions.length > 0 && (
        <Card className="cv-stack">
          <h2>Tailoring sessions</h2>
          {sessions.map((s) => (
            <button
              className="secondary"
              disabled={!!busy}
              key={s.id}
              onClick={() =>
                void perform('Opening session…', async () => {
                  const data = await cvApi.session(s.id);
                  setHistory(data.revisions);
                  setDraft(data.revisions.at(-1)!);
                  setJob(data.posting);
                  setCreating(false);
                  setSaved(null);
                })
              }
            >
              {s.title} · {s.company}
            </button>
          ))}
        </Card>
      )}
      <Card className="cv-stack">
        <h2>Saved versions</h2>
        <div className="cv-stack">
          <Field label="Import an existing CV (PDF)">
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={!!busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (!file) return;
                void perform('Importing PDF…', async () => {
                  const version = await cvApi.import(file);
                  setVersions((current) => [version, ...current]);
                  setNotice('PDF imported.');
                });
              }}
            />
          </Field>
          {loading && <p>Loading saved CVs…</p>}
          {!loading && !versions.length && <p>No CVs saved yet.</p>}
          {versions.map((cv) => (
            <div key={cv.id} className="cv-version">
              <div>
                <strong>{cv.name}</strong>
                <small>
                  {cv.kind === 'imported' ? 'Imported' : 'Generated'} ·{' '}
                  {new Date(cv.createdAt).toLocaleString()}
                </small>
              </div>
              <div className="cv-actions">
                <a href={cvApi.pdf(cv.id)} target="_blank" rel="noreferrer">
                  Preview
                </a>
                <a href={cvApi.pdf(cv.id, true)}>Download</a>
                {application && (
                  <button
                    className="secondary"
                    disabled={!!busy || attachedId === cv.id}
                    onClick={() => attach(cv)}
                  >
                    {attachedId === cv.id
                      ? 'Attached'
                      : 'Attach to application'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
