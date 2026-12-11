import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const bcrypt = {
  hashSync: jest.fn(() => 'dummy-hash'),
  genSalt: jest.fn(async () => 'test-salt'),
  hash: jest.fn(async (password) => `hash:${password}`),
  compare: jest.fn(
    async (password, passwordHash) => passwordHash === `hash:${password}`,
  ),
};
const tokens = new Map();
const jwt = {
  sign: jest.fn(),
  verify: jest.fn(),
};

await jest.unstable_mockModule('bcrypt', () => ({ default: bcrypt }), {
  virtual: true,
});
await jest.unstable_mockModule('jsonwebtoken', () => ({ default: jwt }), {
  virtual: true,
});

const { createAuthHandlers } = await import('../../../server/auth.js');

function makeResponse() {
  const response = {
    status: jest.fn(),
    json: jest.fn(),
  };
  response.status.mockReturnValue(response);
  response.json.mockReturnValue(response);
  return response;
}

function makeUsers() {
  return {
    createUser: jest.fn(() => ({ id: 7, username: 'BaseballFan' })),
    findCredentials: jest.fn(() => ({
      id: 7,
      passwordHash: 'hash:correct-horse-battery',
    })),
    findUserById: jest.fn(() => ({ id: 7, username: 'BaseballFan' })),
  };
}

function makeRequest(body, authorization = undefined) {
  return {
    body,
    get: jest.fn(() => authorization),
  };
}

