# Assignment 11 - Reading List with users, JWT and roles (Express + Mongoose + React)

The Reading List from Assignment 10, now **multi-user**. People register and log in, the
API recognises them by a **JSON Web Token** sent in the `Authorization: Bearer` header,
every user sees and changes **only their own books**, and changing or deleting the shared
**authors** is reserved for **administrators**. The React client got a login and
registration page, a session that survives a page reload, a protected route and a
role-aware authors panel.

Student: Abdulkader Almslem - 240408933

This repository continues Assignments 9 and 10: the last commit of Assignment 10 is tagged
`assignment10-final`, and every commit after that tag belongs to this assignment.

## How to run

You need Node.js (current LTS, I used v24), npm and Docker (I use Docker through
**Colima** on macOS: `colima start` first). Everything runs locally.

```bash
git clone https://github.com/Abdelqkader/assignment9-240408933.git
cd assignment9-240408933
```

**1. Database (MongoDB 8 in Docker, port 27017 on this computer only):**

```bash
docker compose up -d          # start
docker compose ps             # check that it is running
docker compose down           # stop (the data stays in the named volume)
```

**2. Server (port 3000):**

```bash
cd server
npm install
cp .env.example .env
# Edit .env: put a real JWT_SECRET (at least 32 characters), SEED_PASSWORD and ADMIN_PASSWORD.
# A strong secret:
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(48).toString('base64url'))"

npm run seed        # empties users, authors and books; creates alice, bob, admin + 7 authors + 12 books
npm run seed-admin  # creates (or replaces) the administrator from ADMIN_EMAIL / ADMIN_PASSWORD
npm start           # node --env-file=.env server.js
# or: npm run dev   (node --env-file=.env --watch server.js)
```

The seed creates `alice@example.com` and `bob@example.com` (normal users, 6 books each) and
`admin@example.com` (administrator, no books), all with the password from `SEED_PASSWORD`.
`npm run seed-admin` is the only other way to get an administrator; the API never creates one.

If `JWT_SECRET` is missing or too short, the server refuses to start:

```console
$ JWT_SECRET=too-short node --env-file=.env server.js
JWT_SECRET is missing or shorter than 32 characters.
Put a long random value in server/.env, for example the output of:
  node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(48).toString('base64url'))"
$ echo $?
1
```

(`--env-file` does not overwrite a variable that is already set, which is how this test
replaces the secret from `.env`.)

**3. Client (port 5173):**

```bash
cd client
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:3000
npm run dev
```

Open http://localhost:5173. Without a session you are sent to `/login`; log in as one of
the seeded accounts or create a new account.

### Environment variables

| File | Variable | Meaning |
| --- | --- | --- |
| `server/.env` | `PORT` | Port of the API (3000) |
| `server/.env` | `CLIENT_ORIGIN` | The only origin CORS allows (`http://localhost:5173`) |
| `server/.env` | `MONGODB_URI` | Connection string (`mongodb://127.0.0.1:27017/readinglist`) |
| `server/.env` | `JWT_SECRET` | Secret for signing tokens (HS256). At least 32 characters, never committed |
| `server/.env` | `JWT_EXPIRES_IN` | Token lifetime, default `1h` (also `15m`, `10s` or a number of seconds) |
| `server/.env` | `SEED_PASSWORD` | Password of the three accounts made by `npm run seed` |
| `server/.env` | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The administrator made by `npm run seed-admin` |
| `client/.env` | `VITE_API_URL` | Base URL of the API |

Both `.env` files are ignored by git; only the `.env.example` files are committed.

## File organization

