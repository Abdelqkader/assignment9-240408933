import express from 'express';
import { Author } from '../models/Author.js';
import { Book } from '../models/Book.js';
import { checkBody, checkId, handleDbError, pick } from '../errors.js';

const router = express.Router();
const FIELDS = ['name', 'born'];

// All authors, sorted by name (the collation sorts "j" and "J" together).
router.get('/', async (req, res) => {
  const authors = await Author.find().sort({ name: 1 }).collation({ locale: 'en', strength: 2 });
  res.json(authors);
});

router.get('/:id', async (req, res) => {
  if (!checkId(req, res, 'Author')) return;
  const author = await Author.findById(req.params.id);
  if (!author) {
    return res.status(404).json({ error: `Author ${req.params.id} not found` });
  }
  res.json(author);
});

router.post('/', async (req, res) => {
  if (!checkBody(req, res)) return;
  try {
    const author = await Author.create(pick(req.body, FIELDS));
    res.status(201).location(`/api/authors/${author.id}`).json(author);
  } catch (err) {
    handleDbError(err, res);
  }
});

// find -> change -> save(), so the schema validates the whole author.
router.patch('/:id', async (req, res) => {
  if (!checkId(req, res, 'Author')) return;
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
});

// MongoDB has no foreign keys, so the "author still has books" rule is checked here.
router.delete('/:id', async (req, res) => {
  if (!checkId(req, res, 'Author')) return;
  const author = await Author.findById(req.params.id);
  if (!author) {
    return res.status(404).json({ error: `Author ${req.params.id} not found` });
  }
  const bookCount = await Book.countDocuments({ author: author._id });
  if (bookCount > 0) {
    return res.status(409).json({
      error: `Cannot delete "${author.name}": the author still has ${bookCount} book(s). Delete or change those books first.`,
    });
  }
  await author.deleteOne();
  res.status(204).end();
});

export default router;
