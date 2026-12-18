import type { Career } from '@tracker/shared';
import { api } from './client';
import { queryOptions } from '@tanstack/react-query';
import { applicationsApi } from './applications';
import { cvApi } from './cvs';

export const applications = queryOptions({
  queryKey: ['applications'],
  queryFn: applicationsApi.list,
});
export const application = (id: string) =>
  queryOptions({
    queryKey: ['application', id],
    queryFn: () => applicationsApi.get(id),
  });
export const versions = queryOptions({
  queryKey: ['cvVersions'],
  queryFn: cvApi.list,
});
export const sessions = queryOptions({
  queryKey: ['cvSessions'],
  queryFn: cvApi.sessions,
});
export const session = (id: string) =>
  queryOptions({
    queryKey: ['cvSession', id],
    queryFn: () => cvApi.session(id),
  });
export const attachment = (id: string) =>
  queryOptions({
    queryKey: ['cvAttachment', id],
    queryFn: () => cvApi.getAttachment(id),
  });
export const profile = queryOptions({
  queryKey: ['cvProfile'],
  queryFn: cvApi.profile,
});
export const career = queryOptions({
  queryKey: ['career'],
  queryFn: () => api<Career>('/career'),
});
