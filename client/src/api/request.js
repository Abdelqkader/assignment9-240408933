// The one helper that every API function uses. Components never call fetch().

const BASE_URL = import.meta.env.VITE_API_URL;

// The current token. Set by the AuthContext (also right after a page reload,
// before the first request), and added to every request as "Authorization: Bearer ...".
let authToken = null;
// Called when the API answers 401 to a request that carried a token
// (the token expired, was changed, or its user was deleted).
let onUnauthorized = null;

export function setAuthToken(token) {
  authToken = token || null;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// Error thrown for every failed request. "details" holds the per-field
// messages of a 400 validation response (empty for other errors).
export class ApiError extends Error {
  constructor(message, status, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

// - sets Content-Type only when there is a body
// - adds the Authorization header when there is a token
// - turns the server's { error, details } into an ApiError
// - handles 204 No Content (there is no JSON to read)
// - with withTotal: true, also returns the X-Total-Count header
export async function request(path, { method = 'GET', body, signal, withTotal = false } = {}) {
  const headers = {};
  const options = { method, signal, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  // Remember which token this request used: the 401 handler must only run
  // for a token that was really sent (a failed login has no token and is just an error).
  const sentToken = authToken;
  if (sentToken) {
    headers.Authorization = `Bearer ${sentToken}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, options);

  if (response.status === 204) {
    return null;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && sentToken && onUnauthorized) {
      onUnauthorized();
    }
    const message = data && data.error ? data.error : `Request failed with status ${response.status}`;
    const details = data && Array.isArray(data.details) ? data.details : [];
    throw new ApiError(message, response.status, details);
  }

  if (withTotal) {
    return { items: data, total: Number(response.headers.get('X-Total-Count')) || 0 };
  }
  return data;
}

// Builds "?a=1&b=2" from an object, leaving out empty values.
export function toQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== null && value !== undefined) {
      search.set(key, value);
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
