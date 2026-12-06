import { Author } from '../models/Author.js';
import { Book } from '../models/Book.js';
import { checkBody, handleDbError, pick } from '../errors.js';

// Authors are shared by all users: every signed-in user may list and add them,
// only an administrator may change or delete them (requireRole in server.js).
const FIELDS = ['name', 'born'];

// All authors, sorted by name (the collation sorts "j" and "J" together).
export async function listAuthors(req, res) {
  const authors = await Author.find().sort({ name: 1 }).collation({ locale: 'en', strength: 2 });
  res.json(authors);
}

export async function getAuthor(req, res) {
  const author = await Author.findById(req.params.id);
  if (!author) {
    return res.status(404).json({ error: `Author ${req.params.id} not found` });
  }
  res.json(author);
}

export async function createAuthor(req, res) {
  if (!checkBody(req, res)) return;
  try {
    const author = await Author.create(pick(req.body, FIELDS));
    res.status(201).location(`/api/authors/${author.id}`).json(author);
  } catch (err) {
    handleDbError(err, res);
  }
}

// find -> change -> save(), so the schema validates the whole author.
export async function updateAuthor(req, res) {
  if (!checkBody(req, res)) return;
  try {
    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: `Author ${req.params.id} not found` });
    }
    author.set(pick(req.body, FIELDS));
    await author.save();
    res.json(author);
  } catch (err) {
    handleDbError(err, res);
  }
}

// MongoDB has no foreign keys, so the "author still has books" rule is checked here.
// This count deliberately looks at the books of ALL users (it is the one book query
// without an owner): an author used by anyone must not disappear.
export async function deleteAuthor(req, res) {
  const author = await Author.findById(req.params.id);
  if (!author) {
    return res.status(404).json({ error: `Author ${req.params.id} not found` });
  }
  const bookCount = await Book.countDocuments({ author: author._id });
  if (bookCount > 0) {
    return res.status(409).json({
      error: `Cannot delete "${author.name}": the author still has ${bookCount} book(s). Those books must be deleted or changed first.`,
    });
  }
  await author.deleteOne();
  res.status(204).end();
}
