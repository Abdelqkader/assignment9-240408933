import { useState } from 'react';
import ErrorMessage from './ErrorMessage.jsx';

// A small form to add an author and a list with a delete button for each one.
// Deleting an author who still has books is refused by the server (409);
// that message is shown here.
export default function AuthorsPanel({ authors, onAdd, onDelete }) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const author = { name };
      if (born !== '') author.born = Number(born);
      await onAdd(author);
      setName('');
      setBorn('');
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(author) {
    if (!window.confirm(`Delete the author "${author.name}"?`)) return;
    setError(null);
    setBusyId(author.id);
    try {
      await onDelete(author);
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="authors">
      <h2>Authors</h2>

      <form className="author-form" onSubmit={handleSubmit}>
        <input
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
        />
        <input
          type="number"
          placeholder="Born (optional)"
          value={born}
          onChange={(e) => setBorn(e.target.value)}
        />
        <button type="submit" disabled={submitting}>{submitting ? 'Adding…' : 'Add author'}</button>
      </form>

      <ErrorMessage error={error} onClose={() => setError(null)} />

      <ul className="author-list">
        {authors.map((author) => (
          <li key={author.id}>
            <span>
              {author.name}
              {author.born ? <small> ({author.born})</small> : null}
            </span>
            <button
              type="button"
              className="danger small"
              disabled={busyId === author.id}
              onClick={() => handleDelete(author)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
