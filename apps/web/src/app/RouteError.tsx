import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { ErrorState, Button } from '@/ui';
import { isChunkLoadError } from './ErrorBoundary.tsx';
import NotFoundPage from './NotFoundPage.tsx';

/** Last line of defence: an error thrown outside every page-level boundary (router or shell). */
export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  console.error('Unhandled application error', error);
  const chunk = isChunkLoadError(error);
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="flex flex-col items-center">
        <ErrorState
          title={chunk ? 'A new version is available' : 'The app hit a problem'}
          description={chunk ? 'Reload to get the latest version.' : 'Something unexpected happened. Reloading usually fixes it.'}
          onRetry={() => window.location.reload()}
        />
        <Button href="/" variant="ghost" size="sm">
          Back to the start page
        </Button>
      </div>
    </div>
  );
}
