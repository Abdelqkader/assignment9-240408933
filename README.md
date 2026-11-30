# Assignment 10 - Reading List with MongoDB (Express + Mongoose + React)

The Reading List from Assignment 9, now with a real database. The books moved from server
memory into **MongoDB** (run locally with **Docker Compose**) and are handled with
**Mongoose**. There is a second collection, **authors**: every book references one author,
and the API returns the author populated as `{ "id", "name" }`. Books also have embedded
**tags**. The React client got an author select, an authors panel, tag display and filters,
and page controls that use the `X-Total-Count` header.

Student: Abdulkader Almslem - 240408933

This repository continues Assignment 9: the last commit of Assignment 9 is tagged
`assignment9-final`, and every commit after that tag belongs to this assignment.

## How to run

You need Node.js (current LTS, I used v24), npm and Docker (I used Docker through
**Colima** on macOS: `brew install colima docker docker-compose`, then `colima start`).
I did **not** use Atlas; everything runs locally.

```bash
git clone https://github.com/Abdelqkader/assignment9-240408933.git
cd assignment9-240408933
```

**1. Database (MongoDB 8 in Docker, port 27017 on this computer only):**

```bash
docker compose up -d          # start (first time it downloads mongo:8)
docker compose ps             # check that it is running
docker compose logs -f mongo  # read the MongoDB logs (Ctrl+C to stop following)
docker compose down           # stop (data is kept in the named volume)
```

**2. Server (port 3000):**

```bash
cd server
npm install
cp .env.example .env
npm run seed     # empties both collections, inserts 7 authors and 9 books
npm start        # node --env-file=.env server.js
# or: npm run dev   (node --env-file=.env --watch server.js)
```

The server connects to MongoDB **before** it starts listening, and waits until the indexes
are built (`Model.init()`). If the database is not running it stops after about 3 seconds:

```console
$ npm start
Could not connect to MongoDB: connect ECONNREFUSED 127.0.0.1:27017
Is the database running? Try "docker compose up -d" in the project root.
$ echo $?
1
```

**3. Client (port 5173), in a second terminal:**

```bash
cd client
npm install
cp .env.example .env
npm run dev
```

Then open http://localhost:5173.

### Environment variables

| File | Variable | Default | Meaning |
| --- | --- | --- | --- |
| `server/.env` | `PORT` | `3000` | Port of the API |
| `server/.env` | `CLIENT_ORIGIN` | `http://localhost:5173` | The only origin allowed by CORS |
| `server/.env` | `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |
| `server/.env` | `DEBUG_MONGOOSE` | (off) | `true` prints every query Mongoose sends |
| `client/.env` | `VITE_API_URL` | `http://localhost:3000` | Base URL of the API |

Both `.env.example` files are committed with placeholder values; the real `.env` files are
in `.gitignore`. The npm scripts load the file with Node's `--env-file=.env` option, so no
dotenv package is needed.

## File organization

```
assignment9-240408933/
├─ compose.yaml              MongoDB service: mongo:8, 127.0.0.1:27017, named volume
├─ server/
│  ├─ server.js              Express app: CORS, JSON body, routers, 404, error middleware, start
│  ├─ db.js                  connectToDatabase() / disconnectFromDatabase(), debug option
│  ├─ errors.js              handleDbError() (DB error -> 400/409), checkId, checkBody, pick
│  ├─ seed.js                npm run seed
│  ├─ models/
│  │  ├─ toJSON.js           the one toJSON transform used by both schemas
│  │  ├─ Author.js           Author schema + model
│  │  └─ Book.js             Book schema + model, unique title+author index
│  ├─ routes/
│  │  ├─ authors.js          /api/authors
│  │  ├─ books.js            /api/books (query options, paging, CRUD)
│  │  └─ stats.js            /api/stats (aggregation pipeline)
│  ├─ .env.example
│  └─ package.json
├─ client/
│  ├─ src/
│  │  ├─ api/request.js      the one fetch helper (ApiError with details, X-Total-Count)
│  │  ├─ api/books.js        book + stats requests
│  │  ├─ api/authors.js      author requests
│  │  ├─ components/         Controls, BookList, BookItem, BookForm, AuthorsPanel,
│  │  │                      Pager, StatsPanel, ErrorMessage, genres.js
│  │  ├─ App.jsx             state, effects (with AbortController) and handlers
│  │  └─ main.jsx
│  ├─ .env.example
│  └─ package.json
└─ README.md
```

