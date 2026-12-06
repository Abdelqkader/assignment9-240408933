import express from 'express';
import cors from 'cors';
import { CLIENT_ORIGIN, PORT, checkJwtSecret } from './config.js';
import { connectToDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { User } from './models/User.js';
import { logger } from './middleware/logger.js';
import { validateId } from './middleware/validateId.js';
import { login, register, warmUpAuth } from './handlers/auth.js';
import { createBook, deleteBook, getBook, listBooks, replaceBook, updateBook } from './handlers/books.js';
import { createAuthor, deleteAuthor, getAuthor, listAuthors, updateAuthor } from './handlers/authors.js';
import { getStats } from './handlers/stats.js';

// Before anything else: without a strong secret no token would be safe, so do not start.
checkJwtSecret();

const app = express();

// ---------- Middleware for every request (order matters) ----------

// CORS first, then JSON bodies, then the request log.
app.use(
  cors({
    origin: CLIENT_ORIGIN, // only the client's exact origin
    exposedHeaders: ['Location', 'X-Total-Count'],
  }),
);

app.use(express.json());

// One log line per request (method, path, status, time). Never the body.
app.use(logger);

// ---------- Public routes ----------

app.post('/api/auth/register', register);
app.post('/api/auth/login', login);

// ---------- Routes ----------
// Plain handler functions from ./handlers, registered here (no express.Router).

app.get('/api/books', listBooks);
app.post('/api/books', createBook);
app.get('/api/books/:id', validateId, getBook);
app.put('/api/books/:id', validateId, replaceBook);
app.patch('/api/books/:id', validateId, updateBook);
app.delete('/api/books/:id', validateId, deleteBook);

app.get('/api/stats', getStats);

app.get('/api/authors', listAuthors);
app.post('/api/authors', createAuthor);
app.get('/api/authors/:id', validateId, getAuthor);
app.patch('/api/authors/:id', validateId, updateAuthor);
app.delete('/api/authors/:id', validateId, deleteAuthor);

// Deliberately throws inside an async handler, to prove that Express 5
// passes the rejected promise to the error middleware (kept from Assignment 9).
app.get('/api/crash', async () => {
  await Book.estimatedDocumentCount();
  throw new Error('Test crash from /api/crash');
});

// ---------- 404 fallback ----------
// No route matched anything under /api.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ---------- Error handling ----------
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
// Connect to MongoDB and build the indexes first, and only then accept requests.
try {
  await connectToDatabase();
  await Promise.all([Author.init(), Book.init(), User.init()]);
  await warmUpAuth();
} catch (err) {
  console.error(`Could not connect to MongoDB: ${err.message}`);
  console.error('Is the database running? Try "docker compose up -d" in the project root.');
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`Reading List API on http://localhost:${PORT} (allowed origin: ${CLIENT_ORIGIN})`);
});
