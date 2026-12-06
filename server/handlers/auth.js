import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { checkBody, handleDbError } from '../errors.js';

// Cost factor 12: 2^12 rounds. Slow enough to make guessing expensive,
// fast enough (about 0.2 s on my laptop) for a login.
export const BCRYPT_COST = 12;

const MIN_PASSWORD_LENGTH = 8;
// bcrypt uses only the first 72 BYTES of the password and silently ignores the rest.
// The limit is in bytes (UTF-8), not characters: "ş" or "é" is 2 bytes, an emoji is 4.
const MAX_PASSWORD_BYTES = 72;

// Returns an error message for an invalid password, or null.
export function checkPassword(password) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return `password must be at most ${MAX_PASSWORD_BYTES} bytes long (bcrypt ignores everything after byte 72)`;
  }
  return null;
}

// email and password must both be strings. Returns an error message or null.
function checkCredentialTypes(body) {
  if (typeof body.email !== 'string' || typeof body.password !== 'string') {
    return 'email and password are required and must be strings';
  }
  return null;
}

// POST /api/auth/register
// Only email and password are read: a "role" (or anything else) in the body is ignored,
// so registration always creates a normal user.
export async function register(req, res) {
  if (!checkBody(req, res)) return;
  const typeError = checkCredentialTypes(req.body);
  if (typeError) return res.status(400).json({ error: typeError });

  const { email, password } = req.body;
  const passwordError = checkPassword(password);
  if (passwordError) return res.status(400).json({ error: passwordError });

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    // No findOne before: the unique index decides. Two requests at the same moment
    // cannot both create the account, the second one gets error 11000 -> 409.
    const user = await User.create({ email, passwordHash });
    res.status(201).location('/api/me').json(user);
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    handleDbError(err, res);
  }
}