`booksStore.js` and `validate.js` from Assignment 9 were deleted in their own commit: the
rules now live in the Mongoose schemas and the checks are in the routes.

## The data

**Author**: `name` (string, trimmed, 1-100, required, **unique index**), `born` (optional
integer, 1000 to the current year), `createdAt`, `updatedAt`.

**Book**: `title` (string, trimmed, 1-100, required), `author` (ObjectId referencing an
Author, required), `year` (integer, 1000 to the current year, required), `genre` (enum,
default `other`), `read` (default `false`), `rating` (integer 1-5 or `null`, default `null`,
**only allowed when `read` is true** - a custom validator), `tags` (embedded array of
strings, trimmed, lower case, 1-20 characters each, **at most 5** - a custom validator),
`createdAt`, `updatedAt`.

A **unique compound index** on `{ title, author }` with the collation
`{ locale: 'en', strength: 2 }` makes "The Hobbit" and "THE HOBBIT" by the same author a
duplicate. Both schemas use `strict` mode (unknown fields are dropped), `timestamps`, and the
same `toJSON` transform, which turns `_id` into a string `id` and removes `_id` and `__v`.

## The API

| Method and path | Success | Errors |
| --- | --- | --- |
| `GET /api/authors` (sorted by name) | 200 | - |
| `GET /api/authors/:id` | 200 | 400, 404 |
| `POST /api/authors` | 201 + `Location` | 400, 409 |
| `PATCH /api/authors/:id` | 200 | 400, 404, 409 |
| `DELETE /api/authors/:id` (only without books) | 204 | 400, 404, 409 |
| `GET /api/books` (query options below) | 200 + `X-Total-Count` | 400 |
| `GET /api/books/:id` | 200 | 400, 404 |
| `POST /api/books` | 201 + `Location` | 400, 409 |
| `PUT /api/books/:id` (complete body) | 200 | 400, 404, 409 |
| `PATCH /api/books/:id` (only the fields sent) | 200 | 400, 404, 409 |
| `DELETE /api/books/:id` | 204 | 400, 404 |
| `GET /api/stats` | 200 | - |

PUT and PATCH use **find → change → `save()`**, so Mongoose validates the whole book. For
PUT, optional fields that are left out go back to their defaults (`genre: other`,
`read: false`, `rating: null`, `tags: []`). The `id` in a request body is ignored.

### Query options of `GET /api/books`

| Parameter | Meaning |
| --- | --- |
| `genre` | one of the six genres |
| `read` | `true` or `false` |
| `author` | an author id |
| `tag` | books that have this tag |
| `q` | case-insensitive text in the title (special characters are escaped before building the regular expression) |
| `sort` | `title`, `year`, `rating` or `createdAt` (default `createdAt`) |
| `order` | `asc` (default) or `desc` |
| `limit`, `page` | page size 1-50 (default 10) and page number (default 1) |

Parameters can be combined. An invalid value or a repeated parameter is a 400. The body is
always an array; the total number of matching books is in the `X-Total-Count` header. The
page query and the count run at the same time with `Promise.all`.

**Books without a rating when sorting by rating:** MongoDB orders `null` before every
number. So with `order=asc` the unrated books come **first**, and with `order=desc` they
come **last**. I kept the database's order (instead of sorting in JavaScript) because paging
has to be done by the database: `skip`/`limit` only make sense if the database also does the
sorting. `_id` is used as a second sort key so books with the same value keep a stable order
between pages.

### Errors

Every error is JSON: `{ "error": "message" }`, and a validation failure also has
`"details": [ ... ]` with one message per failing field. One helper, `handleDbError` in
`server/errors.js`, is used by every route that writes:

- `ValidationError` → **400** with `details`
- `CastError` → **400**
- duplicate key (code `11000`, from the unique index) → **409**
- anything else is thrown again → the error middleware logs it and answers **500**
  `{ "error": "Something went wrong" }`

A malformed `:id` is a 400 (checked with `mongoose.isObjectIdOrHexString`), a well-formed id
that matches nothing is a 404. An unknown path under `/api` is a 404 `{ "error": "Not found" }`,
and broken JSON in a body is a 400 JSON answer.

