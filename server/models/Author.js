import mongoose from 'mongoose';
import { jsonOptions } from './toJSON.js';

const authorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'name is required'],
      trim: true,
      minLength: [1, 'name must be 1 to 100 characters long'],
      maxLength: [100, 'name must be 1 to 100 characters long'],
      // No two authors with the same name: enforced by a unique index,
      // so the database answers with error 11000 (-> 409 in the API).
      unique: true,
    },
    born: {
      type: Number,
      min: [1000, 'born must be between 1000 and the current year'],
      validate: [
        {
          validator: Number.isInteger,
          message: 'born must be an integer',
        },
        {
          validator: (value) => value <= new Date().getFullYear(),
          message: 'born must be between 1000 and the current year',
        },
      ],
    },
  },
  {
    timestamps: true, // createdAt and updatedAt
    strict: true, // unknown fields are ignored
    toJSON: jsonOptions,
  },
);

export const Author = mongoose.model('Author', authorSchema);
