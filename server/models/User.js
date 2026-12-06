import mongoose from 'mongoose';
import { jsonOptions } from './toJSON.js';

export const ROLES = ['user', 'admin'];

// A simple, plausible email check: something@something.something, no spaces.
// The real proof that an email exists would be a confirmation mail (not part of this assignment).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'email is required'],
      trim: true,
      lowercase: true, // stored in lower case, so "Ali@X.com" and "ali@x.com" are the same account
      maxLength: [254, 'email must be at most 254 characters long'],
      match: [EMAIL_PATTERN, 'email must be a valid email address'],
      // A second account with the same email fails in the database with error 11000 (-> 409).
      unique: true,
    },
    // Only the bcrypt hash is stored, never the password itself.
    // select: false -> not loaded by queries unless asked for with .select('+passwordHash').
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: { values: ROLES, message: `role must be one of: ${ROLES.join(', ')}` },
      default: 'user',
    },
  },
  {
    timestamps: true,
    strict: true,
    toJSON: jsonOptions,
  },
);

export const User = mongoose.model('User', userSchema);
