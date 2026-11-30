// Previous / next page buttons. The number of pages comes from the
// X-Total-Count header that the server sends with the list.
export default function Pager({ page, limit, total, disabled, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <nav className="pager">
      <button type="button" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>
        ← Previous
      </button>
      <span>
        Page {page} of {pages} · {total} book{total === 1 ? '' : 's'}
      </span>
      <button type="button" disabled={disabled || page >= pages} onClick={() => onChange(page + 1)}>
        Next →
      </button>
    </nav>
  );
}
