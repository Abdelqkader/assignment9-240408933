import { request, toQuery } from './request.js';

// filters: { q, genre, read, author, tag, sort, order, page, limit }.
// Resolves to { items, total } (total = X-Total-Count, all matching books).
export function getBooks(filters, signal) {
  return request(`/api/books${toQuery(filters)}`, { signal, withTotal: true });
}

export function getStats(signal) {
  return request('/api/stats', { signal });
}

export function createBook(book) {
  return request('/api/books', { method: 'POST', body: book });
}

export function replaceBook(id, book) {
  return request(`/api/books/${encodeURIComponent(id)}`, { method: 'PUT', body: book });
}

export function updateBook(id, changes) {
  return request(`/api/books/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes });
}

export function deleteBook(id) {
  return request(`/api/books/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
