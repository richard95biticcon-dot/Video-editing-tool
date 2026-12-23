import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { NavTabs, PageHeader, PageLoader } from '@/ui';
import { useNavItems } from '../registry.ts';

/**
 * Frames every route under /settings, whichever feature owns it: one header and one row of tabs
 * built from the nav items registered with `group: 'settings'`. Pages render only their own section.
 */
export function SettingsLayout() {
  const items = useNavItems('settings');
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" description="Your profile, your account and how the app behaves for you.">
        {items.length > 0 ? (
          <NavTabs label="Settings sections" items={items.map((item) => ({ to: item.to, label: item.label, icon: item.icon, end: item.end }))} />
        ) : null}
      </PageHeader>
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </div>
  );
}
