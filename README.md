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
## Testing evidence (curl)

All requests were made with the seeded data (`npm run seed`). `$ALICE`, `$BOB` and `$ADMIN` are tokens from `POST /api/auth/login`. The `Connection`, `Keep-Alive`, `ETag` and `X-Powered-By` lines are left out to keep the output short. The server log for all of these requests has one line per request and contains no password, hash or token.

### 1. 201 - register (the email is stored in lower case, no hash in the answer)

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"Zeynep@Example.com","password":"zeynep-pass-1"}' http://localhost:3000/api/auth/register

HTTP/1.1 201 Created
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Location: /api/me
Content-Type: application/json; charset=utf-8
Content-Length: 154
Date: Sun, 06 Dec 2026 05:02:22 GMT

{"email":"zeynep@example.com","role":"user","createdAt":"2026-12-06T05:02:22.756Z","updatedAt":"2026-12-06T05:02:22.756Z","id":"6b14ec5e1e998c2415d46989"}
```

### 2. 201 - register with an extra `"role": "admin"`: the account is still a normal `user`

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"mallory@example.com","password":"mallory-pass-1","role":"admin"}' http://localhost:3000/api/auth/register

HTTP/1.1 201 Created
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Location: /api/me
Content-Type: application/json; charset=utf-8
Content-Length: 155
Date: Sun, 06 Dec 2026 05:02:22 GMT

{"email":"mallory@example.com","role":"user","createdAt":"2026-12-06T05:02:22.961Z","updatedAt":"2026-12-06T05:02:22.961Z","id":"6b14ec5e1e998c2415d4698a"}
```

### 3. 409 - the same email again (error 11000 from the unique index)

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"zeynep@example.com","password":"another-pass-2"}' http://localhost:3000/api/auth/register

HTTP/1.1 409 Conflict
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 53
Date: Sun, 06 Dec 2026 05:02:23 GMT

{"error":"An account with this email already exists"}
```

### 4. 400 - a password that is too short

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"not-an-email","password":"short"}' http://localhost:3000/api/auth/register

HTTP/1.1 400 Bad Request
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 55
Date: Sun, 06 Dec 2026 05:02:23 GMT

{"error":"password must be at least 8 characters long"}
```

### 5. 400 - an invalid email (the schema's `match` rule)

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"not-an-email","password":"long-enough-1"}' http://localhost:3000/api/auth/register

HTTP/1.1 400 Bad Request
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 79
Date: Sun, 06 Dec 2026 05:02:23 GMT

{"error":"Validation failed","details":["email must be a valid email address"]}
```

### 6. 200 - login (the email is compared case-insensitively: `ALICE@example.com` works)

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"ALICE@example.com","password":"reading-list-2026"}' http://localhost:3000/api/auth/login

HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 364
Date: Sun, 06 Dec 2026 05:02:23 GMT

{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoidXNlciIsImlhdCI6MTc5NjUzMzM0MywiZXhwIjoxNzk2NTM2OTQzLCJzdWIiOiI2YjE0ZWM1YjBjMjQyNjNkNjQxOWRmZjAifQ.PNqfGni-mL-y_4hMvA8gT34ERtstP6h24fZWb9FljGI","user":{"email":"alice@example.com","role":"user","createdAt":"2026-12-06T05:02:19.489Z","updatedAt":"2026-12-06T05:02:19.489Z","id":"6b14ec5b0c24263d6419dff0"}}
```

### 7. 401 - wrong password

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"alice@example.com","password":"wrong-password"}' http://localhost:3000/api/auth/login

HTTP/1.1 401 Unauthorized
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
WWW-Authenticate: Bearer realm="reading-list"
Content-Type: application/json; charset=utf-8
Content-Length: 37
Date: Sun, 06 Dec 2026 05:02:23 GMT

{"error":"Invalid email or password"}
```

### 8. 401 - unknown email: exactly the same answer as the wrong password above

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"nobody@example.com","password":"wrong-password"}' http://localhost:3000/api/auth/login

HTTP/1.1 401 Unauthorized
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
WWW-Authenticate: Bearer realm="reading-list"
Content-Type: application/json; charset=utf-8
Content-Length: 37
Date: Sun, 06 Dec 2026 05:02:23 GMT

{"error":"Invalid email or password"}
```

