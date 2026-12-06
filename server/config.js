// All settings that come from the environment (server/.env, loaded with node --env-file).
// The JWT secret is checked here, before the server connects or listens.

export const PORT = process.env.PORT || 3000;
export const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// How long a token is valid: a number of seconds or a text like "1h", "15m", "10s".
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

export const JWT_SECRET = process.env.JWT_SECRET;

// Stops the program with a clear message if the secret is missing or too short.
// A short secret can be guessed offline by trying many secrets against one token.
export function checkJwtSecret() {
  if (typeof JWT_SECRET !== 'string' || JWT_SECRET.length < 32) {
    console.error('JWT_SECRET is missing or shorter than 32 characters.');
    console.error('Put a long random value in server/.env, for example the output of:');
    console.error(
      '  node --input-type=module -e "import { randomBytes } from \'node:crypto\'; console.log(randomBytes(48).toString(\'base64url\'))"',
    );
    process.exit(1);
  }
}
