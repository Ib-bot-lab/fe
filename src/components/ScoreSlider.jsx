export default function ScoreSlider({ criterion, value, onChange, disabled }) {
  const max = Number(criterion.max || 10);
  const has = value !== undefined && value !== null && value !== '';
  return (
    <div className="score-slider">
      <div className="score-slider-head">
        <span className="score-value">{has ? value : '–'}</span>
        <span className="score-max">/ {max}</span>
      </div>
      <input
        type="range"
        min="0"
        max={max}
        step="1"
        value={has ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        aria-label={`${criterion.name} score`}
        className={has ? '' : 'untouched'}
      />
      <div className="score-scale">
        <span>0 · Poor</span>
        <span>{Math.round(max / 2)} · Fair</span>
        <span>{max} · Excellent</span>
      </div>
      <div className="score-quick">
        {Array.from({ length: max + 1 }, (_, n) => (
          <button
            key={n}
            type="button"
            className={`chip ${value === n ? 'chip-on' : ''}`}
            onClick={() => onChange(n)}
            disabled={disabled}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
