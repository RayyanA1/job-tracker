import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import * as queries from '../../api/queries';
import { CvRevisionReview } from './CvRevisionReview';
import { useState, type FormEvent } from 'react';
import type { CvVersion, JobPosting } from '@tracker/shared';
import { cvApi } from '../../api/cvs';
import { Card } from '../../components/Card/Card';
import { Field } from '../../components/Field/Field';
import { PageHeading } from '../../components/PageHeading/PageHeading';
import { CvProfileView } from './CvProfileView';
import { copyPageBookmarklet, parseCopiedPage } from './copied-page';
import './CvLibraryPage.css';

const blankJob = { url: '', company: '', title: '', description: '' };

export function CvLibraryPage({
  application,
  onReturn,
  view,
  sessionId,
}: {
  application: { id: string; job: JobPosting } | null;
  onReturn: () => void;
  view: 'library' | 'new' | 'profile' | 'session';
  sessionId: string | undefined;
}) {
  const navigate = useNavigate();
  const search = useSearch({ from: '__root__' });
  const client = useQueryClient();
  const context = { application: application?.id };
  const [job, setJob] = useState(application?.job ?? blankJob);
  const [notice, setNotice] = useState('');
  const [pasteError, setPasteError] = useState('');
  const creating = view === 'new';
  const showProfile = view === 'profile';
  const versionList = useQuery({ ...queries.versions, enabled: !showProfile });
  const sessionList = useQuery({ ...queries.sessions, enabled: !showProfile });
  const current = useQuery({
    ...queries.session(sessionId ?? ''),
    enabled: !!sessionId,
  });
  const attachment = useQuery({
    ...queries.attachment(application?.id ?? ''),
    enabled: !!application && !showProfile,
  });
  const versions = versionList.data ?? [];
  const sessions = sessionList.data ?? [];
  const history = current.data?.revisions ?? [];
  const draft = search.revision
    ? history.find((r) => r.id === search.revision)
    : history.at(-1);
  const loading = versionList.isPending;
  const attachedId = attachment.data?.id;
  const read = useMutation({ mutationFn: cvApi.posting });
  const generateDraft = useMutation({
    mutationFn: cvApi.draft,
    onSuccess: (created, posting) => {
      client.setQueryData(queries.session(created.sessionId).queryKey, {
        posting,
        revisions: [created],
      });
      return client.invalidateQueries(queries.sessions);
    },
  });
  const saveVersion = useMutation({
    mutationFn: cvApi.save,
    onSuccess: () => client.invalidateQueries(queries.versions),
  });
  const importVersion = useMutation({
    mutationFn: cvApi.import,
    onSuccess: () => client.invalidateQueries(queries.versions),
  });
  const attachVersion = useMutation({
    mutationFn: (cv: CvVersion) => cvApi.attach(application!.id, cv.id),
    onSuccess: (_, cv) => {
      client.setQueryData(queries.attachment(application!.id).queryKey, cv);
    },
  });
  const busy = read.isPending
    ? 'Reading posting…'
    : generateDraft.isPending
      ? 'Generating draft…'
      : saveVersion.isPending
        ? 'Saving PDF…'
        : importVersion.isPending
          ? 'Importing PDF…'
          : attachVersion.isPending
            ? 'Attaching CV…'
            : '';
  const error =
    pasteError ||
    [
      current,
      versionList,
      sessionList,
      attachment,
      read,
      generateDraft,
      saveVersion,
      importVersion,
      attachVersion,
    ].find((result) => result.error)?.error?.message;

  function update(field: keyof JobPosting, value: string) {
    setJob((job) => ({ ...job, [field]: value }));
  }

  function importPosting(html?: string, url = job.url.trim()) {
    setPasteError('');
    read.mutate(
      { url, html },
      {
        onSuccess: (result) => {
          setJob({
            ...result,
            company: result.company || job.company,
            title: result.title || job.title,
          });
          setNotice('Posting imported. Review the details before generating.');
        },
      },
    );
  }

  async function pasteCopiedPage() {
    let page = null;
    try {
      page = parseCopiedPage(await navigator.clipboard.readText());
    } catch {
      // Clipboard access denied; fall through to the message below.
    }
    if (!page) {
      setPasteError(
        'No copied page found. Run the “Copy job page” bookmarklet on the posting first, then try again.',
      );
      return;
    }
    setJob((job) => ({ ...job, url: page.url }));
    importPosting(page.html, page.url);
  }

  function generate(event: FormEvent) {
    event.preventDefault();
    generateDraft.mutate(job, {
      onSuccess: (created) =>
        void navigate({
          to: '/cvs/sessions/$sessionId',
          params: { sessionId: created.sessionId },
          search: context,
        }),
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
        title={showProfile ? 'My profile' : 'CV Library'}
        subtitle={
          showProfile
            ? 'Manage the experience and evidence behind your CVs.'
            : 'Create and keep track of the CV versions you use.'
        }
      >
        <button
          className="primary"
          onClick={() => void navigate({ to: '/cvs/new', search: context })}
          disabled={creating && !showProfile}
        >
          Create CV
        </button>
      </PageHeading>
      <nav className="cv-view-switch" aria-label="CV Library views">
        <button
          type="button"
          aria-pressed={!showProfile}
          onClick={() => void navigate({ to: '/cvs', search: context })}
        >
          Saved Versions
        </button>
        <button
          type="button"
          aria-pressed={showProfile}
          onClick={() => void navigate({ to: '/cvs/profile', search: context })}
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
                  onClick={() => importPosting()}
                  disabled={!job.url.trim()}
                >
                  Read posting
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => void pasteCopiedPage()}
                >
                  Paste copied page
                </button>
              </div>
              <p className="cv-hint">
                Site blocks “Read posting”? Drag{' '}
                <a
                  ref={(link) =>
                    link?.setAttribute('href', copyPageBookmarklet)
                  }
                  onClick={(event) => event.preventDefault()}
                  title="Drag to your bookmarks bar"
                >
                  Copy job page
                </a>{' '}
                to your bookmarks bar, click it on the posting, then choose
                “Paste copied page”.
              </p>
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
      {sessionId && current.isPending && (
        <p role="status">Loading tailoring session…</p>
      )}
      {current.data && !draft && (
        <p role="alert">
          Revision not found.{' '}
          <Link to="." search={context}>
            Open latest revision
          </Link>
        </p>
      )}
      {draft && (
        <Card className="cv-stack">
          <h2>
            {current.data?.posting.title} · {current.data?.posting.company}
          </h2>
          <label>
            Revision{' '}
            <select
              aria-label="Revision"
              value={draft.id}
              onChange={(e) => {
                void navigate({
                  to: '.',
                  search: { ...search, revision: e.target.value },
                });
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
            disabled={!!busy || versions.some((v) => v.id === draft.id)}
            onClick={() =>
              saveVersion.mutate(draft.id, {
                onSuccess: () => setNotice('CV saved to the library.'),
              })
            }
          >
            Save this version
          </button>
          <CvRevisionReview key={draft.id} draft={draft} history={history} />
        </Card>
      )}
      {sessions.length > 0 && (
        <Card className="cv-stack">
          <h2>Tailoring sessions</h2>
          {sessions.map((s) => (
            <Link
              className="secondary"
              key={s.id}
              to="/cvs/sessions/$sessionId"
              params={{ sessionId: s.id }}
              search={context}
            >
              {s.title} · {s.company}
            </Link>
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
                importVersion.mutate(file, {
                  onSuccess: () => setNotice('PDF imported.'),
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
                    onClick={() =>
                      attachVersion.mutate(cv, {
                        onSuccess: () =>
                          setNotice('CV attached to this application.'),
                      })
                    }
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
