// npm run seed
// Empties both collections and inserts sample authors and books.
// Safe to run again and again: it always starts from empty collections.
import { connectToDatabase, disconnectFromDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';

const AUTHORS = [
  { name: 'Antoine de Saint-Exupéry', born: 1900 },
  { name: 'J. R. R. Tolkien', born: 1892 },
  { name: 'Stephen Hawking', born: 1942 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'J. K. Rowling', born: 1965 },
  { name: 'James Clear' },
  { name: 'Gabriel García Márquez', born: 1927 },
];

// "author" is the author's name here; it is replaced by the real _id below.
const BOOKS = [
  { title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', year: 1943, genre: 'fiction', read: true, rating: 5, tags: ['classic', 'short'] },
  { title: 'The Hobbit', author: 'J. R. R. Tolkien', year: 1937, genre: 'fantasy', read: true, rating: 4, tags: ['adventure', 'dragons'] },
  { title: 'The Fellowship of the Ring', author: 'J. R. R. Tolkien', year: 1954, genre: 'fantasy', read: false, tags: ['adventure', 'series'] },
  { title: 'A Brief History of Time', author: 'Stephen Hawking', year: 1988, genre: 'science', read: false },
  { title: 'Sapiens', author: 'Yuval Noah Harari', year: 2011, genre: 'history', read: true, rating: 4, tags: ['humans'] },
  { title: 'Homo Deus', author: 'Yuval Noah Harari', year: 2015, genre: 'history', read: false },
  { title: "Harry Potter and the Philosopher's Stone", author: 'J. K. Rowling', year: 1997, genre: 'fantasy', read: true, tags: ['magic', 'series'] },
  { title: 'Atomic Habits', author: 'James Clear', year: 2018, genre: 'non-fiction', read: false, tags: ['self-help'] },
  { title: 'One Hundred Years of Solitude', author: 'Gabriel García Márquez', year: 1967, genre: 'fiction', read: true, rating: 5 },
];

async function seed() {
  await connectToDatabase();

  // Build the indexes first, so the seed data is checked by them too.
  await Promise.all([Author.init(), Book.init()]);

  await Book.deleteMany({});
  await Author.deleteMany({});

  const authors = await Author.create(AUTHORS);
  const idByName = new Map(authors.map((author) => [author.name, author._id]));

  const books = await Book.create(
    BOOKS.map((book) => ({ ...book, author: idByName.get(book.author) })),
  );

  console.log(`Seeded ${authors.length} authors and ${books.length} books.`);
}

try {
  await seed();
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await disconnectFromDatabase();
}
