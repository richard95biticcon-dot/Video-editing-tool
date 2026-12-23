import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Slot: app shell top bar. Opens the notifications page. */
export default function NotificationBell() {
  return (
    <Link
      to="/notifications"
      aria-label="Notifications"
      className="touch-target grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors duration-(--duration-fast) hover:bg-fg/7 hover:text-fg"
    >
      <Bell className="size-[1.125rem]" aria-hidden="true" />
    </Link>
  );
}
