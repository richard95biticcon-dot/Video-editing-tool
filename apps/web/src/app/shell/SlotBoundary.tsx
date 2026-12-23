import { Suspense, type ReactNode } from 'react';
import { ErrorBoundary } from '../ErrorBoundary.tsx';

/** Isolates a slot component owned by another feature: if it throws, only the slot disappears. */
export function SlotBoundary({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </ErrorBoundary>
  );
}
