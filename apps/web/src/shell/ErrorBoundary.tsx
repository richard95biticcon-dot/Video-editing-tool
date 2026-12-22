import { Component, type ReactNode } from 'react';
import { saveNow } from '../state/project';
import { Button, Empty } from '../ui';
import css from './shell.module.css';

/** A fault in one panel must not take the project with it: save first, then offer a way back. */
export class ErrorBoundary extends Component<{ children: ReactNode; small?: boolean }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error) {
    console.error(error);
    void saveNow();
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className={css.center}>
        <Empty title={this.props.small ? 'This panel stopped working.' : 'This screen stopped working.'} actions={<><Button variant="primary" onClick={() => this.setState({ error: null })}>Try again</Button><Button onClick={() => location.reload()}>Reload the app</Button></>}>
          Your project is saved. <span className={css.fault}>{error.message}</span>
        </Empty>
      </div>
    );
  }
}
