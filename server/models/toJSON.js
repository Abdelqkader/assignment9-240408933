// One toJSON transform shared by every schema:
// expose _id as a string "id" and hide the internal _id and __v fields.
// passwordHash is removed here too, so a user can never be sent with its hash,
// even when a route forgets to leave it out of the query.
export function toJSONTransform(doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  delete ret.passwordHash;
  return ret;
}

export const jsonOptions = { virtuals: false, versionKey: false, transform: toJSONTransform };