### 9. 400 - login without a password field

```console
$ curl --include -H 'Content-Type: application/json' -d '{"email":"alice@example.com"}' http://localhost:3000/api/auth/login

HTTP/1.1 400 Bad Request
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 63
Date: Sun, 06 Dec 2026 05:02:23 GMT

{"error":"email and password are required and must be strings"}
```

### 10. 200 - `GET /api/me` with Alice's token

```console
$ curl --include -H "Authorization: Bearer $ALICE" http://localhost:3000/api/me

HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 153
Date: Sun, 06 Dec 2026 05:02:24 GMT

{"email":"alice@example.com","role":"user","createdAt":"2026-12-06T05:02:19.489Z","updatedAt":"2026-12-06T05:02:19.489Z","id":"6b14ec5b0c24263d6419dff0"}
```

### 11. 401 - `GET /api/me` without a token

```console
$ curl --include http://localhost:3000/api/me

HTTP/1.1 401 Unauthorized
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
WWW-Authenticate: Bearer realm="reading-list"
Content-Type: application/json; charset=utf-8
Content-Length: 35
Date: Sun, 06 Dec 2026 05:02:24 GMT

{"error":"Authentication required"}
```

### 12. 401 - tampered token

```console
$ curl --include -H "Authorization: Bearer $TAMPERED" http://localhost:3000/api/me

HTTP/1.1 401 Unauthorized
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
WWW-Authenticate: Bearer realm="reading-list"
Content-Type: application/json; charset=utf-8
Content-Length: 35
Date: Sun, 06 Dec 2026 05:02:24 GMT

{"error":"Authentication required"}
```

How I made it: I took Bob's valid token, decoded the middle part (the payload) from base64url, changed `"role":"user"` to `"role":"admin"`, encoded it again and put the token back together with the **old signature**. `jwt.verify` computes the HMAC of the new header + payload with the secret, it does not match the signature, and it throws `JsonWebTokenError: invalid signature`.

### 13. 401 - expired token

```console
$ curl --include -H "Authorization: Bearer $EXPIRED" http://localhost:3000/api/me

HTTP/1.1 401 Unauthorized
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
WWW-Authenticate: Bearer realm="reading-list"
Content-Type: application/json; charset=utf-8
Content-Length: 35
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"error":"Authentication required"}
```

How I made it: a token signed with the real secret but with `expiresIn: 1` (one second), used two seconds later:

```bash
node --env-file=.env --input-type=module -e 'import jwt from "jsonwebtoken"; console.log(jwt.sign({ role: "user" }, process.env.JWT_SECRET, { algorithm: "HS256", subject: "<alice id>", expiresIn: 1 }))'
```

`jwt.verify` throws `TokenExpiredError: jwt expired`. (Setting `JWT_EXPIRES_IN=10s` in `.env` and waiting works too.)

### 14. 200 - Bob reads his own book

```console
$ curl --include -H "Authorization: Bearer $BOB" http://localhost:3000/api/books/6b14ec5b0c24263d6419e000

HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 312
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"owner":"6b14ec5b0c24263d6419dff1","title":"The Hobbit","author":{"name":"J. R. R. Tolkien","id":"6b14ec5b0c24263d6419dff4"},"year":1937,"genre":"fantasy","read":false,"rating":null,"tags":["to-read"],"createdAt":"2026-12-06T05:02:19.495Z","updatedAt":"2026-12-06T05:02:19.495Z","id":"6b14ec5b0c24263d6419e000"}
```

### 15. 404 - Alice asks for Bob's book (the same id as above)

```console
$ curl --include -H "Authorization: Bearer $ALICE" http://localhost:3000/api/books/6b14ec5b0c24263d6419e000

HTTP/1.1 404 Not Found
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 51
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"error":"Book 6b14ec5b0c24263d6419e000 not found"}
```

### 16. 404 - Alice tries to delete Bob's book

```console
$ curl --include -X DELETE -H "Authorization: Bearer $ALICE" http://localhost:3000/api/books/6b14ec5b0c24263d6419e000

HTTP/1.1 404 Not Found
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 51
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"error":"Book 6b14ec5b0c24263d6419e000 not found"}
```

