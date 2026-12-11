import { afterAll, beforeEach, expect, jest, test } from '@jest/globals';

const auth = await import('../../../.test-build/src/lib/auth.js');
const originalFetch = globalThis.fetch;
const originalSessionStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  'sessionStorage',
);
const fetchMock = jest.fn();
const sessionStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
};

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  sessionStorageMock.getItem.mockReset();
  sessionStorageMock.setItem.mockReset();
  sessionStorageMock.removeItem.mockReset();
  globalThis.fetch = fetchMock;
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: sessionStorageMock,
  });
});

afterAll(() => {
  globalThis.fetch = originalFetch;
  if (originalSessionStorage) {
    Object.defineProperty(globalThis, 'sessionStorage', originalSessionStorage);
  } else {
    delete globalThis.sessionStorage;
  }
});

test('submitting credentials posts to the selected endpoint and stores its token', async () => {
  fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'session-token' }));

  await auth.submitCredentials('signup', 'BaseballFan', 'secure-password');

  expect(fetchMock).toHaveBeenCalledWith('/api/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'BaseballFan',
      pwd: 'secure-password',
    }),
  });
  expect(sessionStorageMock.setItem).toHaveBeenCalledWith(
    'cspnAuthToken',
    'session-token',
  );
});

test('credential submission rejects a missing or empty token', async () => {
  for (const token of [42, '']) {
    fetchMock.mockResolvedValueOnce(jsonResponse({ token }));

    await expect(
      auth.submitCredentials('login', 'BaseballFan', 'secure-password'),
    ).rejects.toThrow('The auth server did not return a session.');
  }

  expect(sessionStorageMock.setItem).not.toHaveBeenCalled();
});

test('auth API errors preserve the server message and use a fallback when absent', async () => {
  fetchMock
    .mockResolvedValueOnce(
      jsonResponse({ message: 'Invalid credentials.' }, 401),
    )
    .mockResolvedValueOnce(jsonResponse({}, 503));

  await expect(
    auth.submitCredentials('login', 'BaseballFan', 'wrong-password'),
  ).rejects.toMatchObject({
    status: 401,
    message: 'Invalid credentials.',
  });
  await expect(
    auth.submitCredentials('login', 'BaseballFan', 'wrong-password'),
  ).rejects.toMatchObject({
    status: 503,
    message: 'Authentication request failed.',
  });
});

test('a response with invalid JSON reports the auth server as unavailable', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 503,
    json: jest.fn().mockRejectedValue(new SyntaxError('Invalid JSON')),
  });

  await expect(
    auth.submitCredentials('login', 'BaseballFan', 'secure-password'),
  ).rejects.toMatchObject({
    status: 503,
    message: 'The CSPN auth server is unavailable.',
  });
});

test('the token helpers read and clear the stored session', () => {
  sessionStorageMock.getItem.mockReturnValue('session-token');

  expect(auth.getAuthToken()).toBe('session-token');
  auth.clearAuthToken();

  expect(sessionStorageMock.getItem).toHaveBeenCalledWith('cspnAuthToken');
  expect(sessionStorageMock.removeItem).toHaveBeenCalledWith('cspnAuthToken');
});

test('getCurrentUser sends the bearer token and abort signal', async () => {
  const controller = new AbortController();
  const user = { id: 42, username: 'BaseballFan' };
  fetchMock.mockResolvedValueOnce(jsonResponse({ user }));

  await expect(
    auth.getCurrentUser('session-token', controller.signal),
  ).resolves.toEqual(user);

  expect(fetchMock).toHaveBeenCalledWith('/api/me', {
    headers: { Authorization: 'Bearer session-token' },
    signal: controller.signal,
  });
});
