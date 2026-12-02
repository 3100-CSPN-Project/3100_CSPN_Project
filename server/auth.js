import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const saltRounds = 10;
const tokenClaims = { issuer: 'cspn-auth', audience: 'cspn' };
// Run a comparable password check for unknown usernames too.
const dummyHash = bcrypt.hashSync('unused password', saltRounds);

function getCredentials(body) {
  return {
    username: typeof body?.username === 'string' ? body.username.trim() : '',
    pwd: typeof body?.pwd === 'string' ? body.pwd : '',
  };
}

function passwordFitsBcrypt(pwd) {
  // bcrypt only uses the first 72 UTF-8 bytes of a password.
  return Buffer.byteLength(pwd, 'utf8') <= 72 && !pwd.includes('\0');
}

export function createAuthHandlers(users, tokenSecret) {
  function generateAccessToken(userId) {
    return jwt.sign({}, tokenSecret, {
      ...tokenClaims,
      algorithm: 'HS256',
      subject: String(userId),
      expiresIn: '1h',
    });
  }

  async function registerUser(req, res) {
    const { username, pwd } = getCredentials(req.body);
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      return res.status(400).json({
        message:
          'Use 3–32 letters, numbers, dots, underscores, or hyphens for your username.',
      });
    }
    if ([...pwd].length < 8 || !passwordFitsBcrypt(pwd)) {
      return res.status(400).json({
        message:
          'Use a password with at least 8 characters and at most 72 UTF-8 bytes.',
      });
    }

    const salt = await bcrypt.genSalt(saltRounds);
    const passwordHash = await bcrypt.hash(pwd, salt);
    const user = users.createUser(username, passwordHash);
    if (!user)
      return res.status(409).json({ message: 'Username already taken.' });

    return res.status(201).json({ token: generateAccessToken(user.id) });
  }

  async function loginUser(req, res) {
    const { username, pwd } = getCredentials(req.body);
    if (!username || !pwd) {
      return res
        .status(400)
        .json({ message: 'Enter your username and password.' });
    }
    const invalid = { message: 'Invalid username or password.' };
    if (!passwordFitsBcrypt(pwd)) return res.status(401).json(invalid);

    const credentials = users.findCredentials(username);
    const matched = await bcrypt.compare(
      pwd,
      credentials?.passwordHash ?? dummyHash,
    );
    if (!credentials || !matched) {
      return res.status(401).json(invalid);
    }

    return res.status(200).json({ token: generateAccessToken(credentials.id) });
  }

  function authenticateUser(req, res, next) {
    const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) {
      return res.status(401).json({ message: 'Sign in to view your profile.' });
    }

    let claims;
    try {
      claims = jwt.verify(token, tokenSecret, {
        ...tokenClaims,
        algorithms: ['HS256'],
      });
    } catch {
      return res.status(401).json({
        message: 'Your session is invalid or expired. Sign in again.',
      });
    }

    const userId = typeof claims.sub === 'string' ? Number(claims.sub) : NaN;
    if (
      !Number.isSafeInteger(userId) ||
      userId < 1 ||
      typeof claims.exp !== 'number'
    ) {
      return res.status(401).json({ message: 'Invalid session.' });
    }

    const user = users.findUserById(userId);
    if (!user)
      return res
        .status(401)
        .json({ message: 'Account unavailable. Sign in again.' });

    req.user = user;
    next();
  }

  return { registerUser, loginUser, authenticateUser };
}
