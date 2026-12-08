/** Read-only view of a pitch's content. Used by admins, judges and presenters. */
export default function PitchDetails({ pitch, compact }) {
  const fields = [
    ['Team members', pitch.members],
    ['The problem', pitch.problem],
    ['Who has this problem', pitch.targetUsers],
    ['The solution', pitch.solution],
    ['What makes it new', pitch.novelty],
    ['Expected impact', pitch.impact],
    ['Feasibility', pitch.feasibility],
    ['Sustainability', pitch.sustainability],
  ].filter(([, v]) => v);

  return (
    <div>
      {!compact && (
        <>
          <h2 style={{ marginBottom: 2 }}>{pitch.title}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            by <strong>{pitch.teamName}</strong>
          </p>
        </>
      )}
      <dl>
        {fields.map(([label, value]) => (
          <div key={label} className="detail">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {(pitch.deck?.url || pitch.deckLink || pitch.videoUrl || pitch.extraFile?.url) && (
        <div className="detail">
          <dt>Attachments</dt>
          <dd>
            <div className="btn-row" style={{ margin: '6px 0 0' }}>
              {pitch.deck?.url && (
                <a href={pitch.deck.url} target="_blank" rel="noreferrer" className="btn btn-light btn-sm">
                  📄 Pitch deck
                </a>
              )}
              {pitch.deckLink && (
                <a href={pitch.deckLink} target="_blank" rel="noreferrer" className="btn btn-light btn-sm">
                  🔗 Deck link
                </a>
              )}
              {pitch.videoUrl && (
                <a href={pitch.videoUrl} target="_blank" rel="noreferrer" className="btn btn-light btn-sm">
                  ▶️ Video
                </a>
              )}
              {pitch.extraFile?.url && (
                <a href={pitch.extraFile.url} target="_blank" rel="noreferrer" className="btn btn-light btn-sm">
                  📎 {pitch.extraFile.name || 'Extra file'}
                </a>
              )}
            </div>
          </dd>
        </div>
      )}
    </div>
  );
}
