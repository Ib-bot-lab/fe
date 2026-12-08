import { useState } from 'react';
import { uploadFile, isCloudinaryConfigured, MAX_FILE_MB } from '../services/cloudinary';

/** Upload button that sends a file to Cloudinary and returns its link. */
export default function FileUpload({ label, accept, value, onChange, folder, help }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setProgress(0);
    try {
      const uploaded = await uploadFile(file, folder, setProgress);
      onChange(uploaded);
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="field">
      <label>{label}</label>
      {value?.url ? (
        <div className="file-chip">
          <a href={value.url} target="_blank" rel="noreferrer">
            📎 {value.name || 'Uploaded file'}
          </a>
          <button type="button" className="btn btn-light btn-sm" onClick={() => onChange(null)}>
            Remove
          </button>
        </div>
      ) : (
        <label className={`upload-box ${!isCloudinaryConfigured ? 'disabled' : ''}`}>
          <input type="file" accept={accept} onChange={handleFile} disabled={!isCloudinaryConfigured || progress !== null} />
          {progress !== null ? (
            <span>Uploading… {progress}%</span>
          ) : (
            <span>
              <strong>Choose a file</strong> (max {MAX_FILE_MB} MB)
            </span>
          )}
        </label>
      )}
      {!isCloudinaryConfigured && <p className="help">File upload is not set up yet. You can paste a link instead.</p>}
      {help && <p className="help">{help}</p>}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