### 17. 201 - Alice creates a book with Bob's id as `owner` in the body: the owner is Alice

```console
$ curl --include -H "Authorization: Bearer $ALICE" -H 'Content-Type: application/json' -d '{"title":"Tiny Experiments","author":"6b14ec5b0c24263d6419dff8","year":2024,"genre":"non-fiction","owner":"6b14ec5b0c24263d6419dff1"}' http://localhost:3000/api/books

HTTP/1.1 201 Created
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Location: /api/books/6b14ec621e998c2415d4698d
Content-Type: application/json; charset=utf-8
Content-Length: 308
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"owner":"6b14ec5b0c24263d6419dff0","title":"Tiny Experiments","author":{"name":"James Clear","id":"6b14ec5b0c24263d6419dff8"},"year":2024,"genre":"non-fiction","read":false,"rating":null,"tags":[],"createdAt":"2026-12-06T05:02:26.860Z","updatedAt":"2026-12-06T05:02:26.860Z","id":"6b14ec621e998c2415d4698d"}
```

### 18. 409 - the same title + author twice for the same user (Bob has "The Hobbit" too, which is fine)

```console
$ curl --include -H "Authorization: Bearer $ALICE" -H 'Content-Type: application/json' -d '{"title":"the hobbit","author":"6b14ec5b0c24263d6419dff4","year":1937}' http://localhost:3000/api/books

HTTP/1.1 409 Conflict
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 89
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"error":"Duplicate value: another document already has the same owner + title + author"}
```

### 19. 403 - a normal user deletes an author

```console
$ curl --include -X DELETE -H "Authorization: Bearer $ALICE" http://localhost:3000/api/authors/6b14ec621e998c2415d4698f

HTTP/1.1 403 Forbidden
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 43
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"error":"Only admin accounts may do this"}
```

### 20. 204 - the administrator deletes the same author

```console
$ curl --include -X DELETE -H "Authorization: Bearer $ADMIN" http://localhost:3000/api/authors/6b14ec621e998c2415d4698f

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Date: Sun, 06 Dec 2026 05:02:26 GMT

```

### 21. 409 - the administrator deletes an author who still has books

```console
$ curl --include -X DELETE -H "Authorization: Bearer $ADMIN" http://localhost:3000/api/authors/6b14ec5b0c24263d6419dff8

HTTP/1.1 409 Conflict
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 120
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"error":"Cannot delete \"James Clear\": the author still has 2 book(s). Those books must be deleted or changed first."}
```

An administrator may delete authors, but the integrity rule from Assignment 10 still applies: James Clear is used by Bob's "Atomic Habits" and Alice's new book, so the answer is 409, counting the books of all users.

### 22. 200 - `GET /api/stats` for Alice

```console
$ curl --include -H "Authorization: Bearer $ALICE" http://localhost:3000/api/stats

HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 127
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"total":7,"read":4,"unread":3,"averageRating":4.5,"byGenre":{"fantasy":2,"fiction":2,"history":1,"non-fiction":1,"science":1}}
```

### 23. 200 - `GET /api/stats` for Bob: different numbers, only his own books

```console
$ curl --include -H "Authorization: Bearer $BOB" http://localhost:3000/api/stats

HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Type: application/json; charset=utf-8
Content-Length: 113
Date: Sun, 06 Dec 2026 05:02:26 GMT

{"total":6,"read":2,"unread":4,"averageRating":4,"byGenre":{"fantasy":3,"history":1,"non-fiction":1,"science":1}}
```

### 24. 204 - the preflight for a request with an `Authorization` header (see also the next part)

```console
$ curl --include -X OPTIONS -H 'Origin: http://localhost:5173' -H 'Access-Control-Request-Method: GET' -H 'Access-Control-Request-Headers: authorization' http://localhost:3000/api/books

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: Content-Type,Authorization
Access-Control-Expose-Headers: Location,X-Total-Count,WWW-Authenticate
Content-Length: 0
Date: Sun, 06 Dec 2026 05:02:26 GMT

```
## mongosh evidence

Run inside the container (`docker compose exec mongo mongosh readinglist`):

