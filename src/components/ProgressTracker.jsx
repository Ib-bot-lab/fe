/** Shows a presenter how far their pitch has gone, e.g. Submitted → Screening → Final → Results */
export default function ProgressTracker({ steps }) {
  return (
    <ol className="tracker">
      {steps.map((s) => (
        <li key={s.label} className={`tracker-step ${s.state}`}>
          <span className="tracker-dot">{s.state === 'done' ? '✓' : s.state === 'failed' ? '✕' : ''}</span>
          <span className="tracker-label">{s.label}</span>
        </li>
      ))}
    </ol>
  );
}
