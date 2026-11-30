import { useEffect, useState, type FormEvent } from 'react';
import {
  Outlet,
  useBlocker,
  useNavigate,
  useParams,
  useSearch,
  useRouterState,
} from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applicationSchema,
  type Application,
  type ApplicationInput,
} from '@tracker/shared';
import * as queries from './api/queries';
import { applicationsApi } from './api/applications';
import { CvLibraryPage } from './pages/cvs/CvLibraryPage';
import { AppShell } from './components/AppShell/AppShell';
import { ErrorMessage, Toast } from './components/Feedback/Feedback';
import { ApplicationsPage } from './pages/applications/ApplicationsPage';
import { AddApplicationDialog } from './pages/applications/AddApplicationDialog';
import { ApplicationDetailPage } from './pages/application-detail/ApplicationDetailPage';
import { useApplicationFilters } from './pages/applications/useApplicationFilters';

export function App() {
  const navigate = useNavigate();
  const list = useQuery(queries.applications);
  const { applicationId } = useParams({ strict: false });
  const detail = useQuery({
    ...queries.application(applicationId ?? ''),
    enabled: !!applicationId,
  });
  const showingCvs = useRouterState({
    select: (s) => s.location.pathname.startsWith('/cvs'),
  });
  return (
    <AppShell
      applicationCount={list.data?.length ?? 0}
      company={detail.data?.company}
      showingCvs={showingCvs}
      onBack={() =>
        void navigate({
          to: '/applications',
          search: ({ q, status, sort }) => ({ q, status, sort }),
        })
      }
      onCvLibrary={() => void navigate({ to: '/cvs' })}
    >
      <Outlet />
    </AppShell>
  );
}

export function ApplicationList({ adding = false }: { adding?: boolean }) {
  const list = useQuery(queries.applications);
  const filters = useApplicationFilters();
  const navigate = useNavigate();
  const client = useQueryClient();
  const create = useMutation({
    mutationFn: applicationsApi.create,
    onSuccess: (a) => {
      client.setQueryData(queries.application(a.id).queryKey, a);
      return client.invalidateQueries(queries.applications);
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    create.mutate(
      {
        company: String(data.get('company') ?? ''),
        role: String(data.get('role') ?? ''),
      },
      {
        onSuccess: (a) =>
          void navigate({
            to: '/applications/$applicationId',
            params: { applicationId: a.id },
            search: true,
            replace: true,
          }),
      },
    );
  }
  return (
    <>
      {list.error && <ErrorMessage error={list.error.message} />}
      <ApplicationsPage
        {...filters}
        apps={list.data ?? []}
        loading={list.isPending}
        onAdd={() => void navigate({ to: '/applications/new', search: true })}
      />
      {adding && (
        <AddApplicationDialog
          saving={create.isPending}
          error={create.error?.message ?? ''}
          onClose={() =>
            void navigate({ to: '/applications', search: true, replace: true })
          }
          onSubmit={submit}
        />
      )}
    </>
  );
}

export function ApplicationRecord() {
  const { applicationId } = useParams({ from: '/applications/$applicationId' });
  const record = useQuery(queries.application(applicationId));
  if (record.error && !record.data)
    return <ErrorMessage error={record.error.message} />;
  if (!record.data) return <p role="status">Loading application…</p>;
  return <Editor key={applicationId} selected={record.data} />;
}

function Editor({ selected }: { selected: Application }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [edited, setEdited] = useState<ApplicationInput | null>(null);
  const [error, setError] = useState('');
  const original = applicationSchema.parse(selected);
  const draft = edited ?? original;
  const dirty = !!edited && JSON.stringify(edited) !== JSON.stringify(original);
  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm('Discard your unsaved changes?'),
    enableBeforeUnload: dirty,
  });
  const save = useMutation({
    mutationFn: (input: ApplicationInput) =>
      applicationsApi.update(selected.id, input),
    onSuccess: (a) => {
      client.setQueryData(queries.application(a.id).queryKey, a);
      return client.invalidateQueries(queries.applications);
    },
  });
  const { isSuccess, reset } = save;
  useEffect(() => {
    if (!isSuccess) return;
    const timer = window.setTimeout(reset, 4000);
    return () => window.clearTimeout(timer);
  }, [isSuccess, reset]);
  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = applicationSchema.safeParse(draft);
    if (!parsed.success) {
      setError(
        parsed.error.issues
          .map((i) => i.path.join('.') + ': ' + i.message)
          .join('; '),
      );
      return;
    }
    setError('');
    save.mutate(parsed.data, { onSuccess: () => setEdited(null) });
  }
  return (
    <>
      {(error || save.error) && (
        <ErrorMessage
          error={error || save.error!.message}
          onDismiss={() => {
            setError('');
            save.reset();
          }}
        />
      )}
      {save.isSuccess && !dirty && <Toast message="Changes saved" />}
      <ApplicationDetailPage
        selected={selected}
        draft={draft}
        dirty={dirty}
        saving={save.isPending}
        patch={(p) => {
          save.reset();
          setEdited((d) => ({ ...(d ?? original), ...p }));
        }}
        onSave={submit}
        onBack={() => void navigate({ to: '/applications', search: true })}
        onCreateCv={() =>
          void navigate({
            to: '/cvs/new',
            search: { application: selected.id },
          })
        }
      />
    </>
  );
}

export function CvScreen({
  view,
}: {
  view: 'library' | 'profile' | 'new' | 'session';
}) {
  const { application: id } = useSearch({ from: '__root__' });
  const { sessionId } = useParams({ strict: false });
  const record = useQuery({ ...queries.application(id ?? ''), enabled: !!id });
  const navigate = useNavigate();
  if (id && record.error && !record.data)
    return <ErrorMessage error={record.error.message} />;
  if (id && !record.data) return <p role="status">Loading application…</p>;
  const a = record.data;
  return (
    <CvLibraryPage
      key={JSON.stringify([view, id, sessionId])}
      view={view}
      sessionId={sessionId}
      application={
        a
          ? {
              id: a.id,
              job: {
                title: a.role,
                company: a.company,
                url: a.jobLink,
                description: '',
              },
            }
          : null
      }
      onReturn={() =>
        id &&
        void navigate({
          to: '/applications/$applicationId',
          params: { applicationId: id },
        })
      }
    />
  );
}
