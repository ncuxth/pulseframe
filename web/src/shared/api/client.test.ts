import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, getSystemStatus } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('system status API client', () => {
  it('returns the system status from a successful response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ status: 'UP', application: 'UP', database: 'UP' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));

    await expect(getSystemStatus()).resolves.toEqual({
      status: 'UP',
      application: 'UP',
      database: 'UP',
    });
  });

  it('reports an invalid success body through the unified client error contract', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ status: 'UP', application: 'UP', database: 'DOWN' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));

    await expect(getSystemStatus()).rejects.toMatchObject({
      kind: 'http',
      status: 200,
      message: 'The API returned an unexpected response.',
    } satisfies Partial<ApiClientError>);
  });

  it('reports an empty success response through the unified client error contract', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(getSystemStatus()).rejects.toMatchObject({
      kind: 'http',
      status: 204,
      message: 'The API returned an unexpected response.',
    } satisfies Partial<ApiClientError>);
  });

  it('reports a network failure when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(getSystemStatus()).rejects.toMatchObject({
      kind: 'network',
      message: 'The API could not be reached.',
    } satisfies Partial<ApiClientError>);
  });

  it('preserves RFC 9457 problem details for a request error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        type: 'about:blank',
        title: 'Service unavailable',
        status: 503,
        detail: 'The status check is temporarily unavailable.',
        instance: '/api/system/status',
        code: 'SYSTEM_UNAVAILABLE',
        traceId: 'trace-api-503',
      }),
      { status: 503, headers: { 'Content-Type': 'application/problem+json' } },
    )));

    await expect(getSystemStatus()).rejects.toMatchObject({
      kind: 'problem',
      status: 503,
      code: 'SYSTEM_UNAVAILABLE',
      traceId: 'trace-api-503',
      message: 'The status check is temporarily unavailable.',
    } satisfies Partial<ApiClientError>);
  });

  it('reports a plain HTTP error without pretending it is problem details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      'Bad gateway',
      {
        status: 502,
        headers: { 'Content-Type': 'text/plain', 'X-Trace-Id': 'trace-http-502' },
      },
    )));

    await expect(getSystemStatus()).rejects.toMatchObject({
      kind: 'http',
      status: 502,
      message: 'The API returned an unexpected response.',
    } satisfies Partial<ApiClientError>);
  });

  it('reports an upstream failure without an API trace header as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      null,
      { status: 500, headers: { 'Content-Type': 'text/plain' } },
    )));

    await expect(getSystemStatus()).rejects.toMatchObject({
      kind: 'network',
      message: 'The API could not be reached.',
    } satisfies Partial<ApiClientError>);
  });
});
