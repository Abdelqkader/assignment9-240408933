// npm run seed-admin
// Creates (or replaces) ONE administrator from ADMIN_EMAIL and ADMIN_PASSWORD in server/.env.
// This is the only way to get an admin account: the API never creates one.
import bcrypt from 'bcrypt';
import { connectToDatabase, disconnectFromDatabase } from './db.js';
import { User } from './models/User.js';
import { BCRYPT_COST, checkPassword } from './handlers/auth.js';

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (typeof email !== 'string' || email.trim() === '') {
    throw new Error('ADMIN_EMAIL is not set. Add it to server/.env (see .env.example).');
  }
  if (typeof password !== 'string' || password === '') {
    throw new Error('ADMIN_PASSWORD is not set. Add it to server/.env (see .env.example).');
  }
  const passwordError = checkPassword(password);
  if (passwordError) throw new Error(`ADMIN_PASSWORD: ${passwordError}`);

  await connectToDatabase();
  await User.syncIndexes();

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const normalized = email.trim().toLowerCase();

  // Upsert: a new admin is created, an existing account with this email gets the new
  // password and the admin role. runValidators checks the email format on create too.
  const admin = await User.findOneAndUpdate(
    { email: normalized },
    { $set: { passwordHash, role: 'admin' }, $setOnInsert: { email: normalized } },
    { upsert: true, new: true, runValidators: true },
  );

  console.log(`Administrator ready: ${admin.email} (id ${admin.id}, role ${admin.role}).`);
}

try {
  await seedAdmin();
} catch (err) {
  console.error('seed-admin failed:', err.message);
  process.exitCode = 1;
} finally {
  await disconnectFromDatabase();
}
