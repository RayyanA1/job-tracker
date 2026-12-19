import type { ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  BriefcaseBusiness,
  FileText,
  ListChecks,
  LayoutDashboard,
  Compass,
  Target,
  Radio,
  UserRound,
} from 'lucide-react';
import './AppShell.css';

const pages = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/discover', 'Discover', Radio],
  ['/opportunities', 'Opportunities', Compass],
  ['/applications', 'Applications', ListChecks],
  ['/cvs', 'CV Library', FileText],
  ['/cvs/profile', 'My profile', UserRound],
  ['/career', 'Career goals', Target],
] as const;

export function AppShell({
  applicationCount,
  company,
  opportunity,
  children,
}: {
  applicationCount: number;
  company: string | undefined;
  opportunity: boolean;
  children: ReactNode;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const active = opportunity
    ? pages[2]
    : (pages.find(([to]) => path === to) ??
      pages.find(([to]) => path.startsWith(to + '/')));
  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="brand" to="/">
          <span className="logo">
            <BriefcaseBusiness size={23} />
          </span>
          waymark<span className="brand-dot">.</span>
        </Link>
        <div className="workspace-label">PERSONAL WORKSPACE</div>
        <nav aria-label="Workspace">
          {pages.map(([to, title, Icon]) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: true }}
              className={active?.[0] === to ? 'nav active' : 'nav'}
              activeProps={{ className: '' }}
            >
              <Icon size={18} />
              {title}
              {to === '/applications' && <span>{applicationCount}</span>}
            </Link>
          ))}
        </nav>
      </aside>
      <main>
        <header className="topbar">
          <span>
            Workspace <span className="slash">/</span>
            {active?.[1]}
            {company && (
              <>
                <span className="slash">/</span>
                <strong>{company}</strong>
              </>
            )}
          </span>
          <span className="private-label">Personal job tracker</span>
        </header>
        <div className="content">{children}</div>
      </main>
    </div>
  );
}
