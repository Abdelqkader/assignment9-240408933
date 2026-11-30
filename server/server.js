import express from 'express';
import cors from 'cors';
import { connectToDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import authorsRouter from './routes/authors.js';
import booksRouter from './routes/books.js';
import statsRouter from './routes/stats.js';

const app = express();
const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// ---------- Middleware ----------

// Only the client's exact origin may call the API from a browser.
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    exposedHeaders: ['Location', 'X-Total-Count'],
  }),
);

// Must come before the routes, otherwise req.body is undefined.
app.use(express.json());

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

// ---------- Routes ----------

app.use('/api/authors', authorsRouter);
app.use('/api/books', booksRouter);
app.use('/api/stats', statsRouter);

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

  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).json({ error: 'Something went wrong' });
});

// ---------- Start ----------
// Connect to MongoDB and build the indexes first, and only then accept requests.
// If the database cannot be reached, stop with a clear message and exit code 1.
try {
  await connectToDatabase();
  await Promise.all([Author.init(), Book.init()]);
} catch (err) {
  console.error(`Could not connect to MongoDB: ${err.message}`);
  console.error('Is the database running? Try "docker compose up -d" in the project root.');
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`Reading List API on http://localhost:${PORT} (allowed origin: ${CLIENT_ORIGIN})`);
});
