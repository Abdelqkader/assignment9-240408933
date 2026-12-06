import mongoose from 'mongoose';

// Route middleware for every route with :id.
// A value that is not a 24-character hex ObjectId is a 400, before any database query.
export function validateId(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ error: `id must be a valid ObjectId, got "${req.params.id}"` });
  }
  next();
}
