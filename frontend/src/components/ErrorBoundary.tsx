import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: (err: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ui] uncaught error', error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback(this.state.error, this.reset);
      return <DefaultFallback error={this.state.error} reset={this.reset} />;
    }
    return this.props.children;
  }
}

const DefaultFallback = ({ error, reset }: { error: Error; reset: () => void }) => (
  <div className="flex min-h-screen items-center justify-center bg-background p-6">
    <div className="card w-full max-w-md space-y-3 text-center">
      <h1 className="text-lg font-semibold text-foreground">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">
        The page hit an unexpected error. You can try again, or reload.
      </p>
      <pre className="overflow-auto rounded-md bg-muted p-3 text-left text-xs text-muted-foreground">
        {error.message}
      </pre>
      <div className="flex justify-center gap-2">
        <button className="btn" onClick={reset}>
          Try again
        </button>
        <button className="btn-secondary" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    </div>
  </div>
);
