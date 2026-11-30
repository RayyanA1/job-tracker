import { useSearch, useNavigate } from '@tanstack/react-router';
import { statuses } from '@tracker/shared';
export function useApplicationFilters() {
  const { q, status, sort } = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  return {
    query: q ?? '',
    filter: status ?? 'All statuses',
    sort: sort ?? 'recent',
    setQuery: (q: string) =>
      void navigate({
        to: '.',
        replace: true,
        search: (prev) => ({ ...prev, q: q || undefined }),
      }),
    setFilter: (status: string) =>
      void navigate({
        to: '.',
        search: (prev) => ({
          ...prev,
          status: statuses.find((s) => s === status),
        }),
      }),
    setSort: (sort: string) =>
      void navigate({
        to: '.',
        search: (prev) => ({
          ...prev,
          sort: sort === 'date' || sort === 'rating' ? sort : undefined,
        }),
      }),
  };
}
export type ApplicationFilters = ReturnType<typeof useApplicationFilters>;
