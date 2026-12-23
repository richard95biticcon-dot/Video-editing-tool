import { createContext, use, type HTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn.ts';

type ScopedTheme = 'light' | 'dark';
const ThemeScopeContext = createContext<ScopedTheme | null>(null);

export interface ThemeScopeProps extends HTMLAttributes<HTMLDivElement> {
  theme: ScopedTheme;
}

/**
 * Forces a theme on a subtree, whatever the app theme is. Overlays opened from inside
 * (dialogs, menus, tooltips, toasts) follow it too. Used by the UI gallery and by
 * surfaces that are always dark, such as an immersive media view.
 */
export function ThemeScope({ theme, className, children, ...rest }: ThemeScopeProps) {
  return (
    <ThemeScopeContext value={theme}>
      <div data-theme={theme} className={cn('bg-canvas text-fg', className)} {...rest}>
        {children}
      </div>
    </ThemeScopeContext>
  );
}

/** Renders children at the end of <body>, carrying the surrounding ThemeScope with them. */
export function Portal({ children }: { children: ReactNode }) {
  const scope = use(ThemeScopeContext);
  if (typeof document === 'undefined') return null;
  return createPortal(scope ? <div data-theme={scope}>{children}</div> : children, document.body);
}
