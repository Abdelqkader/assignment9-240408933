import express from 'express';
import { Book } from '../models/Book.js';

const router = express.Router();

// Computed from the database on every request with the aggregation pipeline:
// MongoDB groups the books by genre, so the server never loads every book.
router.get('/', async (req, res) => {
  const groups = await Book.aggregate([
    {
      $group: {
        _id: '$genre',
        count: { $sum: 1 },
        read: { $sum: { $cond: ['$read', 1, 0] } },
        ratingSum: { $sum: { $ifNull: ['$rating', 0] } },
        rated: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$rating', null] }, null] }, 0, 1] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const total = groups.reduce((sum, g) => sum + g.count, 0);
  const read = groups.reduce((sum, g) => sum + g.read, 0);
  const rated = groups.reduce((sum, g) => sum + g.rated, 0);
  const ratingSum = groups.reduce((sum, g) => sum + g.ratingSum, 0);

  res.json({
    total,
    read,
    unread: total - read,
    averageRating: rated === 0 ? null : Math.round((ratingSum / rated) * 10) / 10,
    // Only genres that have at least one book (a group exists only for those).
    byGenre: Object.fromEntries(groups.map((g) => [g._id, g.count])),
  });
});

export default router;
