import { useState } from 'react';
import ErrorMessage from './ErrorMessage.jsx';

// A small form to add an author (any signed-in user) and the list of authors.
// Only an administrator (canManage) sees the Edit and Delete buttons. This only mirrors
// the server's rule: if a normal user's request is sent anyway, the server answers 403
// and that message is shown here. Deleting an author who still has books is a 409.
export default function AuthorsPanel({ authors, canManage, onAdd, onUpdate, onDelete }) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  // The author being edited: { id, name, born } (text values of the inputs).
  const [editing, setEditing] = useState(null);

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

  function startEdit(author) {
    setError(null);
    setEditing({ id: author.id, name: author.name, born: author.born ? String(author.born) : '' });
  }

  async function handleSave(e, author) {
    e.preventDefault();
    setError(null);
    setBusyId(author.id);
    try {
      const changes = { name: editing.name };
      if (editing.born !== '') changes.born = Number(editing.born);
      await onUpdate(author, changes);
      setEditing(null); // closed only after the server confirmed the change
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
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
      {!canManage && <p className="hint">Authors are shared. Only an administrator can edit or delete them.</p>}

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
        {authors.map((author) =>
          editing && editing.id === author.id ? (
            <li key={author.id}>
              <form className="author-edit" onSubmit={(e) => handleSave(e, author)}>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  required
                  maxLength={100}
                  aria-label="Author name"
                />
                <input
                  type="number"
                  value={editing.born}
                  onChange={(e) => setEditing({ ...editing, born: e.target.value })}
                  placeholder="Born"
                  aria-label="Born"
                />
                <button type="submit" className="small" disabled={busyId === author.id}>Save</button>
                <button type="button" className="small" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            </li>
          ) : (
            <li key={author.id}>
              <span>
                {author.name}
                {author.born ? <small> ({author.born})</small> : null}
              </span>
              {canManage && (
                <span className="author-actions">
                  <button
                    type="button"
                    className="small"
                    disabled={busyId === author.id}
                    onClick={() => startEdit(author)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="danger small"
                    disabled={busyId === author.id}
                    onClick={() => handleDelete(author)}
                  >
                    Delete
                  </button>
                </span>
              )}
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
