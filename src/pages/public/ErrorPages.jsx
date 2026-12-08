import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="confirm-screen">
      <div className="confirm-icon">🔎</div>
      <h1>Page not found</h1>
      <p className="muted">The page you are looking for does not exist or has moved.</p>
      <Link to="/" className="btn btn-primary">
        Go to home page
      </Link>
    </div>
  );
}

export function Forbidden() {
  return (
    <div className="confirm-screen">
      <div className="confirm-icon">🔒</div>
      <h1>Access denied</h1>
      <p className="muted">Your account does not have permission to open this page.</p>
      <Link to="/" className="btn btn-primary">
        Go to home page
      </Link>
    </div>
  );
}

export function ConfigMissing() {
  return (
    <div style={{ maxWidth: 640, margin: '60px auto', padding: 20 }}>
      <div className="card">
        <h1>⚙️ Almost ready</h1>
        <p>The Pitching Evaluator is not connected to Firebase yet.</p>
        <ol>
          <li>
            Copy <code>.env.example</code> to a new file called <code>.env</code>.
          </li>
          <li>Fill in your Firebase web app keys and your Cloudinary cloud name and upload preset.</li>
          <li>
            Stop and restart the app (<code>npm run dev</code>).
          </li>
        </ol>
        <p className="muted small">See README.md for step-by-step instructions.</p>
      </div>
    </div>
  );
}
