import { useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Discovery, Application, Match } from '@tracker/shared';
import { api } from '../../api/client';
import { applications } from '../../api/queries';

export function useDiscovery() {
  const client = useQueryClient();
  const discovery = useQuery({
    queryKey: ['discovery'],
    queryFn: () => api<Discovery>('/discovery'),
    refetchInterval: (q) =>
      q.state.data?.runs[0]?.state === 'Running' ? 3000 : 60000,
  });
  const latest = discovery.data?.runs[0];
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    const finished = latest?.finished;
    if (finished && last.current !== finished) {
      void client.invalidateQueries(applications);
      void client.invalidateQueries({ queryKey: ['application'] });
    }
    last.current = finished;
  }, [latest?.finished, client]);
  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) =>
      api('/discovery/' + path, path === 'settings' ? 'PUT' : 'POST', body),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['discovery'] }),
        client.invalidateQueries(applications),
        client.invalidateQueries({ queryKey: ['application'] }),
      ]);
    },
  });
  return { discovery, action, latest, running: latest?.state === 'Running' };
}
export type Action = ReturnType<typeof useDiscovery>['action'];
export function recommendations(data: Discovery, items: Application[]) {
  const byId = new Map(items.map((a) => [a.id, a]));
  return data.matches
    .flatMap((m) => {
      const a = byId.get(m.id);
      return a &&
        !m.closed &&
        ['Discovered', 'Shortlisted', 'Preparing'].includes(a.status)
        ? [{ a, m }]
        : [];
    })
    .sort(
      (x, y) =>
        y.m.assessment.priority - x.m.assessment.priority ||
        y.m.checked.localeCompare(x.m.checked),
    );
}
export function isNew({ a, m }: { a: Application; m: Match }) {
  return a.status === 'Discovered' && m.unread;
}
export const when = (date: string) =>
  new Date(date).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
