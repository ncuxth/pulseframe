import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderApp(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('App', () => {
  it('shows stable component states while the status check is loading', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise<Response>(() => {})));

    renderApp('/');

    expect(screen.getByRole('heading', { name: 'Checking system status' })).toBeInTheDocument();
    expect(screen.getByText('Application: checking')).toBeInTheDocument();
    expect(screen.getByText('Database: waiting')).toBeInTheDocument();
  });

  it('shows the available application and database status on the home page', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ status: 'UP', application: 'UP', database: 'UP' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));

    renderApp('/');

    expect(await screen.findByText('Application: available')).toBeInTheDocument();
    expect(screen.getByText('Database: available')).toBeInTheDocument();
  });

  it('shows a reachable application and unavailable database when the system is degraded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ status: 'DEGRADED', application: 'UP', database: 'DOWN' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));

    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'System degraded' })).toBeInTheDocument();
    expect(screen.getByText('Application: available')).toBeInTheDocument();
    expect(screen.getByText('Database: unavailable')).toBeInTheDocument();
    expect(screen.getByText('The API is responding, but it cannot reach MySQL.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry check' })).toBeInTheDocument();
  });

  it('recovers from a degraded database state when the user retries', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ status: 'DEGRADED', application: 'UP', database: 'DOWN' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ))
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ status: 'UP', application: 'UP', database: 'UP' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ));
    vi.stubGlobal('fetch', fetchMock);

    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'System degraded' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry check' }));

    expect(await screen.findByRole('heading', { name: 'System available' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shows an unreachable backend and recovers when the user retries', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ status: 'UP', application: 'UP', database: 'UP' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ));
    vi.stubGlobal('fetch', fetchMock);

    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Backend unavailable' })).toBeInTheDocument();
    expect(screen.getByText('Application: unavailable')).toBeInTheDocument();
    expect(screen.getByText('Database: unknown')).toBeInTheDocument();
    expect(screen.getByText('The browser could not reach the API.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry check' }));

    expect(await screen.findByText('Database: available')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not treat a development proxy failure as a reachable backend', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      null,
      { status: 500, headers: { 'Content-Type': 'text/plain' } },
    )));

    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Backend unavailable' })).toBeInTheDocument();
    expect(screen.getByText('Application: unavailable')).toBeInTheDocument();
    expect(screen.getByText('Database: unknown')).toBeInTheDocument();
  });

  it('shows problem details and a trace reference when the API rejects the request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        type: 'about:blank',
        title: 'Service unavailable',
        status: 503,
        detail: 'The status check is temporarily unavailable.',
        instance: '/api/system/status',
        code: 'SYSTEM_UNAVAILABLE',
        traceId: 'trace-ui-503',
      }),
      { status: 503, headers: { 'Content-Type': 'application/problem+json' } },
    )));

    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Status check failed' })).toBeInTheDocument();
    expect(screen.getByText('Application: available')).toBeInTheDocument();
    expect(screen.getByText('Database: unknown')).toBeInTheDocument();
    expect(screen.getByText('The status check is temporarily unavailable.')).toBeInTheDocument();
    expect(screen.getByText('Reference: trace-ui-503')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry check' })).toBeInTheDocument();
  });

  it('shows a clear not found page for unknown routes', () => {
    renderApp('/missing');

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
