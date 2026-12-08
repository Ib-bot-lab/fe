import { useState } from 'react';

/** Shows new login details ONCE, with copy / print / WhatsApp options. */
export default function LoginSlip({ details, orgName, onClose }) {
  const [copied, setCopied] = useState(false);
  const loginUrl = `${window.location.origin}/login`;
  const text = `Pitching Evaluator${orgName ? ` (${orgName})` : ''}\nHello ${details.name}, here are your login details:\nUsername: ${details.username}\nPassword: ${details.password}\nLog in at: ${loginUrl}\nYou will be asked to change your password the first time you log in.`;

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const print = () => {
    const w = window.open('', '_blank', 'width=420,height=520');
    if (!w) return;
    w.document.write(`<html><head><title>Login slip</title><style>
      body{font-family:Arial,sans-serif;padding:24px} .slip{border:2px dashed #0f766e;border-radius:12px;padding:20px}
      h2{margin:0 0 4px;color:#0f766e} p{margin:8px 0} .v{font-family:monospace;font-size:20px;font-weight:bold}
    </style></head><body><div class="slip">
      <h2>Pitching Evaluator</h2><p>${orgName || ''}</p><hr/>
      <p>Name: <strong>${details.name}</strong></p>
      <p>Role: ${details.role}</p>
      <p>Username:<br/><span class="v">${details.username}</span></p>
      <p>Password:<br/><span class="v">${details.password}</span></p>
      <p>Log in at: ${loginUrl}</p>
      <p><small>You must change this password the first time you log in.</small></p>
    </div><script>window.print()</script></body></html>`);
    w.document.close();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true">
        <h2>✅ Login details ready</h2>
        <p>
          Give these details to <strong>{details.name}</strong>. For safety, the password is shown{' '}
          <strong>only this once</strong>.
        </p>
        <div className="slip-box">
          <div>
            <small>Username</small>
            <code>{details.username}</code>
          </div>
          <div>
            <small>Password</small>
            <code>{details.password}</code>
          </div>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-light" onClick={copy}>
            📋 {copied ? 'Copied!' : 'Copy'}
          </button>
          <button type="button" className="btn btn-light" onClick={print}>
            🖨️ Print slip
          </button>
          <a
            className="btn btn-light"
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noreferrer"
          >
            📱 WhatsApp
          </a>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={onClose}>
          I have saved the details — close
        </button>
      </div>
    </div>
  );
}
