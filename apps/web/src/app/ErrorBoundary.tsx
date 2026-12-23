import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from '@/ui/ErrorState.tsx';
import { Button } from '@/ui/Button.tsx';

const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically/i;

/** True when a lazy route failed to download, typically because a new version was deployed. */
export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message);
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Rendered instead of the default error state. `null` hides the failed subtree silently. */
  fallback?: ReactNode | ((error: unknown, reset: () => void) => ReactNode);
  /** Changing this value clears the error (the shell passes the current path). */
  resetKey?: string;
  size?: 'sm' | 'md';
}

interface State {
  error: unknown;
  resetKey: string | undefined;
}

/** Contains a render failure to one region so the rest of the app keeps working. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  override state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('Unhandled render error', error, info.componentStack);
  }

  private readonly reset = (): void => this.setState({ error: null });

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;

    const { fallback, size = 'md' } = this.props;
    if (typeof fallback === 'function') return fallback(error, this.reset);
    if (fallback !== undefined) return fallback;

    if (isChunkLoadError(error)) {
      return (
        <ErrorState
          size={size}
          title="A new version is available"
          description="This page could not be loaded because the app was updated. Reload to get the latest version."
          onRetry={() => window.location.reload()}
        />
      );
    }
    return (
      <div className="flex flex-col items-center">
        <ErrorState size={size} title="This page hit a problem" description="Something unexpected happened while showing this page." onRetry={this.reset} />
        {size === 'md' ? (
          <Button variant="ghost" size="sm" onClick={() => window.location.reload()}>
            Reload the app
          </Button>
        ) : null}
      </div>
    );
  }
}
