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

## Testing evidence (curl)

All requests were sent to the running server right after `npm run seed`, in this order.
Ids are real ids from my database. Some noise headers (`Connection`, `Keep-Alive`, `ETag`,
`X-Powered-By`, CORS headers) are removed to keep it short.

### 1. 200 - list with three query parameters (`genre`, `sort`, `order`) and `limit`; see `X-Total-Count`
```console
$ curl --include 'http://localhost:3000/api/books?genre=fantasy&sort=year&order=desc&limit=2'
HTTP/1.1 200 OK
X-Total-Count: 3
Content-Type: application/json; charset=utf-8
Content-Length: 617
Date: Mon, 30 Nov 2026 13:02:45 GMT

[{"title":"Harry Potter and the Philosopher's Stone","author":{"name":"J. K. Rowling","id":"6b0d73f2d74e12e46040a938"},"year":1997,"genre":"fantasy","read":true,"rating":null,"tags":["magic","series"],"createdAt":"2026-11-30T13:02:42.938Z","updatedAt":"2026-11-30T13:02:42.938Z","id":"6b0d73f2d74e12e46040a941"},{"title":"The Fellowship of the Ring","author":{"name":"J. R. R. Tolkien","id":"6b0d73f2d74e12e46040a935"},"year":1954,"genre":"fantasy","read":false,"rating":null,"tags":["adventure","series"],"createdAt":"2026-11-30T13:02:42.938Z","updatedAt":"2026-11-30T13:02:42.938Z","id":"6b0d73f2d74e12e46040a93d"}]

```

### 2. 200 - one book, the author is populated as `{ name, id }`
```console
$ curl --include http://localhost:3000/api/books/6b0d73f2d74e12e46040a93c
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Content-Length: 285
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"title":"The Hobbit","author":{"name":"J. R. R. Tolkien","id":"6b0d73f2d74e12e46040a935"},"year":1937,"genre":"fantasy","read":true,"rating":4,"tags":["adventure","dragons"],"createdAt":"2026-11-30T13:02:42.938Z","updatedAt":"2026-11-30T13:02:42.938Z","id":"6b0d73f2d74e12e46040a93c"}

```

### 3. 200 - statistics before a change
```console
$ curl --include http://localhost:3000/api/stats
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Content-Length: 127
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"total":9,"read":5,"unread":4,"averageRating":4.5,"byGenre":{"fantasy":3,"fiction":2,"history":2,"non-fiction":1,"science":1}}

```

### 4. 201 - create a book (see the `Location` header; tags were trimmed and lower-cased)
```console
$ curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"The Silmarillion","author":"6b0d73f2d74e12e46040a935","year":1977,"genre":"fantasy","read":true,"rating":3,"tags":[" Middle-Earth ","Myths"]}'
HTTP/1.1 201 Created
Location: /api/books/6b0d73f5f442d226f219b8db
Content-Type: application/json; charset=utf-8
Content-Length: 292
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"title":"The Silmarillion","author":{"name":"J. R. R. Tolkien","id":"6b0d73f2d74e12e46040a935"},"year":1977,"genre":"fantasy","read":true,"rating":3,"tags":["middle-earth","myths"],"createdAt":"2026-11-30T13:02:45.053Z","updatedAt":"2026-11-30T13:02:45.053Z","id":"6b0d73f5f442d226f219b8db"}

```

### 5. 200 - statistics after the change (total 10, read 6, fantasy 4, new average)
```console
$ curl --include http://localhost:3000/api/stats
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Content-Length: 128
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"total":10,"read":6,"unread":4,"averageRating":4.2,"byGenre":{"fantasy":4,"fiction":2,"history":2,"non-fiction":1,"science":1}}

```

### 6. 400 - invalid body: every failing field is listed in `details`
```console
$ curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"  ","author":"6b0d73f2d74e12e46040a935","year":2999,"genre":"poetry","tags":["a","b","c","d","e","f"]}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 222
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Validation failed","details":["title is required","year must be between 1000 and the current year","genre must be one of: fiction, non-fiction, science, history, fantasy, other","a book can have at most 5 tags"]}

```

### 7. 400 - a rating for a book that is not read
```console
$ curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"Unfinished Tales","author":"6b0d73f2d74e12e46040a935","year":1980,"read":false,"rating":4}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 84
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Validation failed","details":["rating is allowed only when read is true"]}

```

### 8. 400 - PATCH with only `{"read":false}` on a rated book (the rating rule still runs)
```console
$ curl --include -X PATCH http://localhost:3000/api/books/6b0d73f2d74e12e46040a93c -H 'Content-Type: application/json' -d '{"read":false}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 84
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Validation failed","details":["rating is allowed only when read is true"]}

```