```
├─ compose.yaml                 MongoDB 8, port 27017 on 127.0.0.1, named volume
├─ server/
│   ├─ server.js                the app: middleware in order, all routes, 404, error handler, start-up
│   ├─ config.js                PORT, CLIENT_ORIGIN, JWT_SECRET, JWT_EXPIRES_IN + the secret check
│   ├─ db.js                    connect / disconnect (Mongoose)
│   ├─ errors.js                database error -> 400 / 409, body check, pick()
│   ├─ models/
│   │   ├─ User.js              email (unique, lower case), passwordHash (select: false), role
│   │   ├─ Book.js              + owner (ref User), unique index owner + title + author
│   │   ├─ Author.js            unchanged
│   │   └─ toJSON.js            shared transform: _id -> id, removes __v and passwordHash
│   ├─ middleware/
│   │   ├─ auth.js              requireAuth, requireRole, the common 401 answer
│   │   ├─ logger.js            one line per request (method, path, status, ms)
│   │   └─ validateId.js        :id must be an ObjectId -> otherwise 400
│   ├─ handlers/                plain modules with the route functions (no express.Router)
│   │   ├─ auth.js              register, login, me (bcrypt, jsonwebtoken)
│   │   ├─ books.js             every query includes the owner
│   │   ├─ authors.js
│   │   └─ stats.js             $match on the owner, then $group
│   ├─ seed.js                  npm run seed
│   ├─ seed-admin.js            npm run seed-admin
│   └─ .env.example
├─ client/
│   ├─ .env.example
│   └─ src/
│       ├─ main.jsx             BrowserRouter > AuthProvider > App
│       ├─ App.jsx              routes: /login, / (protected), * -> /
│       ├─ AuthContext.jsx      AuthProvider + useAuth: user, token, login, register, logout
│       ├─ ProtectedRoute.jsx   no session -> /login (remembers the page)
│       ├─ api/
│       │   ├─ request.js       the only fetch(): Bearer header, 401 handler, errors
│       │   ├─ auth.js          login, register, getMe
│       │   ├─ books.js
│       │   └─ authors.js
│       ├─ pages/
│       │   ├─ LoginPage.jsx    log in / create account (one form, two modes)
│       │   └─ BooksPage.jsx    the Reading List of Assignment 10 + user bar
│       └─ components/          BookList, BookItem, BookForm, Controls, Pager, StatsPanel,
│                               AuthorsPanel (admin-only buttons), UserBar, ErrorMessage
└─ README.md
```

In Assignment 10 the routes were in `express.Router` modules. Router has not been covered
yet, so the route functions are now exported from plain modules in `server/handlers/` and
every route is registered in `server.js`, where the whole order can be read in one place.

## Middleware order

Registered in `server.js` in this order, each for one reason:

1. **`cors(...)`** - first, so the browser's preflight `OPTIONS` request (which never carries
   the token) is answered before anything could refuse it. Only `CLIENT_ORIGIN` is allowed,
   and `Authorization` is in the allowed request headers.
2. **`express.json()`** - before every route that reads `req.body`.
3. **`logger`** - logs method, path, status and time when the response is finished; it never
   logs bodies or headers, so no password or token reaches the log.
4. **Public routes** - `POST /api/auth/register` and `POST /api/auth/login`, registered
   before the protection, because a visitor has no token yet.
5. **`requireAuth` on path prefixes** - `app.use('/api/books', requireAuth)` and the same for
   `/api/authors`, `/api/stats`, `/api/me`, `/api/crash`. A route added later under one of
   these prefixes is protected automatically.
6. **Protected routes** - with route-level middleware where needed:
   `requireRole('admin')` before PATCH/DELETE of an author (403 for a normal user), and
   `validateId` before every `:id` route (400 for a malformed id, before any query).
7. **404 fallback for `/api`** - any unknown `/api` path gets JSON `{ "error": "Not found" }`
   (after `requireAuth` for the protected prefixes, so an unknown path there needs a token too).
8. **Error middleware (four parameters)** - malformed JSON -> 400 JSON; everything else -> 500
   JSON `{ "error": "Something went wrong" }`, including a database error while
   `requireAuth` loads the user.

## The API

| Method and path | Who | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | anyone | 201 user (no hash) | 400, 409 |
| `POST /api/auth/login` | anyone | 200 `{ token, user }` | 400, 401 |
| `GET /api/me` | signed in | 200 user | 401 |
| `GET /api/books` (+ the query options of Assignment 10) | signed in, own books | 200 + `X-Total-Count` | 400, 401 |
| `GET /api/books/:id` | owner | 200 | 400, 401, 404 |
| `POST /api/books` | signed in (owner = token user) | 201 + `Location` | 400, 401, 409 |
| `PUT` / `PATCH /api/books/:id` | owner | 200 | 400, 401, 404, 409 |
| `DELETE /api/books/:id` | owner | 204 | 400, 401, 404 |
| `GET /api/stats` | signed in, own books | 200 | 401 |
| `GET /api/authors`, `GET /api/authors/:id` | signed in | 200 | 400, 401, 404 |
| `POST /api/authors` | signed in | 201 | 400, 401, 409 |
| `PATCH /api/authors/:id` | admin | 200 | 400, 401, 403, 404, 409 |
| `DELETE /api/authors/:id` | admin | 204 | 401, 403, 404, 409 (author still has books) |

