// One toJSON transform shared by every schema:
// expose _id as a string "id" and hide the internal _id and __v fields.
export function toJSONTransform(doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  return ret;
}

export const jsonOptions = { virtuals: false, versionKey: false, transform: toJSONTransform };