### `db.users.findOne()`

```console
readinglist> db.users.findOne({ email: "alice@example.com" })
{
  _id: ObjectId('6b14ec5b0c24263d6419dff0'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$7Uj5/sEKjtJHM4CPzXLTa.embkkQ2kSLizQmThpu6sfUNohxgXn0y',
  role: 'user',
  createdAt: ISODate('2026-12-06T05:02:19.489Z'),
  updatedAt: ISODate('2026-12-06T05:02:19.489Z'),
  __v: 0
}
```

What is stored: the email (already in lower case), the **bcrypt hash** and the role, plus
the timestamps. `$2b$` is the bcrypt version, `12$` the cost factor, then 22 characters of
random **salt** and 31 characters of the hash itself, all in one string. What is **not**
stored: the password. There is no field from which it could be read back; the hash can only
be used to check a password by hashing it again with the same salt. The API never returns
`passwordHash`: the field has `select: false` and the shared `toJSON` transform deletes it.

### `db.books.findOne()`

```console
readinglist> db.books.findOne({ title: "The Hobbit" })
{
  _id: ObjectId('6b14ec5b0c24263d6419e000'),
  owner: ObjectId('6b14ec5b0c24263d6419dff1'),
  title: 'The Hobbit',
  author: ObjectId('6b14ec5b0c24263d6419dff4'),
  year: 1937,
  genre: 'fantasy',
  read: false,
  rating: null,
  tags: [ 'to-read' ],
  createdAt: ISODate('2026-12-06T05:02:19.495Z'),
  updatedAt: ISODate('2026-12-06T05:02:19.495Z'),
  __v: 0
}
```

`owner` and `author` are both stored as **ObjectId references** (not as embedded documents,
not as names): `owner` is the `_id` of a document in `users`, `author` the `_id` of a
document in `authors`. The API turns `author` into `{ name, id }` with `populate`, and
leaves `owner` as an id string. This "The Hobbit" belongs to Bob; Alice has her own
"The Hobbit" with the same author, which the new index allows:

```console
readinglist> db.books.getIndexes().map(i => i.name)
[ '_id_', 'author_1', 'owner_title_author_unique' ]
```

## Preflight evidence (browser Network tab)

When the books page loads, the browser sends `GET http://localhost:3000/api/books?...` from
the origin `http://localhost:5173`. Because the request is cross-origin and carries the
non-simple header `Authorization`, the browser first sends a **preflight** request. In the
Network tab (with the filter "All") it is the `OPTIONS` row directly above each `GET`, with
type `preflight`:

- Request: `OPTIONS /api/books?sort=createdAt&order=asc&page=1&limit=5`, with the request
  headers `Origin: http://localhost:5173`, `Access-Control-Request-Method: GET` and
  `Access-Control-Request-Headers: authorization`. **No** `Authorization` header: a
  preflight never carries the token.
- Response: **`204 No Content`** with
  - `Access-Control-Allow-Origin: http://localhost:5173` - this origin may call the API,
  - `Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE` - these methods are allowed,
  - `Access-Control-Allow-Headers: Content-Type,Authorization` - the header that allowed the
    `Authorization` header to be sent,
  - `Vary: Origin`.

Only after that does the real `GET` go out, with `Authorization: Bearer eyJ...`, and gets
`200` with `X-Total-Count` (readable because it is in `Access-Control-Expose-Headers`).
The same preflight from curl (request 24 above) shows exactly these headers.
## Reasoning questions

**1. Order.** I moved `app.use(cors(...))` below the `requireAuth` lines, restarted the
server and reloaded the books page while logged in. The first requests that failed were
the **preflight `OPTIONS` requests** for `/api/books`, `/api/stats`, `/api/authors` and
`/api/me`: the server log shows `OPTIONS /api/books?... -> 401`, the Network tab shows the
real `GET`s as failed (`net::ERR_FAILED`, they were never sent), the console showed
`Failed to load resource: the server responded with a status of 401 (Unauthorized)` for each
preflight, and the page showed "Failed to fetch" (the `TypeError` that `fetch` throws for a
CORS failure). The 401 response had no `Access-Control-Allow-Origin` header, so the browser
treated the preflight as failed. A preflight never carries the `Authorization`
header, so `requireAuth` answered 401 before `cors` could add its headers, and the browser
therefore refused to send the real request at all.

