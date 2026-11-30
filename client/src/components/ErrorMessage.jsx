// Shows a server error: the main message and, for a 400 validation
// response, one line per field that failed.
export default function ErrorMessage({ error, onClose }) {
  if (!error) return null;
  return (
    <div className="error banner">
      <p>{error.message}</p>
      {error.details && error.details.length > 0 && (
        <ul className="details">
          {error.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close">×</button>
      )}
    </div>
  );
}
