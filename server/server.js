import express from 'express';
import cors from 'cors';
import { CLIENT_ORIGIN, PORT, checkJwtSecret } from './config.js';
import { connectToDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { User } from './models/User.js';
import { logger } from './middleware/logger.js';
import { validateId } from './middleware/validateId.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { login, me, register, warmUpAuth } from './handlers/auth.js';
import { createBook, deleteBook, getBook, listBooks, replaceBook, updateBook } from './handlers/books.js';
import { createAuthor, deleteAuthor, getAuthor, listAuthors, updateAuthor } from './handlers/authors.js';
import { getStats } from './handlers/stats.js';

// Before anything else: without a strong secret no token would be safe, so do not start.
checkJwtSecret();

const app = express();

// ---------- 1. Middleware for every request (order matters, see README) ----------

// 1a. CORS first: the browser's preflight (OPTIONS) request never carries the token,
//     so it must be answered before requireAuth could refuse it.
app.use(
  cors({
    origin: CLIENT_ORIGIN, // only the client's exact origin
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Location', 'X-Total-Count', 'WWW-Authenticate'],
  }),
);

// 1b. JSON bodies, before every route that reads req.body.
app.use(express.json());

// 1c. One log line per request (method, path, status, time). Never the body or the token.
app.use(logger);

// ---------- 2. Public routes (registered BEFORE the protection below) ----------

app.post('/api/auth/register', register);
app.post('/api/auth/login', login);

// ---------- 3. Protection by path prefix ----------
// Everything under these prefixes needs a valid token. A route added later under
// one of them is protected automatically, without changing the route itself.

app.use('/api/me', requireAuth);
app.use('/api/books', requireAuth);
app.use('/api/authors', requireAuth);
app.use('/api/stats', requireAuth);
app.use('/api/crash', requireAuth);

// ---------- 4. Protected routes ----------

app.get('/api/me', me);

// Books: always only the signed-in user's own books (see handlers/books.js).
app.get('/api/books', listBooks);
app.post('/api/books', createBook);
app.get('/api/books/:id', validateId, getBook);
app.put('/api/books/:id', validateId, replaceBook);
app.patch('/api/books/:id', validateId, updateBook);
app.delete('/api/books/:id', validateId, deleteBook);

app.get('/api/stats', getStats);

// Authors: shared. Any signed-in user may read and add, only an admin may change or delete.
app.get('/api/authors', listAuthors);
app.post('/api/authors', createAuthor);
app.get('/api/authors/:id', validateId, getAuthor);
app.patch('/api/authors/:id', requireRole('admin'), validateId, updateAuthor);
app.delete('/api/authors/:id', requireRole('admin'), validateId, deleteAuthor);

// Deliberately throws inside an async handler, to prove that Express 5
// passes the rejected promise to the error middleware (kept from Assignment 9).
app.get('/api/crash', async () => {
  await Book.estimatedDocumentCount();
  throw new Error('Test crash from /api/crash');
});

// ---------- 5. 404 fallback ----------
// No route matched anything under /api.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ---------- 6. Error handling ----------
// Four parameters, registered after all routes.
app.use((err, req, res, next) => {
  // Broken JSON in the body: express.json() throws a SyntaxError with status 400.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }

  // Only the error message and stack are logged, never req.body (it may hold a password).
  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).json({ error: 'Something went wrong' });
});

// ---------- Start ----------
// Connect to MongoDB and bring the indexes in line with the schemas first
// (syncIndexes also drops the old title_author_unique index of Assignment 10),
// and only then accept requests.
try {
  await connectToDatabase();
  await Promise.all([Author.syncIndexes(), Book.syncIndexes(), User.syncIndexes()]);
  await warmUpAuth();
} catch (err) {
  console.error(`Could not connect to MongoDB: ${err.message}`);
  console.error('Is the database running? Try "docker compose up -d" in the project root.');
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`Reading List API on http://localhost:${PORT} (allowed origin: ${CLIENT_ORIGIN})`);
});