**2. Hashing.** SHA-256 is built to be fast: on my laptop 100,000 SHA-256 hashes took about
51 ms, so an attacker with a stolen database can try billions of passwords per second on a
GPU. bcrypt is slow on purpose, has a random salt in every hash (two users with the same
password get different hashes, so no precomputed tables), and its cost can be raised when
computers get faster. Measured on my computer: cost 10 = **49 ms**, cost 12 = **195 ms**,
cost 14 = **777 ms** per hash; every +1 doubles the time. For an attacker, cost 14 means
16 times fewer guesses per second than cost 10; for my login route it means every login
takes almost a second of CPU, which also makes it easy to overload the server with many
login requests, so I kept 12.

**3. Tampering.** I changed `"role":"user"` to `"role":"admin"` in the payload of Bob's
token and kept the old signature (request 12). The server answered **401**:
`jwt.verify` recomputes the HMAC-SHA256 of the header and payload with the secret, the
result did not match the signature, and it threw `JsonWebTokenError: invalid signature`.
`jwt.decode` on the same token returns `{ role: 'admin', sub: '...', iat, exp }` without any
complaint, because it only base64-decodes the payload and **never checks the signature or
the expiry**. Anybody can write anything into a payload, so using `jwt.decode` for a
decision would let every user make themselves an administrator.

**4. Status codes.** **401**: `GET /api/me` without a token (request 11); 403 would be wrong
because we do not even know who is asking, and 404 would be wrong because the resource
exists. **403**: Alice (a normal user) deletes an author (request 19); she is known, so 401
would be wrong (logging in again does not help), and 404 would be wrong because the author
exists and every user can see it in the list anyway. **404**: Alice asks for Bob's book
(request 15); 403 would tell her that a book with this id exists and belongs to someone else,
and 401 would be wrong because her token is valid. Ownership is private, so "not found" is
the honest answer from her point of view.

**5. Login messages.** I sent a wrong password for `alice@example.com` and for
`nobody@example.com` six times each. Identical: status `401`, the body
`{"error":"Invalid email or password"}`, the `WWW-Authenticate` header and even the
`Content-Length`. The times were also the same: 0.196-0.206 s for Alice and 0.196-0.197 s
for the unknown email, because the unknown email is still compared against a dummy bcrypt
hash (cost 12). What can still leak: **registration** answers 409 for an existing email, so
anyone can test emails there; and small timing differences (the `findOne`, the database
cache) could be measured with many requests.

**6. Logout.** In the client I logged in as Alice, copied the token from `localStorage`,
clicked **Log out** (the session disappeared from `localStorage` and I was on `/login`), and
then sent `GET /api/me` with the old token: **200**, it still worked. The server is
stateless: it only checks the signature and `exp`, and logging out just deleted the token
in the browser. To really invalidate it the server needs state: a deny-list of token ids
(`jti`) until they expire, a `tokenVersion` on the user that is put in the token and raised
on logout, or very short-lived access tokens with refresh tokens that can be revoked.

**7. Token storage.** The client keeps `{ token, user }` in **`localStorage`**. Any
JavaScript running on the page can read it, so an **XSS** bug (or a malicious npm package in
the client) could steal the token and use it from anywhere until it expires. In an
**httpOnly cookie** JavaScript cannot read the token at all, so XSS cannot steal it (it could
still send requests while the page is open). But the browser then sends the cookie
automatically with every request, which brings **CSRF**: another site can make the user's
browser send a request with the cookie, so we would need `SameSite` cookies or CSRF tokens,
and cross-origin cookies also need `credentials: 'include'` and `Access-Control-Allow-Credentials`.
## Self-study notes

- **bcrypt and 72 bytes.** bcrypt (based on the Blowfish key schedule) uses at most 72
  bytes of the password as key; the rest is silently ignored, so two long passwords that
  differ only after byte 72 would have the same hash. The limit is in bytes, not characters:
  in UTF-8 `ş` is 2 bytes and an emoji 4. I check `Buffer.byteLength(password, 'utf8') > 72`
  and answer 400, instead of letting part of the password be ignored.
