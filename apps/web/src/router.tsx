import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  redirect,
} from '@tanstack/react-router';
import { statuses } from '@tracker/shared';
import { App, ApplicationList, ApplicationRecord, CvScreen } from './App';

interface ViewSearch {
  q?: string | undefined;
  status?: (typeof statuses)[number] | undefined;
  sort?: 'date' | 'rating' | undefined;
  application?: string | undefined;
  revision?: string | undefined;
  tab?: 'preview' | undefined;
}
function validateSearch(raw: Record<string, unknown>): ViewSearch {
  const value = (key: string) =>
    typeof raw[key] === 'string' && raw[key] ? raw[key] : undefined;
  return {
    q: value('q'),
    status: statuses.find((s) => s === raw.status),
    sort: raw.sort === 'date' || raw.sort === 'rating' ? raw.sort : undefined,
    application: value('application'),
    revision: value('revision'),
    tab: raw.tab === 'preview' ? ('preview' as const) : undefined,
  };
}

const root = createRootRoute({
  component: App,
  validateSearch,
  notFoundComponent: () => (
    <p>
      Page not found. <Link to="/applications">All applications</Link>
    </p>
  ),
});
const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/applications', replace: true, search: true });
  },
});
const list = createRoute({
  getParentRoute: () => root,
  path: '/applications',
  component: ApplicationList,
});
const add = createRoute({
  getParentRoute: () => root,
  path: '/applications/new',
  component: () => <ApplicationList adding />,
});
const record = createRoute({
  getParentRoute: () => root,
  path: '/applications/$applicationId',
  component: ApplicationRecord,
});
const library = createRoute({
  getParentRoute: () => root,
  path: '/cvs',
  component: () => <CvScreen view="library" />,
});
const profile = createRoute({
  getParentRoute: () => root,
  path: '/cvs/profile',
  component: () => <CvScreen view="profile" />,
});
const create = createRoute({
  getParentRoute: () => root,
  path: '/cvs/new',
  component: () => <CvScreen view="new" />,
});
const session = createRoute({
  getParentRoute: () => root,
  path: '/cvs/sessions/$sessionId',
  component: () => <CvScreen view="session" />,
});
export const router = createRouter({
  routeTree: root.addChildren([
    home,
    list,
    add,
    record,
    library,
    profile,
    create,
    session,
  ]),
  stringifySearch: (search) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(search)) {
      if (typeof value === 'string' && value) params.set(key, value);
    }
    return params.size ? '?' + params.toString() : '';
  },
  parseSearch: (search) => Object.fromEntries(new URLSearchParams(search)),
});
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