### 9. 400 - malformed id
```console
$ curl --include http://localhost:3000/api/books/123
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 57
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Book id must be a valid ObjectId, got \"123\""}

```

### 10. 404 - well-formed id that matches nothing
```console
$ curl --include http://localhost:3000/api/books/6b0d000000000000000000aa
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8
Content-Length: 51
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Book 6b0d000000000000000000aa not found"}

```

### 11. 400 - author id that does not exist
```console
$ curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"Ghost Book","author":"6b0d000000000000000000aa","year":2000}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 58
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"author 6b0d000000000000000000aa does not exist"}

```

### 12. 409 - duplicate book (same author, title in a different case; comes from the unique index)
```console
$ curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"THE HOBBIT","author":"6b0d73f2d74e12e46040a935","year":1937}'
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8
Content-Length: 81
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Duplicate value: another document already has the same title + author"}

```

### 13. 409 - delete an author who still has books
```console
$ curl --include -X DELETE http://localhost:3000/api/authors/6b0d73f2d74e12e46040a935
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8
Content-Length: 115
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Cannot delete \"J. R. R. Tolkien\": the author still has 3 book(s). Delete or change those books first."}

```

### 14. 204 - delete a book (no body)
```console
$ curl --include -X DELETE http://localhost:3000/api/books/6b0d73f5f442d226f219b8db
HTTP/1.1 204 No Content
Date: Mon, 30 Nov 2026 13:02:45 GMT


```

### 15. 404 - the same delete repeated
```console
$ curl --include -X DELETE http://localhost:3000/api/books/6b0d73f5f442d226f219b8db
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8
Content-Length: 51
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Book 6b0d73f5f442d226f219b8db not found"}

```

### 16. 200 - filter by author and tag, sorted by rating (descending)
```console
$ curl --include 'http://localhost:3000/api/books?author=6b0d73f2d74e12e46040a935&tag=adventure&sort=rating&order=desc'
HTTP/1.1 200 OK
X-Total-Count: 2
Content-Type: application/json; charset=utf-8
Content-Length: 592
Date: Mon, 30 Nov 2026 13:02:45 GMT

[{"title":"The Hobbit","author":{"name":"J. R. R. Tolkien","id":"6b0d73f2d74e12e46040a935"},"year":1937,"genre":"fantasy","read":true,"rating":4,"tags":["adventure","dragons"],"createdAt":"2026-11-30T13:02:42.938Z","updatedAt":"2026-11-30T13:02:42.938Z","id":"6b0d73f2d74e12e46040a93c"},{"title":"The Fellowship of the Ring","author":{"name":"J. R. R. Tolkien","id":"6b0d73f2d74e12e46040a935"},"year":1954,"genre":"fantasy","read":false,"rating":null,"tags":["adventure","series"],"createdAt":"2026-11-30T13:02:42.938Z","updatedAt":"2026-11-30T13:02:42.938Z","id":"6b0d73f2d74e12e46040a93d"}]

```

### 17. 400 - repeated query parameter
```console
$ curl --include 'http://localhost:3000/api/books?genre=fiction&genre=history'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 61
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Query parameter \"genre\" must be given only once"}

```

### 18. 400 - malformed JSON (a JSON error, not the HTML page of Express)
```console
$ curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title": '
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 42
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Malformed JSON in request body"}

```

### 19. 201 - create an author
```console
$ curl --include -X POST http://localhost:3000/api/authors -H 'Content-Type: application/json' -d '{"name":"Ursula K. Le Guin","born":1929}'
HTTP/1.1 201 Created
Location: /api/authors/6b0d73f5f442d226f219b8df
Content-Type: application/json; charset=utf-8
Content-Length: 150
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"name":"Ursula K. Le Guin","born":1929,"createdAt":"2026-11-30T13:02:45.199Z","updatedAt":"2026-11-30T13:02:45.199Z","id":"6b0d73f5f442d226f219b8df"}

```

### 20. 409 - an author with the same name (unique index on `name`)
```console
$ curl --include -X POST http://localhost:3000/api/authors -H 'Content-Type: application/json' -d '{"name":"Ursula K. Le Guin"}'
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8
Content-Length: 71
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Duplicate value: another document already has the same name"}

```

### 21. 404 - unknown path under /api
```console
$ curl --include http://localhost:3000/api/nothing
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8
Content-Length: 21
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Not found"}

```

### 22. 500 - the error middleware (`/api/crash` throws inside an async handler)
```console
$ curl --include http://localhost:3000/api/crash
HTTP/1.1 500 Internal Server Error
Content-Type: application/json; charset=utf-8
Content-Length: 32
Date: Mon, 30 Nov 2026 13:02:45 GMT

{"error":"Something went wrong"}

```

