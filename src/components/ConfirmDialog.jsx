export default function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger, busy, confirmDisabled, onConfirm, onCancel, children }) {
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true">
        <h2>{title}</h2>
        {message && <p>{message}</p>}
        {children}
        <div className="btn-row right">
          <button type="button" className="btn btn-light" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
          >
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