- **The same time for an unknown email.** At start-up the server makes one bcrypt hash of a
  random value (cost 12). When the email does not exist, login runs `bcrypt.compare` against
  that dummy hash, so both failures cost one bcrypt comparison (question 5).
- **A strong secret.** `crypto.randomBytes(48).toString('base64url')` gives 48 random bytes
  (384 bits) as 64 URL-safe characters. HS256 secrets should be at least as long as the hash
  output (32 bytes); a short or guessable secret can be brute-forced offline from one token.
  The server exits if `JWT_SECRET` is shorter than 32 characters.
- **`jwt.verify`.** I pass `{ algorithms: ['HS256'] }` so a token whose header says another
  algorithm (for example `none`) is refused. Errors: `TokenExpiredError` (with `expiredAt`)
  for an old `exp`, `NotBeforeError` for `nbf`, and `JsonWebTokenError` for everything else
  (bad signature, malformed token, wrong algorithm). The first two extend
  `JsonWebTokenError`, so `requireAuth` turns every `JsonWebTokenError` into the same 401;
  any other error goes to the error middleware.
- **`WWW-Authenticate`.** RFC 9110 says a 401 response must contain a `WWW-Authenticate`
  header that tells the client which authentication scheme to use. Mine says
  `Bearer realm="reading-list"` for every 401, including the failed login. A 403 does not
  need it, because new credentials would not help.
- **Expired tokens for tests.** `jwt.sign(payload, secret, { expiresIn: 1 })` and waiting two
  seconds, or `JWT_EXPIRES_IN=10s` in `.env` (request 13).
- **Refresh tokens (explained, not implemented).** The access token is short-lived (for
  example 5-15 minutes) and sent with every request. At login the server also gives a
  long-lived **refresh token**, stored on the server side (or its hash) and in an httpOnly
  cookie. When the access token expires, the client calls a refresh route that checks the
  refresh token and issues a new access token (and usually a new refresh token, "rotation").
  Logout or a stolen-token report deletes the refresh token on the server, so the user is
  really logged out within a few minutes.
- **Express 5 and async middleware.** `requireAuth` is an `async` function. If
  `User.findById` throws (for example the database is down), Express 5 passes the rejected
  promise to the error middleware, so the answer is a 500, not a 401.
- **`select: false` and `toJSON`.** `select: false` keeps `passwordHash` out of normal
  queries; login asks for it with `.select('+passwordHash')`. The `toJSON` transform deletes
  it as a second protection, because `User.create()` returns a document that still has the
  hash in memory.

## Challenges

- **No `express.Router`.** In Assignment 10 my routes were Router modules. I rewrote them
  as plain exported functions in `server/handlers/` and registered every route in
  `server.js`; it is longer, but the full middleware order is now in one file.
- **The old unique index.** My database still had the Assignment 10 index
  `title_author_unique` on `{ title, author }`. `Model.init()` only creates missing indexes
  and never removes old ones, so that index would have kept refusing "The Hobbit" for a
  second user. I use `syncIndexes()` at start-up and in the seed, which also drops indexes
  that are no longer in the schema (`getIndexes()` above shows only the new one).
- **Token before the first request.** React runs the effects of children before the
  effects of their parents, so if the AuthProvider set the token in a `useEffect`, the books
  page's first requests after a reload would go out without it. Reading `localStorage` in
  the `useState` initializer and calling `setAuthToken` there solves it, because the
  initializer runs during the first render, before any effect.
- **401 handler vs. a failed login.** A wrong password is also a 401, but it must not show
  "Your session has expired". `request.js` remembers whether the request carried a token
  and calls the handler only then.
- **Seeding twice logs everyone out.** `npm run seed` deletes the users, so tokens issued
  before it belong to users that no longer exist. `requireAuth` loads the user on every
  request, so those tokens get a 401 and the client goes back to the login page, which is
  the correct behaviour.
- **bcrypt on npm 11.** npm warned that it did not run bcrypt's install script, but bcrypt 6
  ships prebuilt binaries (`prebuilds/darwin-arm64`), so it worked without compiling.
  I did not need `bcryptjs`.
