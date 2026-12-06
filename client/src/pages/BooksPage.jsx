import { useEffect, useState } from 'react';
import * as booksApi from '../api/books.js';
import * as authorsApi from '../api/authors.js';
import { useAuth } from '../AuthContext.jsx';
import Controls from '../components/Controls.jsx';
import BookList from '../components/BookList.jsx';
import BookForm from '../components/BookForm.jsx';
import StatsPanel from '../components/StatsPanel.jsx';
import AuthorsPanel from '../components/AuthorsPanel.jsx';
import Pager from '../components/Pager.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import UserBar from '../components/UserBar.jsx';

const START_FILTERS = { q: '', genre: '', read: '', author: '', tag: '', sort: 'createdAt', order: 'asc' };
const PAGE_SIZE = 5;

// The main page (only with a session): the signed-in user's own books.
export default function BooksPage() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';

  const [filters, setFilters] = useState(START_FILTERS);
  const [page, setPage] = useState(1);
  const [books, setBooks] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [authors, setAuthors] = useState([]);

  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState('');

  // Increased after every successful change, so the list, the authors and
  // the stats are requested again from the server.
  const [version, setVersion] = useState(0);

  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  // Book list: a new request every time the filters or the page change.
  // The cleanup aborts the previous request, so an old (slow) response can
  // never overwrite the list of a newer request.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setListError('');

    booksApi
      .getBooks({ ...filters, page, limit: PAGE_SIZE }, controller.signal)
      .then(({ items, total: count }) => {
        setBooks(items);
        setTotal(count);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setListError(err.message);
        setLoading(false);
      });

    return () => controller.abort();
  }, [filters, page, version]);

  // Authors (for the selects and the authors panel) and statistics:
  // loaded at the start and after every successful change.
  useEffect(() => {
    const controller = new AbortController();
    authorsApi
      .getAuthors(controller.signal)
      .then(setAuthors)
      .catch((err) => {
        if (err.name !== 'AbortError') setActionError(err);
      });
    booksApi
      .getStats(controller.signal)
      .then((data) => {
        setStats(data);
        setStatsError('');
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setStatsError(err.message);
      });
    return () => controller.abort();
  }, [version]);

  function refresh() {
    setVersion((v) => v + 1);
  }

  // New filters always start again from page 1.
  function changeFilters(next) {
    setFilters(next);
    setPage(1);
  }

  // Replaces one book in the list with the version the server sent back
  // (a new array, the old one is not changed).
  function replaceInList(saved) {
    setBooks((prev) => prev.map((book) => (book.id === saved.id ? saved : book)));
  }

  async function handleAdd(data) {
    await booksApi.createBook(data); // throws with the server's message on 400/409
    refresh();
  }

  async function handleEdit(data) {
    const saved = await booksApi.replaceBook(editing.id, data);
    replaceInList(saved);
    setEditing(null);
    refresh();
  }

  // Runs one row action (PATCH or DELETE) and shows the server's error if it fails.
  async function runAction(book, action) {
    setBusyId(book.id);
    setActionError(null);
    try {
      await action();
      refresh();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  function handleToggleRead(book) {
    runAction(book, async () => {
      // A book that is not read cannot keep a rating, so un-reading clears it.
      const changes = book.read ? { read: false, rating: null } : { read: true };
      const saved = await booksApi.updateBook(book.id, changes);
      replaceInList(saved);
    });
  }

  function handleRate(book, rating) {
    runAction(book, async () => {
      const saved = await booksApi.updateBook(book.id, { rating });
      replaceInList(saved);
    });
  }

  function handleDelete(book) {
    if (!window.confirm(`Delete "${book.title}"?`)) return;
    runAction(book, async () => {
      await booksApi.deleteBook(book.id);
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
      if (editing && editing.id === book.id) setEditing(null);
      // The last book of this page is gone: go back one page instead of
      // showing an empty page.
      if (books.length === 1 && page > 1) setPage((p) => p - 1);
    });
  }

  function handleTag(tag) {
    changeFilters({ ...filters, tag });
  }

  async function handleAddAuthor(author) {
    await authorsApi.createAuthor(author); // throws on 400 / 409
    refresh();
  }

  async function handleUpdateAuthor(author, changes) {
    await authorsApi.updateAuthor(author.id, changes); // 403 for a non-admin, 400 / 409
    refresh();
  }

  async function handleDeleteAuthor(author) {
    await authorsApi.deleteAuthor(author.id); // 409 when the author still has books
    if (filters.author === author.id) changeFilters({ ...filters, author: '' });
    refresh();
  }

  return (
    <div className="app">
      <header>
        <h1>Reading List</h1>
        <p>A React client for my Express + MongoDB REST API with users and roles (Assignment 11).</p>
        <UserBar />
      </header>

      <StatsPanel stats={stats} error={statsError} />

      <Controls filters={filters} authors={authors} onChange={changeFilters} />

      <ErrorMessage error={actionError} onClose={() => setActionError(null)} />

      <main className="layout">
        <div>
          <BookList
            books={books}
            loading={loading}
            error={listError}
            busyId={busyId}
            onToggleRead={handleToggleRead}
            onRate={handleRate}
            onEdit={setEditing}
            onDelete={handleDelete}
            onTag={handleTag}
          />
          <Pager page={page} limit={PAGE_SIZE} total={total} disabled={loading} onChange={setPage} />
        </div>

        <aside>
          {editing ? (
            <BookForm
              key={editing.id}
              book={editing}
              authors={authors}
              onSubmit={handleEdit}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <BookForm key="new" authors={authors} onSubmit={handleAdd} />
          )}
          <AuthorsPanel
            authors={authors}
            canManage={isAdmin}
            onAdd={handleAddAuthor}
            onUpdate={handleUpdateAuthor}
            onDelete={handleDeleteAuthor}
          />
        </aside>
      </main>
    </div>
  );
}
