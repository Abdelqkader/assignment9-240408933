// Turns database errors into HTTP answers. Used by every route, so the
// same kind of error always gets the same status code and the same shape.
import mongoose from 'mongoose';

// Readable text for one failing field of a ValidationError.
function fieldMessage(error) {
  if (error.name === 'CastError') {
    return `${error.path} has an invalid value (${JSON.stringify(error.value)})`;
  }
  return error.message;
}

// ValidationError -> 400 with details, CastError -> 400, duplicate key (11000) -> 409.
// Any other error is thrown again, so Express sends it to the error middleware (500).
export function handleDbError(err, res) {
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map(fieldMessage);
    return res.status(400).json({ error: 'Validation failed', details });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: `Invalid value for ${err.path}: ${JSON.stringify(err.value)}` });
  }
  if (err && err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {}).join(' + ');
    return res.status(409).json({ error: `Duplicate value: another document already has the same ${fields}` });
  }
  throw err;
}

// :id must be a 24-character hex string. Sends 400 and returns false when it is not.
export function checkId(req, res, what) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    res.status(400).json({ error: `${what} id must be a valid ObjectId, got "${req.params.id}"` });
    return false;
  }
  return true;
}

// The JSON body must be a plain object (not an array, not missing).
export function checkBody(req, res) {
  const body = req.body;
  if (body === null || body === undefined || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ error: 'Request body must be a JSON object' });
    return false;
  }
  return true;
}

// Copies only the allowed fields that are present in the body.
// Unknown fields and a body "id" are ignored.
export function pick(body, fields) {
  const result = {};
  for (const field of fields) {
    if (field in body) result[field] = body[field];
  }
  return result;
}
