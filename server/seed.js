// npm run seed
// Empties the books, authors and users collections and inserts sample data:
// two normal users, one administrator, 7 authors and 12 books spread between the two users.
// The passwords come from SEED_PASSWORD in server/.env, never from this file.
// Safe to run again and again: it always starts from empty collections.
import bcrypt from 'bcrypt';
import { connectToDatabase, disconnectFromDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { User } from './models/User.js';
import { BCRYPT_COST, checkPassword } from './handlers/auth.js';

const USERS = [
  { email: 'alice@example.com', role: 'user' },
  { email: 'bob@example.com', role: 'user' },
  { email: 'admin@example.com', role: 'admin' },
];

const AUTHORS = [
  { name: 'Antoine de Saint-Exupéry', born: 1900 },
  { name: 'J. R. R. Tolkien', born: 1892 },
  { name: 'Stephen Hawking', born: 1942 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'J. K. Rowling', born: 1965 },
  { name: 'James Clear' },
  { name: 'Gabriel García Márquez', born: 1927 },
];

// "owner" is an email and "author" a name here; both are replaced by real ids below.
// Alice and Bob both own "The Hobbit": allowed, because uniqueness is per owner now.
const BOOKS = [
  { owner: 'alice@example.com', title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', year: 1943, genre: 'fiction', read: true, rating: 5, tags: ['classic', 'short'] },
  { owner: 'alice@example.com', title: 'The Hobbit', author: 'J. R. R. Tolkien', year: 1937, genre: 'fantasy', read: true, rating: 4, tags: ['adventure', 'dragons'] },
  { owner: 'alice@example.com', title: 'The Fellowship of the Ring', author: 'J. R. R. Tolkien', year: 1954, genre: 'fantasy', read: false, tags: ['adventure', 'series'] },
  { owner: 'alice@example.com', title: 'A Brief History of Time', author: 'Stephen Hawking', year: 1988, genre: 'science', read: false },
  { owner: 'alice@example.com', title: 'Sapiens', author: 'Yuval Noah Harari', year: 2011, genre: 'history', read: true, rating: 4, tags: ['humans'] },
  { owner: 'alice@example.com', title: 'One Hundred Years of Solitude', author: 'Gabriel García Márquez', year: 1967, genre: 'fiction', read: true, rating: 5 },
  { owner: 'bob@example.com', title: 'The Hobbit', author: 'J. R. R. Tolkien', year: 1937, genre: 'fantasy', read: false, tags: ['to-read'] },
  { owner: 'bob@example.com', title: 'Homo Deus', author: 'Yuval Noah Harari', year: 2015, genre: 'history', read: true, rating: 3 },
  { owner: 'bob@example.com', title: "Harry Potter and the Philosopher's Stone", author: 'J. K. Rowling', year: 1997, genre: 'fantasy', read: true, rating: 5, tags: ['magic', 'series'] },
  { owner: 'bob@example.com', title: 'Atomic Habits', author: 'James Clear', year: 2018, genre: 'non-fiction', read: false, tags: ['self-help'] },
  { owner: 'bob@example.com', title: 'The Universe in a Nutshell', author: 'Stephen Hawking', year: 2001, genre: 'science', read: false },
  { owner: 'bob@example.com', title: 'Fantastic Beasts and Where to Find Them', author: 'J. K. Rowling', year: 2001, genre: 'fantasy', read: false },
];

async function seed() {
  const password = process.env.SEED_PASSWORD;
  if (typeof password !== 'string' || password === '') {
    throw new Error('SEED_PASSWORD is not set. Add it to server/.env (see .env.example).');
  }
  const passwordError = checkPassword(password);
  if (passwordError) throw new Error(`SEED_PASSWORD: ${passwordError}`);

  await connectToDatabase();

  // Build the indexes first, so the seed data is checked by them too.
  await Promise.all([Author.syncIndexes(), Book.syncIndexes(), User.syncIndexes()]);

  await Book.deleteMany({});
  await Author.deleteMany({});
  await User.deleteMany({});

  // One hash per user (each gets its own random salt), all from the same seed password.
  const users = await User.create(
    await Promise.all(
      USERS.map(async (user) => ({ ...user, passwordHash: await bcrypt.hash(password, BCRYPT_COST) })),
    ),
  );
  const userIdByEmail = new Map(users.map((user) => [user.email, user._id]));

  const authors = await Author.create(AUTHORS);
  const authorIdByName = new Map(authors.map((author) => [author.name, author._id]));

  const books = await Book.create(
    BOOKS.map((book) => ({
      ...book,
      owner: userIdByEmail.get(book.owner),
      author: authorIdByName.get(book.author),
    })),
  );

  console.log(`Seeded ${users.length} users, ${authors.length} authors and ${books.length} books.`);
  for (const user of users) {
    const count = books.filter((book) => String(book.owner) === String(user._id)).length;
    console.log(`  ${user.email.padEnd(20)} role=${user.role.padEnd(5)} books=${count}`);
  }
  console.log('All three accounts use the password from SEED_PASSWORD.');
}

try {
  await seed();
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await disconnectFromDatabase();
}
