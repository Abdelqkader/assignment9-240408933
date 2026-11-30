// Connection to MongoDB through Mongoose.
// The connection string comes from the environment (server/.env), never from the code.
import mongoose from 'mongoose';

export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

// Shows every query Mongoose sends when DEBUG_MONGOOSE=true (see README, self-study).
if (process.env.DEBUG_MONGOOSE === 'true') {
  mongoose.set('debug', true);
}

export async function connectToDatabase() {
  // A short timeout: if the database is not running we want a clear error
  // after 3 seconds, not a server that hangs for 30 seconds.
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  console.log(`Connected to MongoDB (${mongoose.connection.name})`);
}

export function disconnectFromDatabase() {
  return mongoose.disconnect();
}
