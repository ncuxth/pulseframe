export interface SystemStatus {
  application: 'UP';
  database: 'UP';
}

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '';

export async function getSystemStatus(): Promise<SystemStatus> {
  const response = await fetch(`${apiBaseUrl}/api/system/status`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error('System status is unavailable');
  }

  return response.json() as Promise<SystemStatus>;
}
