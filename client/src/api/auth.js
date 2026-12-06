import { request } from './request.js';

// Resolves to { token, user }.
export function login(email, password) {
  return request('/api/auth/login', { method: 'POST', body: { email, password } });
}

// Resolves to the new user (the server never sends a password or a hash).
export function register(email, password) {
  return request('/api/auth/register', { method: 'POST', body: { email, password } });
}

// The user the current token belongs to.
export function getMe(signal) {
  return request('/api/me', { signal });
}
