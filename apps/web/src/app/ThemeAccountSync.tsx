import { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth.tsx';
import { useTheme, type ThemePreference } from '@/lib/theme.tsx';

/**
 * Keeps the theme preference in step with the member's account, so it follows them across devices:
 * a change made here is saved to their settings, and a change that arrives from the server is adopted.
 * Calling useTheme().setPreference() is all a settings screen needs to do.
 */
export function ThemeAccountSync(): null {
  const { user, updateMe } = useAuth();
  const { preference, setPreference } = useTheme();
  const userId = user?.id ?? null;
  const serverTheme = user?.settings.theme ?? null;
  const seen = useRef<{ userId: string | null; preference: ThemePreference; serverTheme: ThemePreference | null }>({
    userId: null,
    preference,
    serverTheme: null,
  });

  useEffect(() => {
    const previous = seen.current;
    seen.current = { userId, preference, serverTheme };
    if (!userId || !serverTheme || serverTheme === preference) return;

    const justSignedIn = previous.userId !== userId;
    const serverChanged = previous.serverTheme !== serverTheme;
    if (justSignedIn || serverChanged) {
      setPreference(serverTheme);
      return;
    }
    // The member changed it on this device: remember it on their account. Failure is harmless (it stays local).
    updateMe({ settings: { theme: preference } }).catch(() => undefined);
  }, [userId, serverTheme, preference, setPreference, updateMe]);

  return null;
}
