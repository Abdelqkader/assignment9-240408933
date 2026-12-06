// Authentication helpers. requireAuth and requireRole follow.

// Every 401 looks the same: one generic message and the WWW-Authenticate header,
// which tells the client that this API expects a Bearer token.
// The client is not told whether the token was missing, expired, tampered or for a deleted user.
export function sendUnauthorized(res, message = 'Authentication required') {
  res.set('WWW-Authenticate', 'Bearer realm="reading-list"');
  return res.status(401).json({ error: message });
}