## mongosh evidence

Run inside the container with `docker compose exec mongo mongosh readinglist`.

### `db.books.findOne()`

```console
readinglist> db.books.findOne()
{
  _id: ObjectId('6b0d7c9d18de4acb0acadbd5'),
  title: 'The Little Prince',
  author: ObjectId('6b0d7c9d18de4acb0acadbce'),
  year: 1943,
  genre: 'fiction',
  read: true,
  rating: 5,
  tags: [
    'classic',
    'short'
  ],
  createdAt: ISODate('2026-11-30T13:39:41.312Z'),
  updatedAt: ISODate('2026-11-30T13:39:41.312Z'),
  __v: 0
}
```

The `author` field is stored as an `ObjectId` (only the reference, not the name). The API replaces it with `{ id, name }` using `populate`. `tags` is a normal array inside the book document (embedded). `_id` and `__v` are in the database, but the toJSON transform hides them in the API. `createdAt`/`updatedAt` come from `timestamps`.

### `db.authors.findOne()`

```console
readinglist> db.authors.findOne()
{
  _id: ObjectId('6b0d7c9d18de4acb0acadbcf'),
  name: 'J. R. R. Tolkien',
  born: 1892,
  createdAt: ISODate('2026-11-30T13:39:41.307Z'),
  updatedAt: ISODate('2026-11-30T13:39:41.307Z'),
  __v: 0
}
```

The author document has no list of books: the relationship is stored only on the book side, so "the books of an author" is the query `db.books.find({ author: <id> })`.

### `db.books.getIndexes()`

```console
readinglist> db.books.getIndexes()
[
  {
    v: 2,
    key: {
      _id: 1
    },
    name: '_id_'
  },
  {
    v: 2,
    key: {
      title: 1,
      author: 1
    },
    name: 'title_author_unique',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  },
  {
    v: 2,
    key: {
      author: 1
    },
    name: 'author_1'
  }
]
```

Besides the default `_id_` index there is my unique index `title_author_unique` on `{ title: 1, author: 1 }` with `unique: true` and the collation with `strength: 2` (case-insensitive). `author_1` is a normal index that makes "books of this author" fast (used by the author filter and by the 409 check when deleting an author).

## Reasoning questions

**1. Persistence.** I restarted the server first: all books and authors were still there,
because the data is in MongoDB and not in the Node process any more (in Assignment 9 a
restart lost everything). Then `docker compose down` + `docker compose up -d`: still 9 books
and 7 authors. `down` removes the container, but the data lives in the **named volume**
`mongo-data` (the `volumes:` part of `compose.yaml`, mounted on `/data/db`), and the volume
is kept. Finally `docker compose down -v` + `docker compose up -d`: 0 books, 0 authors, and
`GET /api/stats` answered `{"total":0,...,"byGenre":{}}`, because `-v` also deletes the named
volume. Even the indexes were gone (`db.books.getIndexes()` said "ns does not exist") until I
restarted the server, which builds them again with `Model.init()`.

**2. unique.** Creating "the hobbit" again for Tolkien gave `MongoServerError` with
**code 11000** (`E11000 duplicate key error collection: readinglist.books index:
title_author_unique ...`). `unique` is not a validator: Mongoose only uses it to **create an
index**, and the check is done by MongoDB when the document is written, so it is not a
`ValidationError` and `validate()` does not see it. This is also safer than "search, then
insert", because two requests at the same time could both pass a search. My `handleDbError`
helper looks for `err.code === 11000` and answers 409.

**3. Update validators.** In a scratch script, `Book.findByIdAndUpdate(id, { year: 3000 })`
with no options **saved year 3000** without any error - the schema's `min`/custom validators
did not run at all. With `{ runValidators: true }` the same update failed with
`ValidationError: year: year must be between 1000 and the current year`. Even with
`runValidators`, update validators only check the paths in the update, and inside them `this`
is the query, not the document, so a rule that needs two fields (rating needs read) is not
reliable. With find → change → `save()` the whole document is validated, defaults are
applied and `this` is the document, which is why PATCH and PUT use it.

**4. Not found vs invalid.** A malformed id (like `123`) is not an ObjectId at all, so it
cannot exist in the collection: if you pass it to `findById`, Mongoose throws a `CastError`.
A well-formed id (24 hex characters) is a valid ObjectId that simply matches no document:
`findById` returns `null`. My API checks the id with `mongoose.isObjectIdOrHexString` before
the query and answers **400** for the first case and **404** for the second.

**5. Embedding vs referencing.** Tags are small strings that belong only to their book, are
always shown with it and are never changed on their own, so embedding them means one read
gets everything. An author is shared by many books and has its own data and its own routes;
referencing means renaming an author changes one document instead of every book. If tags
became a managed list (with a description and colour, renamed in one place for all books), I
would move them to their own collection and reference them.

