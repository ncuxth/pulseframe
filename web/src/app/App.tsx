import { useQuery } from '@tanstack/react-query';
import { Link, Route, Routes } from 'react-router-dom';
import { ApiClientError, getSystemStatus, type SystemStatus } from '../shared/api/client';

type SignalTone = 'checking' | 'available' | 'degraded' | 'unavailable' | 'unknown';
type ConsoleTone = 'checking' | 'available' | 'degraded' | 'offline' | 'error';

interface SignalState {
  label: 'Application' | 'Database';
  value: string;
  tone: SignalTone;
}

interface StatusConsoleProps {
  tone: ConsoleTone;
  title: string;
  description: string;
  application: SignalState;
  database: SignalState;
  traceId?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
}

function StatusConsole({
  tone,
  title,
  description,
  application,
  database,
  traceId,
  onRetry,
  isRetrying = false,
}: StatusConsoleProps) {
  return (
    <main className="page-shell">
      <section
        className={`status-console status-console--${tone}`}
        aria-labelledby="status-title"
        aria-live="polite"
        aria-busy={tone === 'checking' || isRetrying}
      >
        <header className="console-header">
          <div className="brand-signal" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div>
            <p className="console-label">Local environment</p>
            <h1>PulseFrame</h1>
          </div>
        </header>

        <div className="console-body">
          <div className="state-heading">
            <p className="state-label">System status</p>
            <h2 id="status-title">{title}</h2>
            <p className="state-description">{description}</p>
          </div>

          <div className="pulse-track" aria-hidden="true"><span /></div>

          <div className="signal-grid" aria-label="Component status">
            <p className="signal-readout" data-tone={application.tone}>
              {application.label}: {application.value}
            </p>
            <p className="signal-readout" data-tone={database.tone}>
              {database.label}: {database.value}
            </p>
          </div>

          <div className="console-footer">
            {traceId && <p className="trace-reference">Reference: {traceId}</p>}
            {onRetry && (
              <button type="button" onClick={onRetry} disabled={isRetrying}>
                {isRetrying ? 'Checking...' : 'Retry check'}
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function HomePage() {
  const status = useQuery<SystemStatus, ApiClientError>({
    queryKey: ['system-status'],
    queryFn: getSystemStatus,
    retry: false,
  });
  const retry = () => {
    void status.refetch();
  };

  if (status.isPending) {
    return (
      <StatusConsole
        tone="checking"
        title="Checking system status"
        description="Waiting for the application to report its database connection."
        application={{ label: 'Application', value: 'checking', tone: 'checking' }}
        database={{ label: 'Database', value: 'waiting', tone: 'unknown' }}
      />
    );
  }

  if (status.isError) {
    if (status.error.kind === 'network') {
      return (
        <StatusConsole
          tone="offline"
          title="Backend unavailable"
          description="The browser could not reach the API."
          application={{ label: 'Application', value: 'unavailable', tone: 'unavailable' }}
          database={{ label: 'Database', value: 'unknown', tone: 'unknown' }}
          onRetry={retry}
          isRetrying={status.isFetching}
        />
      );
    }

    const requestError = status.error;
    return (
      <StatusConsole
        tone="error"
        title="Status check failed"
        description={requestError.message}
        application={{ label: 'Application', value: 'available', tone: 'available' }}
        database={{ label: 'Database', value: 'unknown', tone: 'unknown' }}
        traceId={requestError.traceId}
        onRetry={retry}
        isRetrying={status.isFetching}
      />
    );
  }

  if (status.data.status === 'DEGRADED') {
    return (
      <StatusConsole
        tone="degraded"
        title="System degraded"
        description="The API is responding, but it cannot reach MySQL."
        application={{ label: 'Application', value: 'available', tone: 'available' }}
        database={{ label: 'Database', value: 'unavailable', tone: 'degraded' }}
        onRetry={retry}
        isRetrying={status.isFetching}
      />
    );
  }

  return (
    <StatusConsole
      tone="available"
      title="System available"
      description="The application is responding and its database connection is healthy."
      application={{ label: 'Application', value: 'available', tone: 'available' }}
      database={{ label: 'Database', value: 'available', tone: 'available' }}
    />
  );
}

function NotFoundPage() {
  return (
    <main className="page-shell not-found">
      <p className="console-label">404</p>
      <h1>Page not found</h1>
      <Link to="/">Return to system status</Link>
    </main>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
