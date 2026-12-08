/** Number control with − and + buttons, e.g. for a criterion's maximum score. */
export default function Stepper({ value, onChange, min = 1, max = 100, disabled, label, id }) {
  const n = Number(value) || 0;
  const clamp = (v) => Math.min(max, Math.max(min, v));
  return (
    <div className={`stepper ${disabled ? 'is-disabled' : ''}`}>
      {label && (
        <label className="stepper-label" htmlFor={id}>
          {label}
        </label>
      )}
      <div className="stepper-box">
        <button type="button" aria-label="Decrease" onClick={() => onChange(clamp(n - 1))} disabled={disabled || n <= min}>
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          onBlur={() => onChange(clamp(n || min))}
        />
        <button type="button" aria-label="Increase" onClick={() => onChange(clamp(n + 1))} disabled={disabled || n >= max}>
          +
        </button>
      </div>
    </div>
  );
}
