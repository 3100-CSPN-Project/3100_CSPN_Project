export type AuthMode = 'login' | 'signup';

export const customAuthEnabled = import.meta.env?.VITE_CSPN_AUTH === 'true';

export interface CspnUser {
  id: number;
  username: string;
}

const tokenKey = 'cspnAuthToken';

export class AuthApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function authRequest<T>(
  endpoint: string,
  options: RequestInit,
): Promise<T> {
  const response = await fetch(`/api/${endpoint}`, options);
  const data = await response.json().catch(() => null);

  if (!data) {
    throw new AuthApiError(
      response.status,
      'The CSPN auth server is unavailable.',
    );
  }
  if (!response.ok) {
    throw new AuthApiError(
      response.status,
      data.message || 'Authentication request failed.',
    );
  }

  return data as T;
}

export async function submitCredentials(
  mode: AuthMode,
  username: string,
  pwd: string,
) {
  const { token } = await authRequest<{ token: string }>(mode, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, pwd }),
  });

  if (typeof token !== 'string' || !token) {
    throw new Error('The auth server did not return a session.');
  }
  sessionStorage.setItem(tokenKey, token);
}

export function getAuthToken() {
  return sessionStorage.getItem(tokenKey);
}

export function clearAuthToken() {
  sessionStorage.removeItem(tokenKey);
}

export function authenticatedRequest<T>(
  endpoint: string,
  token: string,
  options: Pick<RequestInit, 'method' | 'signal'> = {},
) {
  return authRequest<T>(endpoint, {
    ...options,
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getCurrentUser(token: string, signal: AbortSignal) {
  const { user } = await authenticatedRequest<{ user: CspnUser }>('me', token, {
    signal,
  });
  return user;
}
