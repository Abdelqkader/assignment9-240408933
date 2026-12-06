import mongoose from 'mongoose';
import { jsonOptions } from './toJSON.js';

export const GENRES = ['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'];

const bookSchema = new mongoose.Schema(
  {
    // The user the book belongs to. Always set by the server from the token,
    // never taken from the request body.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'owner is required'],
    },
    title: {
      type: String,
      required: [true, 'title is required'],
      trim: true,
      minLength: [1, 'title must be 1 to 100 characters long'],
      maxLength: [100, 'title must be 1 to 100 characters long'],
    },
    // Referenced, not embedded: an author is shared by many books.
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Author',
      required: [true, 'author is required'],
    },
    year: {
      type: Number,
      required: [true, 'year is required'],
      min: [1000, 'year must be between 1000 and the current year'],
      validate: [
        { validator: Number.isInteger, message: 'year must be an integer' },
        {
          validator: (value) => value <= new Date().getFullYear(),
          message: 'year must be between 1000 and the current year',
        },
      ],
    },
    genre: {
      type: String,
      enum: { values: GENRES, message: `genre must be one of: ${GENRES.join(', ')}` },
      default: 'other',
    },
    read: {
      type: Boolean,
      default: false,
    },
    rating: {
      type: Number,
      default: null,
      min: [1, 'rating must be an integer from 1 to 5, or null'],
      max: [5, 'rating must be an integer from 1 to 5, or null'],
      validate: [
        {
          validator: (value) => value === null || Number.isInteger(value),
          message: 'rating must be an integer from 1 to 5, or null',
        },
        {
          // "this" is the whole document, so the rule can look at read.
          validator: function (value) {
            return value === null || this.read === true;
          },
          message: 'rating is allowed only when read is true',
        },
      ],
    },
    // Embedded: tags are small, belong to this book only and are always shown with it.
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minLength: [1, 'each tag must be 1 to 20 characters long'],
          maxLength: [20, 'each tag must be 1 to 20 characters long'],
        },
      ],
      default: [],
      validate: {
        validator: (tags) => tags.length <= 5,
        message: 'a book can have at most 5 tags',
      },
    },
  },
  {
    timestamps: true,
    strict: true,
    toJSON: jsonOptions,
  },
);

// The rating rule depends on two fields. When only "read" changes (PATCH {read:false}),
// Mongoose would not re-check "rating", so we mark it to be validated again.
bookSchema.pre('validate', function () {
  if (this.isModified('read')) {
    this.markModified('rating');
  }
});

// Same owner + same title (ignoring upper/lower case) + same author = duplicate.
// Two different users may both have "The Hobbit" by Tolkien, one user may not have it twice.
// The collation with strength 2 makes the unique index case-insensitive.
// owner comes first, so the index also serves every "books of this user" query.
bookSchema.index(
  { owner: 1, title: 1, author: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 }, name: 'owner_title_author_unique' },
);
// Used when an author is deleted: "does any book (of any user) still use this author?"
bookSchema.index({ author: 1 });

export const Book = mongoose.model('Book', bookSchema);
