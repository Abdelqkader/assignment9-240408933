import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { JWT_SECRET } from '../config.js';
import { User } from '../models/User.js';

// Every 401 looks the same: one generic message and the WWW-Authenticate header,
// which tells the client that this API expects a Bearer token.
// The client is not told whether the token was missing, expired, tampered or for a deleted user.
export function sendUnauthorized(res, message = 'Authentication required') {
  res.set('WWW-Authenticate', 'Bearer realm="reading-list"');
  return res.status(401).json({ error: message });
}

// Reads "Authorization: Bearer <token>", verifies the token and loads its user.
// On success req.user is the user document (id, email, role) for the next handlers.
export async function requireAuth(req, res, next) {
  const header = req.get('Authorization');
  const match = typeof header === 'string' ? header.match(/^Bearer ([^\s]+)$/) : null;
  if (!match) {
    return sendUnauthorized(res);
  }

  let payload;
  try {
    // The algorithm is pinned: a token signed with any other algorithm (or "none") is refused.
    payload = jwt.verify(match[1], JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    // TokenExpiredError and NotBeforeError are subclasses of JsonWebTokenError.
    if (err instanceof jwt.JsonWebTokenError) {
      return sendUnauthorized(res);
    }
    return next(err);
  }

  if (!mongoose.isObjectIdOrHexString(payload.sub)) {
    return sendUnauthorized(res);
  }

  // The user is loaded on every request: a deleted user's token stops working at once,
  // and the role used for the checks is the one in the database now.
  // A database error is NOT a 401: it is thrown and ends as a 500 in the error handler.
  const user = await User.findById(payload.sub);
  if (!user) {
    return sendUnauthorized(res);
  }

  req.user = user;
  next();
}

// Runs after requireAuth. The user is known (authentication), but may not be allowed
// to do this (authorization): that is a 403, not a 401.
export function requireRole(...roles) {
  return function checkRole(req, res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Only ${roles.join(' or ')} accounts may do this` });
    }
    next();
  };
}
