export interface SystemStatus {
  status: 'UP' | 'DEGRADED';
  application: 'UP';
  database: 'UP' | 'DOWN';
}

export type ApiErrorKind = 'network' | 'problem' | 'http';

interface ProblemDetails {
  type?: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  traceId: string;
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly kind: ApiErrorKind,
    readonly status?: number,
    readonly code?: string,
    readonly traceId?: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '';

export async function getSystemStatus(): Promise<SystemStatus> {
  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}/api/system/status`, {
      credentials: 'include',
      headers: { Accept: 'application/json, application/problem+json' },
    });
  } catch {
    throw unreachableError();
  }

  if (!response.ok) {
    const error = await toApiError(response);
    if (error.kind === 'http'
      && response.status >= 500
      && !response.headers.has('X-Trace-Id')) {
      throw unreachableError();
    }
    throw error;
  }

  try {
    const status: unknown = await response.json();
    if (isSystemStatus(status)) {
      return status;
    }
  } catch {
    // Invalid success bodies use the same client error contract as plain HTTP failures.
  }

  throw unexpectedResponse(response.status);
}

async function toApiError(response: Response): Promise<ApiClientError> {
  const contentType = response.headers.get('Content-Type') ?? '';

  if (contentType.includes('application/problem+json')) {
    try {
      const problem: unknown = await response.json();
      if (isProblemDetails(problem)) {
        return new ApiClientError(
          problem.detail,
          'problem',
          problem.status,
          problem.code,
          problem.traceId,
        );
      }
    } catch {
      // Fall through to a plain HTTP error when the problem body is invalid.
    }
  }

  return unexpectedResponse(response.status);
}

function unexpectedResponse(status: number): ApiClientError {
  return new ApiClientError(
    'The API returned an unexpected response.',
    'http',
    status,
  );
}

function unreachableError(): ApiClientError {
  return new ApiClientError('The API could not be reached.', 'network');
}

function isSystemStatus(value: unknown): value is SystemStatus {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const status = value as Record<string, unknown>;
  return status.application === 'UP'
    && (
      (status.status === 'UP' && status.database === 'UP')
      || (status.status === 'DEGRADED' && status.database === 'DOWN')
    );
}

function isProblemDetails(value: unknown): value is ProblemDetails {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const problem = value as Record<string, unknown>;
  return typeof problem.title === 'string'
    && typeof problem.status === 'number'
    && typeof problem.detail === 'string'
    && typeof problem.instance === 'string'
    && typeof problem.code === 'string'
    && typeof problem.traceId === 'string';
}