**Rules that make the difference between 401, 403 and 404:**

- **401** - no token, a malformed, tampered or expired token, or a token whose user was
  deleted. Always the same body `{ "error": "Authentication required" }` and the header
  `WWW-Authenticate: Bearer realm="reading-list"`. A failed login is also 401
  (`Invalid email or password`) with the same header.
- **403** - the token is fine, but the role is not allowed: a normal user changing or
  deleting an author.
- **404** - a book that does not exist **or belongs to another user**. Every book query
  is `{ _id, owner: req.user._id }`, so both cases are the same "not found".

**Users and tokens:**

- `User`: `email` (required, trimmed, lower case, email format, unique), `passwordHash`
  (required, `select: false`), `role` (`user` / `admin`, default `user`), timestamps.
  There is no password field anywhere; the shared `toJSON` transform also deletes
  `passwordHash`, so even a document loaded with `+passwordHash` is sent without it.
- Registration reads only `email` and `password`; a `role` in the body is ignored. The
  password must be 8+ characters and at most 72 bytes, and is hashed with bcrypt, cost 12.
  A duplicate email is the unique index's error 11000 -> 409 (no search before the insert).
- The token is signed with HS256; its payload is only `sub` (user id) and `role` (plus `iat`
  and `exp`). It expires after `JWT_EXPIRES_IN` (1 hour). `jwt.verify` is called with
  `algorithms: ['HS256']`.
- `Book.owner` is set from `req.user._id` on create; `owner` is not in the list of fields
  read from a body, so PUT and PATCH cannot change it. The unique index is now
  `{ owner, title, author }` (case-insensitive collation), so Alice and Bob can both have
  "The Hobbit", but nobody can have it twice. The server calls `syncIndexes()` at start-up,
  which also dropped the old `title_author_unique` index of Assignment 10.
- Deleting an author is checked against the books of **all** users (still 409 if any book
  uses the author); this is the only book query without an owner, on purpose.

## The client

- `api/request.js` keeps the current token in a module variable (`setAuthToken`) and adds
  `Authorization: Bearer ...` to every request. If the API answers 401 to a request that
  **carried** a token, it calls the handler registered with `setUnauthorizedHandler`.
  A failed login (no token sent) is just an error shown in the form. Components still never
  call `fetch`.
- `AuthContext.jsx` (`AuthProvider`, `useAuth`) provides `user`, `token`, `login`,
  `register`, `logout`. The session `{ token, user }` is saved in `localStorage`; the
  `useState` initializer reads it and calls `setAuthToken` during the first render, before
  any page's effect sends its first request. After a reload it also asks `GET /api/me`, so a
  changed role or an expired token is noticed at once.
- The unauthorized handler logs out with the message *"Your session has expired. Please log
  in again."*; without a token, `ProtectedRoute` sends the user to `/login`, which shows the
  message.
- `ProtectedRoute` redirects to `/login` with `state.from` = the page that was asked for;
  after a successful login the login page navigates back there.
- `LoginPage` has two modes (log in / create account), shows the server's message
  (`Invalid email or password`, `An account with this email already exists`, the 400
  details) and disables the button while the request runs. Registration logs in right after.
- The books page shows *Signed in as email + role* and a **Log out** button. Only an admin
  sees **Edit** and **Delete** next to the authors; a normal user sees a short note instead.
  If a 403 comes back anyway, the server's message is shown in the authors panel.
- Nothing changes on screen before the server confirms it (the list is reloaded or the
  saved object from the server replaces the old one), all state updates create new
  objects/arrays, and user text is only rendered as text (no `dangerouslySetInnerHTML`).
