import mongoose from 'mongoose';
import { Author } from '../models/Author.js';
import { Book, GENRES } from '../models/Book.js';
import { checkBody, handleDbError, pick } from '../errors.js';

// "owner" is not in this list: it is never read from the request body.
const FIELDS = ['title', 'author', 'year', 'genre', 'read', 'rating', 'tags'];
const SORT_FIELDS = ['title', 'year', 'rating', 'createdAt'];
// The same collation as the unique index: title comparisons ignore upper/lower case.
const COLLATION = { locale: 'en', strength: 2 };
// Only the author's name is loaded; the Author toJSON transform turns it into { id, name }.
const POPULATE = { path: 'author', select: 'name' };

// ---------- Helpers ----------

// Escapes characters that have a meaning in a regular expression,
// so ?q=c++ searches for the text "c++".
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Checks the query string of GET /api/books and builds the filter, sort and paging.
// Returns { error } or { value }. The owner is added by the caller.
function parseListQuery(query) {
  const keys = ['genre', 'read', 'author', 'tag', 'q', 'sort', 'order', 'limit', 'page'];
  for (const key of keys) {
    // Express turns ?genre=a&genre=b into an array.
    if (Array.isArray(query[key])) return { error: `Query parameter "${key}" must be given only once` };
    if (query[key] !== undefined && typeof query[key] !== 'string') {
      return { error: `Query parameter "${key}" has an invalid format` };
    }
  }

  const filter = {};

  if (query.genre !== undefined) {
    if (!GENRES.includes(query.genre)) return { error: `genre must be one of: ${GENRES.join(', ')}` };
    filter.genre = query.genre;
  }
  if (query.read !== undefined) {
    if (query.read !== 'true' && query.read !== 'false') return { error: 'read must be "true" or "false"' };
    filter.read = query.read === 'true';
  }
  if (query.author !== undefined) {
    if (!mongoose.isObjectIdOrHexString(query.author)) return { error: 'author must be a valid author id' };
    filter.author = query.author;
  }
  if (query.tag !== undefined) {
    const tag = query.tag.trim().toLowerCase();
    if (tag.length < 1 || tag.length > 20) return { error: 'tag must be 1 to 20 characters long' };
    filter.tags = tag; // matches books whose tags array contains this tag
  }
  if (query.q !== undefined && query.q.trim() !== '') {
    filter.title = { $regex: escapeRegex(query.q.trim()), $options: 'i' };
  }

  const sortField = query.sort === undefined ? 'createdAt' : query.sort;
  if (!SORT_FIELDS.includes(sortField)) return { error: `sort must be one of: ${SORT_FIELDS.join(', ')}` };

  const order = query.order === undefined ? 'asc' : query.order;
  if (order !== 'asc' && order !== 'desc') return { error: 'order must be "asc" or "desc"' };
  const direction = order === 'asc' ? 1 : -1;

  let limit = 10;
  if (query.limit !== undefined) {
    limit = /^\d+$/.test(query.limit) ? Number(query.limit) : NaN;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) return { error: 'limit must be an integer from 1 to 50' };
  }

  let page = 1;
  if (query.page !== undefined) {
    page = /^\d+$/.test(query.page) ? Number(query.page) : NaN;
    if (!Number.isSafeInteger(page) || page < 1) return { error: 'page must be a positive integer' };
  }

  // _id as a second key keeps the order stable when two books have the same value.
  const sort = { [sortField]: direction, _id: direction };
  return { value: { filter, sort, limit, skip: (page - 1) * limit } };
}

// A book must point to an author that exists. Returns an error message or null.
// A missing author is left to the schema ("author is required").
async function checkAuthor(authorId) {
  if (authorId === undefined || authorId === null) return null;
  if (!mongoose.isObjectIdOrHexString(authorId)) {
    return `author must be the id of an existing author, got ${JSON.stringify(authorId)}`;
  }
  const exists = await Author.exists({ _id: authorId });
  return exists ? null : `author ${authorId} does not exist`;
}

// Every single-book query uses BOTH the id and the owner.
// A book of another user is "not found", exactly like a book that does not exist,
// so a user cannot even learn that someone else's book id is real.
function ownBook(req) {
  return { _id: req.params.id, owner: req.user._id };
}

function notFound(req, res) {
  return res.status(404).json({ error: `Book ${req.params.id} not found` });
}

// ---------- Handlers (registered in server.js) ----------

export async function listBooks(req, res) {
  const { error, value } = parseListQuery(req.query);
  if (error) return res.status(400).json({ error });

  // The owner is added last, so no query parameter can replace it.
  const filter = { ...value.filter, owner: req.user._id };

  try {
    // The page and the total count are two independent queries: run them together.
    const [books, total] = await Promise.all([
      Book.find(filter)
        .collation(COLLATION)
        .sort(value.sort)
        .skip(value.skip)
        .limit(value.limit)
        .populate(POPULATE),
      Book.countDocuments(filter),
    ]);
    res.set('X-Total-Count', String(total));
    res.json(books);
  } catch (err) {
    handleDbError(err, res);
  }
}

export async function getBook(req, res) {
  const book = await Book.findOne(ownBook(req)).populate(POPULATE);
  if (!book) return notFound(req, res);
  res.json(book);
}

export async function createBook(req, res) {
  if (!checkBody(req, res)) return;
  const data = pick(req.body, FIELDS);

  const authorError = await checkAuthor(data.author);
  if (authorError) return res.status(400).json({ error: authorError });

  try {
    // The owner is the authenticated user, whatever the body says.
    const book = new Book({ ...data, owner: req.user._id });
    await book.save(); // a duplicate owner + title + author fails here with code 11000
    await book.populate(POPULATE);
    res.status(201).location(`/api/books/${book.id}`).json(book);
  } catch (err) {
    handleDbError(err, res);
  }
}

// PUT replaces the whole book: omitted optional fields go back to their defaults,
// omitted required fields make the validation fail. The owner never changes.
export async function replaceBook(req, res) {
  if (!checkBody(req, res)) return;
  const data = pick(req.body, FIELDS);

  const authorError = await checkAuthor(data.author);
  if (authorError) return res.status(400).json({ error: authorError });

  try {
    const book = await Book.findOne(ownBook(req));
    if (!book) return notFound(req, res);
    book.set({
      title: data.title,
      author: data.author,
      year: data.year,
      genre: data.genre === undefined ? 'other' : data.genre,
      read: data.read === undefined ? false : data.read,
      rating: data.rating === undefined ? null : data.rating,
      tags: data.tags === undefined ? [] : data.tags,
    });
    await book.save(); // validates the whole book
    await book.populate(POPULATE);
    res.json(book);
  } catch (err) {
    handleDbError(err, res);
  }
}

// PATCH changes only the fields that were sent, then saves the whole book,
// so a rule that involves two fields (rating needs read) is still checked.
export async function updateBook(req, res) {
  if (!checkBody(req, res)) return;
  const changes = pick(req.body, FIELDS);

  const authorError = await checkAuthor(changes.author);
  if (authorError) return res.status(400).json({ error: authorError });

  try {
    const book = await Book.findOne(ownBook(req));
    if (!book) return notFound(req, res);
    book.set(changes);
    await book.save();
    await book.populate(POPULATE);
    res.json(book);
  } catch (err) {
    handleDbError(err, res);
  }
}

export async function deleteBook(req, res) {
  const deleted = await Book.findOneAndDelete(ownBook(req));
  if (!deleted) return notFound(req, res);
  res.status(204).end();
}
