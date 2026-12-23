import { Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { Flag, LayoutDashboard, LibraryBig, ScrollText, ShieldAlert, SlidersHorizontal, Ticket, Users, type LucideIcon } from 'lucide-react';
import { Navigate, useParams } from 'react-router-dom';
import type { Role } from '@guild/shared';
import { useAccess } from '@/lib/auth.tsx';
import { useDocumentTitle } from '@/lib/title.ts';
import { EmptyState, PageHeader, PageLoader } from '@/ui';
import { useReportCounts, useReportsLive } from '../api.ts';
import { AdminNav, type AdminNavItem } from '../components/AdminNav.tsx';

interface SectionProps {
  /** The path below the section, e.g. a member id in /admin/members/<id>. */
  rest: string[];
}

interface AdminSection {
  /** First path segment under /admin; '' is the overview. */
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Moderators only reach the sections marked for them; everything else is for admins. */
  minRole: Extract<Role, 'moderator' | 'admin'>;
  component: LazyExoticComponent<ComponentType<SectionProps>>;
}

const SECTIONS: ReadonlyArray<AdminSection> = [
  {
    id: '',
    label: 'Overview',
    description: 'How the community is doing right now.',
    icon: LayoutDashboard,
    minRole: 'admin',
    component: lazy(() => import('./sections/OverviewSection.tsx')),
  },
  {
    id: 'members',
    label: 'Members',
    description: 'Find a member, change their plan or role, or suspend an account.',
    icon: Users,
    minRole: 'admin',
    component: lazy(() => import('./sections/MembersSection.tsx')),
  },
  {
    id: 'moderation',
    label: 'Moderation',
    description: 'Reports from members, waiting for a decision.',
    icon: Flag,
    minRole: 'moderator',
    component: lazy(() => import('./sections/ModerationSection.tsx')),
  },
  {
    id: 'invites',
    label: 'Invites',
    description: 'Codes that let people join or unlock a plan.',
    icon: Ticket,
    minRole: 'admin',
    component: lazy(() => import('./sections/InvitesSection.tsx')),
  },
  {
    id: 'content',
    label: 'Content',
    description: 'What the lesson library holds and which files need fixing.',
    icon: LibraryBig,
    minRole: 'admin',
    component: lazy(() => import('./sections/ContentSection.tsx')),
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Who can join, announcements, your support address and legal documents, and how the server is set up.',
    icon: SlidersHorizontal,
    minRole: 'admin',
    component: lazy(() => import('./sections/SettingsSection.tsx')),
  },
  {
    id: 'audit',
    label: 'Audit log',
    description: 'Every action the team has taken, newest first.',
    icon: ScrollText,
    minRole: 'admin',
    component: lazy(() => import('./sections/AuditSection.tsx')),
  },
];

const pathOf = (section: AdminSection): string => (section.id === '' ? '/admin' : `/admin/${section.id}`);

/**
 * /admin and everything below it. The router only lets moderators and admins in; this page adds the admin
 * console's own navigation and decides which section a moderator may open.
 */
export default function AdminPage() {
  const { hasRole } = useAccess();
  const [sectionId = '', ...rest] = (useParams()['*'] ?? '').split('/').filter(Boolean);
  const section = SECTIONS.find((candidate) => candidate.id === sectionId);
  const allowed = SECTIONS.filter((candidate) => hasRole(candidate.minRole));
  const mayOpen = section !== undefined && hasRole(section.minRole);

  const counts = useReportCounts();
  useReportsLive();
  useDocumentTitle(section ? `${section.label} · Admin` : 'Admin');

  // A moderator's home in the console is the moderation queue.
  if (section?.id === '' && !mayOpen) return <Navigate to="/admin/moderation" replace />;

  const nav: AdminNavItem[] = allowed.map((item) => ({
    to: pathOf(item),
    label: item.label,
    icon: item.icon,
    end: item.id === '',
    count: item.id === 'moderation' ? counts.data?.open : undefined,
    countLabel: 'open reports',
  }));
  const Section = section?.component;
  const detail = rest.length > 0;

  return (
    <div className="mx-auto max-w-[96rem]">
      <PageHeader eyebrow="Admin" title={section?.label ?? 'Admin'} description={detail ? undefined : section?.description} className="mb-5 sm:mb-6" />
      <div className="2xl:grid 2xl:grid-cols-[12.5rem_minmax(0,1fr)] 2xl:gap-8">
        <AdminNav items={nav} />
        <div className="min-w-0">
          {section === undefined ? (
            <EmptyState title="There is no such admin page" description="Pick a section to continue." action={{ label: 'Back to admin', to: allowed[0] ? pathOf(allowed[0]) : '/home' }} />
          ) : !mayOpen || Section === undefined ? (
            <EmptyState
              icon={ShieldAlert}
              title="This section is for admins"
              description="Moderators handle the moderation queue. Ask an admin if you need something changed here."
              action={{ label: 'Open the moderation queue', to: '/admin/moderation' }}
            />
          ) : (
            <Suspense fallback={<PageLoader />}>
              <Section rest={rest} />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}
