import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as queries from '../../api/queries';
import { cvApi } from '../../api/cvs';
import { Card } from '../../components/Card/Card';
import { Field } from '../../components/Field/Field';
import './CvLibraryPage.css';

export function CvAttachment({
  applicationId,
  onCreate,
}: {
  applicationId: string;
  onCreate: () => void;
}) {
  const client = useQueryClient();
  const versionList = useQuery(queries.versions);
  const attachment = useQuery(queries.attachment(applicationId));
  const [choice, setSelection] = useState<string>();
  const attached = attachment.data;
  const selection = choice ?? attached?.id ?? '';
  const versions = versionList.data ?? [];
  const mutation = useMutation({
    mutationFn: (id: string) => cvApi.attach(applicationId, id || null),
    onSuccess: (_, id) => {
      client.setQueryData(
        queries.attachment(applicationId).queryKey,
        versions.find((cv) => cv.id === id) ?? null,
      );
      setSelection(undefined);
    },
  });
  const busy =
    versionList.isPending || attachment.isPending || mutation.isPending;
  const error = (versionList.error ?? attachment.error ?? mutation.error)
    ?.message;
  return (
    <Card className="cv-stack">
      <h2>CV Library</h2>
      <div className="cv-stack">
        {error && <p role="alert">{error}</p>}
        {attached && (
          <p>
            Attached CV{' '}
            <a href={cvApi.pdf(attached.id)} target="_blank" rel="noreferrer">
              {attached.name}
            </a>
          </p>
        )}
        {versions.length > 0 && (
          <div className="cv-actions">
            <Field label="CV version">
              <select
                value={selection}
                onChange={(event) => setSelection(event.target.value)}
                disabled={busy}
              >
                <option value="">No CV attached</option>
                {versions.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {cv.name} ({new Date(cv.createdAt).toLocaleString()})
                  </option>
                ))}
              </select>
            </Field>
            <button
              className="secondary"
              type="button"
              onClick={() => mutation.mutate(selection)}
              disabled={busy || selection === (attached?.id ?? '')}
            >
              {selection ? 'Attach version' : 'Remove attachment'}
            </button>
          </div>
        )}
        <button type="button" className="secondary" onClick={onCreate}>
          Create CV
        </button>
      </div>
    </Card>
  );
}
