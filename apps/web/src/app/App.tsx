import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from '@/lib/auth.tsx';
import { queryClient } from '@/lib/query.ts';
import { ThemeProvider } from '@/lib/theme.tsx';
import { ToastProvider } from '@/ui';
import { createAppRouter } from './router.tsx';

/** Providers, outermost first: data cache, theme, toasts, session, then the router. */
export function App() {
  const [router] = useState(createAppRouter);
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