**6. Integrity and populate.** I deleted "Yuval Noah Harari" directly in mongosh (so my
409 check in the route was skipped) and then asked for `GET /api/books?q=sapiens`: the book
came back with `"author": null`. The book still stores the ObjectId, but `populate` finds no
author with that id and puts `null` - MongoDB has no foreign keys, so nothing stopped the
delete. That is why `DELETE /api/authors/:id` counts the author's books first. For a list of
ten books, `populate` sends **two queries in total**, not eleven: one `books.find` and one
`authors.find({ _id: { $in: [...] } })` with all the different author ids (I saw this with
the Mongoose debug option).

**7. Secrets and configuration.** The connection string is only in `server/.env` (not
committed, listed in `.gitignore`), and a default local one is in `server/db.js` and
`server/.env.example` (committed, but it has no password - it is `127.0.0.1`). A classmate
or a hosted database like Atlas only changes `MONGODB_URI` in their own `.env` (or sets the
environment variable on the hosting service); no code changes. `compose.yaml` has no
credentials either.

## Self-study notes

**Case-insensitive unique title.** A normal unique index is case-sensitive. I used a unique
compound index with a **collation** `{ locale: 'en', strength: 2 }`: strength 2 compares
base letters and accents but ignores case, so "The Hobbit" and "THE HOBBIT" are equal for
the index. I tested it with request 12 above (409) and in mongosh with
`db.books.getIndexes()`, which shows the collation. The list query also uses the same
collation, so sorting by title ignores case. The other option was an extra normalised field
(`titleLower`) with a normal unique index; the collation needs no extra field.

**Statistics with the aggregation pipeline.** `/api/stats` uses one `$group` stage by
`genre` that counts the books, the read books, the rated books and the sum of the ratings
(`$cond`, `$ifNull`). The database sends back at most six small groups, and the server only
adds them up. This stays fast even with many books, unlike loading every book into
JavaScript. `byGenre` automatically has only genres with at least one book, because a group
exists only if a book has that genre.

**`isValidObjectId` vs `isObjectIdOrHexString`.** The documentation says
`isValidObjectId` returns true for anything Mongoose can **cast** to an ObjectId (older
versions even accepted any 12-character string or a number), while `isObjectIdOrHexString`
is strict: only an ObjectId instance or a 24-character hex string. I tested both in
Mongoose 9: for `"123"`, `"abcdefghijkl"`, `123` and a 24-hex string they gave the same
answers, but I used `isObjectIdOrHexString` because its rule is exactly the one I want for a
URL parameter.

**Logging the queries.** `mongoose.set('debug', true)` prints every query. I turned it on
with `DEBUG_MONGOOSE=true` in `.env` (see `db.js`). For a page of ten books it printed only:

```
Mongoose: books.find({}, { limit: 10 })
Mongoose: authors.find({ _id: { '$in': [ ObjectId("..."), ObjectId("..."), ... ] } }, ...)
```

so `populate` is one extra query with `$in`, not one query per book.

**`lean()`.** `lean()` returns plain JavaScript objects instead of Mongoose documents. It
is faster, but plain objects have no `toJSON` from the schema, so the transform does not
run: in my test `JSON.stringify` of a lean book showed `_id` and `__v`. That would leak
`_id` to the client and break the client's `book.id`, so I do not use `lean()` for API
responses (the aggregation in `/api/stats` returns plain objects too, but I build the answer
myself there).

**MongoDB logs.** `docker compose logs mongo` (or `-f` to follow) shows the container's
output. The lines are JSON; for example I saw `"msg":"Waiting for connections"` when the
database was ready and `"msg":"Connection accepted"` when my server connected.

## Challenges

- **Docker on macOS:** I did not have Docker Desktop, so I installed Colima and the Docker
  CLI with Homebrew. `docker compose` did not work at first until the compose plugin was
  linked in `~/.docker/cli-plugins`.
- **The rating rule on PATCH:** with only `{ "read": false }` sent, Mongoose did not
  re-validate `rating` because that path was not modified. I added a `pre('validate')` hook
  that marks `rating` as modified when `read` changes, so the rule runs and the answer is 400
  (request 8). The client sends `{ read: false, rating: null }` when the user un-reads a book.
- **Populate in the JSON:** I wanted the author as `{ id, name }` only, so I populate with
  `select: 'name'`; the Author schema's own `toJSON` transform then turns `_id` into `id`.
- **Paging after a delete:** when the last book of a page was deleted, the client showed
  an empty page. Now it goes back one page.
- **Indexes after `down -v`:** the unique index disappears with the volume, so the server
  calls `Model.init()` before listening and the seed script does it too.