describe('server authentication handlers', () => {
  let users;
  let handlers;

  beforeEach(() => {
    users = makeUsers();
    handlers = createAuthHandlers(users, 's'.repeat(32));
    tokens.clear();

    bcrypt.hashSync.mockReset().mockReturnValue('dummy-hash');
    bcrypt.genSalt.mockReset().mockResolvedValue('test-salt');
    bcrypt.hash
      .mockReset()
      .mockImplementation(async (password) => `hash:${password}`);
    bcrypt.compare
      .mockReset()
      .mockImplementation(
        async (password, hash) => hash === `hash:${password}`,
      );
    jwt.sign.mockReset().mockImplementation((_payload, _secret, options) => {
      const token = `token-${options.subject}`;
      tokens.set(token, {
        sub: options.subject,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      return token;
    });
    jwt.verify.mockReset().mockImplementation((token) => {
      const claims = tokens.get(token);
      if (!claims) throw new Error('Invalid token');
      return claims;
    });
  });

  it('rejects invalid usernames and passwords before hashing', async () => {
    for (const body of [
      { username: 'ab', pwd: 'correct-horse-battery' },
      { username: 'invalid name', pwd: 'correct-horse-battery' },
      { username: null, pwd: 'correct-horse-battery' },
    ]) {
      const response = makeResponse();
      await handlers.registerUser(makeRequest(body), response);
      expect(response.status).toHaveBeenCalledWith(400);
    }

    for (const pwd of ['short', '⚾'.repeat(25), '1234567\0']) {
      const response = makeResponse();
      await handlers.registerUser(
        makeRequest({ username: 'BaseballFan', pwd }),
        response,
      );
      expect(response.status).toHaveBeenCalledWith(400);
    }

    expect(bcrypt.genSalt).not.toHaveBeenCalled();
    expect(users.createUser).not.toHaveBeenCalled();
  });

  it('registers a user and reports a duplicate username', async () => {
    users.createUser
      .mockReturnValueOnce({ id: 7, username: 'BaseballFan' })
      .mockReturnValueOnce(null);

    const created = makeResponse();
    await handlers.registerUser(
      makeRequest({ username: ' BaseballFan ', pwd: 'correct-horse-battery' }),
      created,
    );
    expect(created.status).toHaveBeenCalledWith(201);
    expect(created.json).toHaveBeenCalledWith({ token: 'token-7' });
    expect(users.createUser).toHaveBeenCalledWith(
      'BaseballFan',
      'hash:correct-horse-battery',
    );

    const duplicate = makeResponse();
    await handlers.registerUser(
      makeRequest({ username: 'BaseballFan', pwd: 'correct-horse-battery' }),
      duplicate,
    );
    expect(duplicate.status).toHaveBeenCalledWith(409);
    expect(duplicate.json).toHaveBeenCalledWith({
      message: 'Username already taken.',
    });
  });

  it('validates login input, uses a dummy hash, and accepts matching credentials', async () => {
    const missing = makeResponse();
    await handlers.loginUser(makeRequest(undefined), missing);
    expect(missing.status).toHaveBeenCalledWith(400);

    const tooLong = makeResponse();
    await handlers.loginUser(
      makeRequest({ username: 'BaseballFan', pwd: '⚾'.repeat(25) }),
      tooLong,
    );
    expect(tooLong.status).toHaveBeenCalledWith(401);
    expect(users.findCredentials).not.toHaveBeenCalled();

    users.findCredentials.mockReturnValueOnce(null);
    const unknown = makeResponse();
    await handlers.loginUser(
      makeRequest({ username: 'UnknownFan', pwd: 'correct-horse-battery' }),
      unknown,
    );
    expect(unknown.status).toHaveBeenCalledWith(401);
    expect(bcrypt.compare).toHaveBeenLastCalledWith(
      'correct-horse-battery',
      'dummy-hash',
    );

    bcrypt.compare.mockResolvedValueOnce(false);
    const wrongPassword = makeResponse();
    await handlers.loginUser(
      makeRequest({ username: 'BaseballFan', pwd: 'wrong-password' }),
      wrongPassword,
    );
    expect(wrongPassword.status).toHaveBeenCalledWith(401);

    const accepted = makeResponse();
    await handlers.loginUser(
      makeRequest({
        username: 'BaseballFan',
        pwd: 'correct-horse-battery',
      }),
      accepted,
    );
    expect(accepted.status).toHaveBeenCalledWith(200);
    expect(accepted.json).toHaveBeenCalledWith({ token: 'token-7' });
  });

  it('rejects missing, invalid, malformed, and unavailable bearer sessions', () => {
    const missing = makeResponse();
    handlers.authenticateUser(makeRequest(undefined), missing, jest.fn());
    expect(missing.status).toHaveBeenCalledWith(401);

    const malformed = makeResponse();
    handlers.authenticateUser(
      makeRequest(undefined, 'Basic token-7'),
      malformed,
      jest.fn(),
    );
    expect(malformed.status).toHaveBeenCalledWith(401);

    const invalidToken = makeResponse();
    handlers.authenticateUser(
      makeRequest(undefined, 'Bearer expired-token'),
      invalidToken,
      jest.fn(),
    );
    expect(invalidToken.status).toHaveBeenCalledWith(401);
    expect(invalidToken.json).toHaveBeenCalledWith({
      message: 'Your session is invalid or expired. Sign in again.',
    });

    for (const claims of [
      { sub: 7, exp: 100 },
      { sub: '0', exp: 100 },
      { sub: '9007199254740992', exp: 100 },
      { sub: '7', exp: '100' },
    ]) {
      const token = `bad-claims-${tokens.size}`;
      tokens.set(token, claims);
      const response = makeResponse();
      handlers.authenticateUser(
        makeRequest(undefined, `Bearer ${token}`),
        response,
        jest.fn(),
      );
      expect(response.status).toHaveBeenCalledWith(401);
      expect(response.json).toHaveBeenCalledWith({
        message: 'Invalid session.',
      });
    }

    tokens.set('missing-account', {
      sub: '7',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    users.findUserById.mockReturnValueOnce(null);
    const unavailable = makeResponse();
    handlers.authenticateUser(
      makeRequest(undefined, 'Bearer missing-account'),
      unavailable,
      jest.fn(),
    );
    expect(unavailable.status).toHaveBeenCalledWith(401);
  });

  it('attaches a valid user to the request and continues', () => {
    tokens.set('valid-session', {
      sub: '7',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const request = makeRequest(undefined, 'Bearer valid-session');
    const next = jest.fn();
    handlers.authenticateUser(request, makeResponse(), next);

    expect(request.user).toEqual({ id: 7, username: 'BaseballFan' });
    expect(next).toHaveBeenCalledTimes(1);
  });
});
