import { WifiOff } from 'lucide-react';
import { useOnline } from './useOnline.ts';

/** A slim notice while the device is offline. Pages keep showing what was already loaded. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-inverse px-4 py-2 text-center text-caption font-medium text-on-inverse">
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      You are offline. You can keep reading what is already loaded; changes will need a connection.
    </div>
  );
}
