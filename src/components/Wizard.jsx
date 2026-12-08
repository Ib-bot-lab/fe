import { useState } from 'react';
import './Wizard.css';

/**
 * Step-by-step form.
 * steps: [{ title, render: () => JSX, validate?: () => string|null }]
 */
export default function Wizard({
  steps,
  onFinish,
  finishLabel = 'Finish',
  busy = false,
  startStep = 0,
  onStepChange,
  onCancel,
}) {
  const [index, setIndex] = useState(startStep);
  const [error, setError] = useState('');
  const step = steps[index];
  const isLast = index === steps.length - 1;

  const go = (next) => {
    setError('');
    setIndex(next);
    onStepChange?.(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNext = async () => {
    const problem = step.validate?.();
    if (problem) {
      setError(problem);
      return;
    }
    if (isLast) {
      try {
        await onFinish();
      } catch (err) {
        setError(err?.message || 'Something went wrong.');
      }
    } else {
      go(index + 1);
    }
  };

  const jumpTo = (i) => {
    if (i < index) go(i);
  };

  return (
    <div className="wizard">
      <div className="wizard-progress" aria-label={`Step ${index + 1} of ${steps.length}`}>
        <div className="wizard-bar">
          <div className="wizard-bar-fill" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </div>
        <ol className="wizard-steps">
          {steps.map((s, i) => (
            <li
              key={s.title}
              className={i === index ? 'current' : i < index ? 'done' : ''}
              onClick={() => jumpTo(i)}
            >
              <span className="wizard-dot">{i < index ? '✓' : i + 1}</span>
              <span className="wizard-step-title">{s.title}</span>
            </li>
          ))}
        </ol>
        <p className="wizard-count">
          Step {index + 1} of {steps.length}: <strong>{step.title}</strong>
        </p>
      </div>

      <div className="wizard-body card">{step.render({ goTo: go })}</div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="wizard-actions">
        {index > 0 ? (
          <button type="button" className="btn btn-light" onClick={() => go(index - 1)} disabled={busy}>
            ← Back
          </button>
        ) : onCancel ? (
          <button type="button" className="btn btn-light" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="btn btn-primary" onClick={handleNext} disabled={busy}>
          {busy ? 'Please wait…' : isLast ? finishLabel : 'Next →'}
        </button>
      </div>
    </div>
  );
}
