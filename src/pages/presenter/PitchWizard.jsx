import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Wizard from '../../components/Wizard';
import Loading from '../../components/Loading';
import FileUpload from '../../components/FileUpload';
import { useAuth } from '../../context/AuthContext';
import { getEvent } from '../../services/data';
import { listMyPitches } from '../../services/presenterData';
import { formatDate, friendlyError, isPastDate } from '../../services/helpers';
import { logAction, notify } from '../../services/log';

const EMPTY = {
  teamName: '',
  members: '',
  contactPhone: '',
  title: '',
  problem: '',
  targetUsers: '',
  solution: '',
  novelty: '',
  impact: '',
  feasibility: '',
  sustainability: '',
  deck: null,
  deckLink: '',
  videoUrl: '',
  extraFile: null,
  consent: false,
};

const FIELDS = Object.keys(EMPTY);
const isUrl = (v) => !v || /^https?:\/\/\S+$/i.test(v.trim());

export default function PitchWizard() {
  const { eventId } = useParams();
  const { profile, settings } = useAuth();
  const navigate = useNavigate();
  const storageKey = `pe-pitch-${eventId}-${profile.uid}`;
  const [event, setEvent] = useState(null);
  const [existing, setExisting] = useState(null);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [blocked, setBlocked] = useState('');

  useEffect(() => {
    (async () => {
      const [ev, mine] = await Promise.all([getEvent(eventId), listMyPitches(profile.uid)]);
      if (!ev) return setBlocked('This competition does not exist.');
      if (ev.status !== 'open' || isPastDate(ev.deadline)) return setBlocked('Submissions for this competition are closed.');
      const current = mine.find((p) => p.eventId === eventId) || null;
      setEvent(ev);
      setExisting(current);
      const draft = localStorage.getItem(storageKey);
      let start = { ...EMPTY, contactPhone: profile.phone || '' };
      if (current) FIELDS.forEach((f) => current[f] !== undefined && (start[f] = current[f]));
      if (draft) {
        try {
          start = { ...start, ...JSON.parse(draft) };
        } catch {
          /* ignore */
        }
      }
      setData(start);
    })().catch((e) => setBlocked(friendlyError(e)));
  }, [eventId, profile.uid, profile.phone, storageKey]);

  // Auto-save to this device
  useEffect(() => {
    if (data && !done) localStorage.setItem(storageKey, JSON.stringify(data));
  }, [data, done, storageKey]);

  if (blocked) {
    return (
      <div className="confirm-screen card">
        <div className="confirm-icon">🔒</div>
        <p>{blocked}</p>
        <Link to="/presenter" className="btn btn-primary">
          Back to my dashboard
        </Link>
      </div>
    );
  }
  if (!data || !event) return <Loading />;

  if (done) {
    return (
      <div className="confirm-screen card">
        <div className="confirm-icon">✅</div>
        <h1>Your pitch has been received</h1>
        <p>
          Thank you, <strong>{data.teamName}</strong>. You can still edit your pitch until <strong>{formatDate(event.deadline)}</strong>. We will
          notify you when judging starts and when results are published.
        </p>
        <Link to="/presenter" className="btn btn-primary btn-lg">
          Go to my dashboard
        </Link>
      </div>
    );
  }

  const set = (k) => (e) => setData((d) => ({ ...d, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const need = (pairs) => {
    for (const [key, label] of pairs) if (!String(data[key] || '').trim()) return `Please fill in: ${label}.`;
    return null;
  };

  const Text = ({ k, label, required, help, rows, placeholder }) => (
    <div className="field">
      <label htmlFor={k}>
        {label} {required && <span className="req">*</span>}
      </label>
      {rows ? (
        <textarea id={k} value={data[k]} onChange={set(k)} rows={rows} placeholder={placeholder} />
      ) : (
        <input id={k} type="text" value={data[k]} onChange={set(k)} placeholder={placeholder} />
      )}
      {help && <p className="help">{help}</p>}
    </div>
  );

  const steps = [
    {
      title: 'Team',
      validate: () => need([['teamName', 'Team name'], ['members', 'Team members']]),
      render: () => (
        <>
          <h2>About your team</h2>
          {Text({ k: 'teamName', label: 'Team or startup name', required: true, placeholder: 'e.g. AgroLink' })}
          {Text({ k: 'members', label: 'Team members', required: true, rows: 3, placeholder: 'One name per line, with their role', help: 'e.g. Yusuf Bello — Team lead' })}
          <div className="field">
            <label htmlFor="contactPhone">Contact phone</label>
            <input id="contactPhone" type="tel" value={data.contactPhone} onChange={set('contactPhone')} />
          </div>
        </>
      ),
    },
    {
      title: 'Problem',
      validate: () => need([['title', 'Pitch title'], ['problem', 'The problem']]),
      render: () => (
        <>
          <h2>The problem</h2>
          {Text({ k: 'title', label: 'Pitch title', required: true, placeholder: 'A short name for your idea' })}
          {Text({ k: 'problem', label: 'What problem are you solving?', required: true, rows: 5, help: 'Judges score this under “Problem Definition”.' })}
          {Text({ k: 'targetUsers', label: 'Who has this problem?', rows: 3, placeholder: 'e.g. Small-scale farmers in Kano State' })}
        </>
      ),
    },
    {
      title: 'Solution',
      validate: () => need([['solution', 'Your solution']]),
      render: () => (
        <>
          <h2>Your solution</h2>
          {Text({ k: 'solution', label: 'What is your solution and how does it work?', required: true, rows: 5, help: 'Judges score this under “Solution Relevance”.' })}
          {Text({ k: 'novelty', label: 'What makes it new or different?', rows: 4, help: 'Judges score this under “Innovation / Originality”.' })}
        </>
      ),
    },
    {
      title: 'Impact & plan',
      validate: () => need([['impact', 'Expected impact']]),
      render: () => (
        <>
          <h2>Impact and plan</h2>
          {Text({ k: 'impact', label: 'What impact will it have?', required: true, rows: 4, help: 'How many people benefit, and how?' })}
          {Text({ k: 'feasibility', label: 'How will you build and run it?', rows: 4, help: 'Skills, resources, timeline — judges score “Feasibility”.' })}
          {Text({ k: 'sustainability', label: 'How will it keep going?', rows: 4, help: 'Money, partners, business model — judges score “Sustainability”.' })}
        </>
      ),
    },
    {
      title: 'Attachments',
      validate: () => {
        if (!isUrl(data.deckLink)) return 'The deck link must start with http:// or https://';
        if (!isUrl(data.videoUrl)) return 'The video link must start with http:// or https://';
        return null;
      },
      render: () => (
        <>
          <h2>Attachments</h2>
          <p className="muted">All optional, but a pitch deck helps judges a lot.</p>
          <FileUpload
            label="Pitch deck (PDF or PowerPoint)"
            accept=".pdf,.ppt,.pptx,application/pdf"
            folder="pitching-evaluator/decks"
            value={data.deck}
            onChange={(deck) => setData((d) => ({ ...d, deck }))}
          />
          <div className="field">
            <label htmlFor="deckLink">…or a link to your deck</label>
            <input id="deckLink" type="url" value={data.deckLink} onChange={set('deckLink')} placeholder="https://" />
          </div>
          <div className="field">
            <label htmlFor="videoUrl">Video link (YouTube, Google Drive…)</label>
            <input id="videoUrl" type="url" value={data.videoUrl} onChange={set('videoUrl')} placeholder="https://" />
          </div>
          <FileUpload
            label="Any other file (image, document)"
            folder="pitching-evaluator/extras"
            value={data.extraFile}
            onChange={(extraFile) => setData((d) => ({ ...d, extraFile }))}
          />
        </>
      ),
    },
    {
      title: 'Review',
      validate: () => (!data.consent ? 'Please tick the consent box to submit.' : null),
      render: ({ goTo }) => (
        <>
          <h2>Review and submit</h2>
          <table className="summary-table">
            <tbody>
              {[
                ['Team', data.teamName, 0],
                ['Members', data.members, 0],
                ['Title', data.title, 1],
                ['Problem', data.problem, 1],
                ['Who has it', data.targetUsers, 1],
                ['Solution', data.solution, 2],
                ['What is new', data.novelty, 2],
                ['Impact', data.impact, 3],
                ['Feasibility', data.feasibility, 3],
                ['Sustainability', data.sustainability, 3],
                ['Attachments', [data.deck?.name, data.deckLink, data.videoUrl, data.extraFile?.name].filter(Boolean).join(', ') || 'None', 4],
              ].map(([label, value, step]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td style={{ whiteSpace: 'pre-wrap' }}>
                    {value || <span className="muted">—</span>}{' '}
                    <button type="button" className="link-btn small" onClick={() => goTo(step)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="field" style={{ marginTop: 18 }}>
            <label className="checkbox">
              <input type="checkbox" checked={data.consent} onChange={set('consent')} />
              <span style={{ fontWeight: 400 }}>
                I confirm this information is correct, and I agree that it can be stored and reviewed by the judges as described in the{' '}
                <Link to="/privacy" target="_blank">
                  privacy notice
                </Link>
                .
              </span>
            </label>
          </div>
        </>
      ),
    },
  ];

  const submit = async () => {
    setBusy(true);
    try {
      const id = existing?.id || `${eventId}_${profile.uid}`;
      const body = {};
      FIELDS.forEach((f) => (body[f] = typeof data[f] === 'string' ? data[f].trim() : data[f] ?? null));
      await setDoc(
        doc(db, 'pitches', id),
        {
          ...body,
          eventId,
          presenterId: profile.uid,
          presenterName: profile.name,
          status: 'submitted',
          updatedAt: serverTimestamp(),
          ...(existing ? {} : { submittedAt: serverTimestamp(), roundsPassed: 0, outcome: 'active' }),
        },
        { merge: true }
      );
      await logAction(profile, existing ? 'Updated pitch' : 'Submitted pitch', `${body.teamName} — ${event.name}`);
      if (!existing) await notify(profile.uid, settings?.adminIds || [], `New pitch received: "${body.title}" by ${body.teamName}.`, `/admin/pitches/${id}`);
      localStorage.removeItem(storageKey);
      setDone(true);
    } catch (err) {
      throw new Error(friendlyError(err));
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
          <h1>{existing ? 'Edit your pitch' : 'Submit your pitch'}</h1>
          <p>
            {event.name} · Deadline {formatDate(event.deadline)} · Your answers are saved automatically on this device.
          </p>
        </div>
      </div>
      <Wizard steps={steps} onFinish={submit} finishLabel={existing ? 'Save changes' : 'Submit pitch'} busy={busy} onCancel={() => navigate('/presenter')} />
    </>
  );
}
