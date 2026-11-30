import type { RevisionFeedback, ProfileAssociation } from '@tracker/shared';
import type {
  ReviewedDraft,
  SessionHistory,
  SessionSummary,
  CvProfile,
  CvVersion,
  JobPosting,
} from '@tracker/shared';
import { api } from './client';

export const cvApi = {
  revise: (id: string, feedback: RevisionFeedback) =>
    api<ReviewedDraft>('/cvs/sessions/' + id + '/revisions', 'POST', feedback),
  promote: (id: string, factId: string, value: ProfileAssociation) =>
    api('/cvs/sessions/' + id + '/facts/' + factId + '/profile', 'POST', value),
  sessions: () => api<SessionSummary[]>('/cvs/sessions'),
  session: (id: string) =>
    api<SessionHistory>('/cvs/sessions/' + encodeURIComponent(id)),
  profile: () => api<CvProfile>('/cvs/profile'),
  list: () => api<CvVersion[]>('/cvs'),
  posting: ({ url, html }: { url: string; html?: string | undefined }) =>
    api<JobPosting>('/cvs/posting', 'POST', { url, html }),
  draft: (job: JobPosting) => api<ReviewedDraft>('/cvs/drafts', 'POST', job),
  save: (id: string) => api<CvVersion>(`/cvs/drafts/${id}/save`, 'POST'),
  getAttachment: (id: string) =>
    api<CvVersion | null>(`/cvs/applications/${id}`),
  attach: (id: string, cvId: string | null) =>
    api(`/cvs/applications/${id}`, 'PUT', { cvId }),
  pdf: (id: string, download = false) =>
    `/api/cvs/${id}/pdf${download ? '?download=1' : ''}`,
  async import(file: File): Promise<CvVersion> {
    const response = await fetch(
      `/api/cvs/import?name=${encodeURIComponent(file.name)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf' },
        body: file,
      },
    );
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error ?? 'Could not import the PDF.');
    return data;
  },
};
