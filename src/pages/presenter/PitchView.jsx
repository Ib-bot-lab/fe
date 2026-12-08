import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Loading from '../../components/Loading';
import PitchDetails from '../../components/PitchDetails';
import ProgressTracker from '../../components/ProgressTracker';
import FileUpload from '../../components/FileUpload';
import { useAuth } from '../../context/AuthContext';
import { getEvent } from '../../services/data';
import { trackerSteps, outcomeText } from '../../services/presenterData';
import { formatDate, friendlyError, isPastDate } from '../../services/helpers';
import { logAction } from '../../services/log';

export default function PitchView() {
  const { pitchId } = useParams();
  const { profile } = useAuth();
  const [pitch, setPitch] = useState(null);
  const [event, setEvent] = useState(null);
  const [deck, setDeck] = useState(null);
  const [deckLink, setDeckLink] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    (async () => {
      const snap = await getDoc(doc(db, 'pitches', pitchId));
      if (!snap.exists() || snap.data().presenterId !== profile.uid) return setMissing(true);
      const p = { id: snap.id, ...snap.data() };
      setPitch(p);
      setDeck(p.deck || null);
      setDeckLink(p.deckLink || '');
      setVideoUrl(p.videoUrl || '');
      setEvent(await getEvent(p.eventId));
    })().catch(() => setMissing(true));
  }, [pitchId, profile.uid]);

  if (missing) {
    return (
      <div className="card empty">
        Pitch not found. <Link to="/presenter">Back</Link>
      </div>
    );
  }
  if (!pitch || !event) return <Loading />;

  // Teams still in the competition can update their deck/video between rounds
  const canUpdateFiles = event.status === 'judging' && pitch.outcome !== 'eliminated';
  const canEdit = event.status === 'open' && !isPastDate(event.deadline);

  const saveFiles = async () => {
    if (deckLink && !/^https?:\/\//i.test(deckLink)) return setMsg('The deck link must start with http:// or https://');
    if (videoUrl && !/^https?:\/\//i.test(videoUrl)) return setMsg('The video link must start with http:// or https://');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'pitches', pitchId), { deck: deck || null, deckLink: deckLink.trim(), videoUrl: videoUrl.trim(), updatedAt: serverTimestamp() });
      await logAction(profile, 'Updated pitch attachments', pitch.teamName);
      setPitch({ ...pitch, deck, deckLink, videoUrl });
      setMsg('Your files have been updated.');
    } catch (err) {
      setMsg(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Link to="/presenter" className="back-link">
        ← My dashboard
      </Link>
      <div className="page-head">
        <div>
          <h1>{pitch.title}</h1>
          <p>
            {pitch.teamName} · {event.name} · Submitted {formatDate(pitch.submittedAt, true)}
          </p>
        </div>
        {canEdit && (
          <Link to={`/presenter/submit/${event.id}`} className="btn btn-primary">
            Edit pitch
          </Link>
        )}
      </div>

      <div className="card">
        <ProgressTracker steps={trackerSteps(pitch, event)} />
        <p style={{ marginBottom: 0 }}>
          <strong>{outcomeText(pitch, event)}</strong>
        </p>
      </div>

      {canUpdateFiles && (
        <div className="card">
          <h2 className="card-title">Update your pitch deck for the next round</h2>
          <FileUpload label="Pitch deck" accept=".pdf,.ppt,.pptx,application/pdf" folder="pitching-evaluator/decks" value={deck} onChange={setDeck} />
          <div className="form-row">
            <div className="field">
              <label htmlFor="dl">Deck link</label>
              <input id="dl" type="url" value={deckLink} onChange={(e) => setDeckLink(e.target.value)} placeholder="https://" />
            </div>
            <div className="field">
              <label htmlFor="vu">Video link</label>
              <input id="vu" type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://" />
            </div>
          </div>
          {msg && <div className="alert alert-info">{msg}</div>}
          <button type="button" className="btn btn-primary" onClick={saveFiles} disabled={busy}>
            {busy ? 'Saving…' : 'Save files'}
          </button>
        </div>
      )}

      <div className="card">
        <PitchDetails pitch={pitch} compact />
      </div>
    </>
  );
}
