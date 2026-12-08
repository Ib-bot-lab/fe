import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import Wizard from '../../components/Wizard';
import Loading from '../../components/Loading';
import LoginSlip from '../../components/LoginSlip';
import Stepper from '../../components/Stepper';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_CRITERIA, maxTotal } from '../../services/scoring';
import { getEvent, listUsers } from '../../services/data';
import { createAccountByAdmin } from '../../services/accounts';
import { logAction, notify } from '../../services/log';
import { formatDate, friendlyError, makeId } from '../../services/helpers';

const ROUND_PRESETS = {
  final: [{ name: 'Final', advanceCount: null }],
  semi: [
    { name: 'Semi-final', advanceCount: 8 },
    { name: 'Final', advanceCount: null },
  ],
  full: [
    { name: 'Screening', advanceCount: 20 },
    { name: 'Semi-final', advanceCount: 8 },
    { name: 'Final', advanceCount: null },
  ],
};

const STORAGE_KEY = 'pe-event-wizard-draft';

function emptyData() {
  return {
    name: '',
    description: '',
    startDate: '',
    deadline: '',
    endDate: '',
    criteria: DEFAULT_CRITERIA.map((c) => ({ ...c, on: true })),
    rounds: ROUND_PRESETS.semi.map((r) => ({ ...r, id: makeId('rnd'), date: '' })),
    judgeIds: [],
    sameJudges: true,
    roundJudges: {},
    showResults: true,
    anonymousJudges: true,
  };
}

export default function EventWizard() {
  const { eventId } = useParams();
  const editing = Boolean(eventId);
  const { profile, settings } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [step, setStep] = useState(0);
  const [judges, setJudges] = useState([]);
  const [newJudge, setNewJudge] = useState({ name: '', phone: '' });
  const [creatingJudge, setCreatingJudge] = useState(false);
  const [judgeError, setJudgeError] = useState('');
  const [slip, setSlip] = useState(null);
  const [newCrit, setNewCrit] = useState({ name: '', description: '', max: 10 });
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);

  // Load existing event (edit) or saved draft (new)
  useEffect(() => {
    (async () => {
      const js = await listUsers('judge').catch(() => []);
      setJudges(js.filter((j) => j.active !== false));
      if (editing) {
        const ev = await getEvent(eventId);
        if (!ev) return navigate('/admin/events');
        const saved = new Set(ev.criteria.map((c) => c.id));
        const extra = ev.criteria.filter((c) => !DEFAULT_CRITERIA.some((d) => d.id === c.id));
        const roundJudges = {};
        ev.rounds.forEach((r) => (roundJudges[r.id] = r.judgeIds || []));
        setData({
          name: ev.name,
          description: ev.description || '',
          startDate: ev.startDate || '',
          deadline: ev.deadline || '',
          endDate: ev.endDate || '',
          criteria: [
            ...DEFAULT_CRITERIA.map((d) => {
              const existing = ev.criteria.find((c) => c.id === d.id);
              return existing ? { ...existing, on: true } : { ...d, on: false };
            }),
            ...extra.map((c) => ({ ...c, on: saved.has(c.id) })),
          ],
          rounds: ev.rounds.map((r) => ({ ...r })),
          judgeIds: ev.judgeIds || [],
          sameJudges: ev.rounds.every((r) => JSON.stringify([...(r.judgeIds || [])].sort()) === JSON.stringify([...(ev.judgeIds || [])].sort())),
          roundJudges,
          showResults: ev.settings?.showResults ?? true,
          anonymousJudges: ev.settings?.anonymousJudges ?? true,
        });
      } else {
        const draft = localStorage.getItem(STORAGE_KEY);
        if (draft) {
          try {
            setData(JSON.parse(draft));
            setRestored(true);
            return;
          } catch {
            /* ignore */
          }
        }
        setData(emptyData());
      }
    })();
  }, [editing, eventId, navigate]);

  // Auto-save while creating
  useEffect(() => {
    if (!editing && data) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data, editing]);

  const chosenCriteria = useMemo(() => (data ? data.criteria.filter((c) => c.on) : []), [data]);

  if (!data) return <Loading />;

  const update = (patch) => setData((d) => ({ ...d, ...patch }));
  const set = (k) => (e) => update({ [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const updateCriterion = (id, patch) =>
    update({ criteria: data.criteria.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

  const addCriterion = () => {
    if (!newCrit.name.trim()) return;
    update({
      criteria: [
        ...data.criteria,
        { id: makeId('crit'), name: newCrit.name.trim(), description: newCrit.description.trim(), max: Number(newCrit.max) || 10, on: true },
      ],
    });
    setNewCrit({ name: '', description: '', max: 10 });
  };

  const applyPreset = (key) =>
    update({ rounds: ROUND_PRESETS[key].map((r) => ({ ...r, id: makeId('rnd'), date: '' })) });

  const updateRound = (i, patch) => update({ rounds: data.rounds.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) });

  const addRound = () => {
    const rounds = [...data.rounds];
    rounds.splice(rounds.length - 1, 0, { id: makeId('rnd'), name: `Round ${rounds.length}`, date: '', advanceCount: 10 });
    update({ rounds });
  };

  const removeRound = (i) => update({ rounds: data.rounds.filter((_, idx) => idx !== i) });

  const toggleJudge = (uid) =>
    update({ judgeIds: data.judgeIds.includes(uid) ? data.judgeIds.filter((j) => j !== uid) : [...data.judgeIds, uid] });

  const toggleRoundJudge = (roundId, uid) => {
    const list = data.roundJudges[roundId] || data.judgeIds;
    const next = list.includes(uid) ? list.filter((j) => j !== uid) : [...list, uid];
    update({ roundJudges: { ...data.roundJudges, [roundId]: next } });
  };

  const createJudge = async () => {
    if (!newJudge.name.trim()) {
      setJudgeError('Enter the judge’s full name.');
      return;
    }
    setCreatingJudge(true);
    setJudgeError('');
    try {
      const details = await createAccountByAdmin({ name: newJudge.name, phone: newJudge.phone, role: 'judge' });
      await logAction(profile, 'Created judge account', `${details.name} (${details.username})`);
      setJudges((js) => [...js, { id: details.uid, uid: details.uid, name: details.name, username: details.username, phone: newJudge.phone }]);
      update({ judgeIds: [...data.judgeIds, details.uid] });
      setNewJudge({ name: '', phone: '' });
      setSlip(details);
    } catch (err) {
      setJudgeError(friendlyError(err));
    } finally {
      setCreatingJudge(false);
    }
  };

  const judgeName = (uid) => judges.find((j) => j.uid === uid || j.id === uid)?.name || 'Unknown judge';

  const steps = [
    {
      title: 'Event info',
      validate: () => {
        if (!data.name.trim()) return 'Please enter the event name.';
        if (!data.deadline) return 'Please choose the pitch submission deadline.';
        if (data.startDate && data.deadline < data.startDate) return 'The deadline cannot be before the start date.';
        if (data.endDate && data.endDate < data.deadline) return 'The event end date cannot be before the deadline.';
        return null;
      },
      render: () => (
        <>
          <h2>Event information</h2>
          {restored && (
            <div className="alert alert-info">
              We restored the event you started earlier.{' '}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setData(emptyData());
                  setRestored(false);
                }}
              >
                Start again
              </button>
            </div>
          )}
          <div className="field">
            <label htmlFor="ev-name">
              Event name <span className="req">*</span>
            </label>
            <input id="ev-name" type="text" value={data.name} onChange={set('name')} placeholder="e.g. KASITDA Innovation Challenge 2026" />
          </div>
          <div className="field">
            <label htmlFor="ev-desc">Short description</label>
            <textarea id="ev-desc" value={data.description} onChange={set('description')} placeholder="What is this competition about? Who can take part?" />
            <p className="help">Shown to presenters on the home page.</p>
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="ev-start">Submissions open</label>
              <input id="ev-start" type="date" value={data.startDate} onChange={set('startDate')} />
            </div>
            <div className="field">
              <label htmlFor="ev-deadline">
                Submission deadline <span className="req">*</span>
              </label>
              <input id="ev-deadline" type="date" value={data.deadline} onChange={set('deadline')} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="ev-end">Event end date (e.g. final pitch day)</label>
            <input id="ev-end" type="date" value={data.endDate} onChange={set('endDate')} />
          </div>
        </>
      ),
    },
    {
      title: 'Criteria',
      validate: () => {
        if (!chosenCriteria.length) return 'Choose at least one criterion.';
        if (chosenCriteria.some((c) => !(Number(c.max) >= 1 && Number(c.max) <= 100)))
          return 'Each maximum score must be between 1 and 100.';
        return null;
      },
      render: () => (
        <>
          <h2>Scoring criteria</h2>
          <p className="muted">Tick the criteria judges will score. You can change the maximum score for each one.</p>
          {editing && (
            <div className="alert alert-warning">Changing criteria after judges have started scoring is not recommended.</div>
          )}
          {data.criteria.map((c) => (
            <div key={c.id} className={`select-card criterion-card ${c.on ? 'on' : ''}`}>
              <input
                id={`crit-${c.id}`}
                type="checkbox"
                checked={c.on}
                onChange={(e) => updateCriterion(c.id, { on: e.target.checked })}
              />
              <label htmlFor={`crit-${c.id}`} className="criterion-text">
                <strong>{c.name}</strong>
                <br />
                <span className="muted small">{c.description}</span>
              </label>
              <Stepper
                id={`max-${c.id}`}
                label="Max score"
                value={c.max}
                disabled={!c.on}
                onChange={(v) => updateCriterion(c.id, { max: v })}
              />
            </div>
          ))}
          <div className="card" style={{ background: 'var(--grey-50)', marginTop: 14 }}>
            <h3 style={{ marginTop: 0 }}>Add your own criterion</h3>
            <div className="form-row">
              <div className="field">
                <label htmlFor="nc-name">Name</label>
                <input id="nc-name" type="text" value={newCrit.name} onChange={(e) => setNewCrit({ ...newCrit, name: e.target.value })} />
              </div>
              <div className="field">
                <Stepper id="nc-max" label="Max score" value={newCrit.max} onChange={(v) => setNewCrit({ ...newCrit, max: v })} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="nc-desc">Description (helps judges)</label>
              <input id="nc-desc" type="text" value={newCrit.description} onChange={(e) => setNewCrit({ ...newCrit, description: e.target.value })} />
            </div>
            <button type="button" className="btn btn-light btn-sm" onClick={addCriterion}>
              + Add criterion
            </button>
          </div>
          <p>
            <strong>Total possible score: {maxTotal(chosenCriteria)}</strong>
          </p>
        </>
      ),
    },
    {
      title: 'Rounds',
      validate: () => {
        if (!data.rounds.length) return 'Add at least one round.';
        if (data.rounds.some((r) => !r.name.trim())) return 'Every round needs a name.';
        const nonFinal = data.rounds.slice(0, -1);
        if (nonFinal.some((r) => !(Number(r.advanceCount) >= 1))) return 'Enter how many teams go through after each round.';
        for (let i = 1; i < nonFinal.length; i += 1) {
          if (Number(nonFinal[i].advanceCount) >= Number(nonFinal[i - 1].advanceCount))
            return 'Each round should take fewer teams than the round before it.';
        }
        return null;
      },
      render: () => (
        <>
          <h2>Competition rounds</h2>
          {editing && data.rounds.some((r) => r.status && r.status !== 'upcoming') ? (
            <div className="alert alert-warning">Rounds cannot be changed after judging has started.</div>
          ) : (
            <>
              <p className="muted">Pick a format, then adjust the names, dates and number of teams that go through.</p>
              <div className="btn-row">
                <button type="button" className="btn btn-light btn-sm" onClick={() => applyPreset('final')}>
                  Final only
                </button>
                <button type="button" className="btn btn-light btn-sm" onClick={() => applyPreset('semi')}>
                  Semi-final + Final
                </button>
                <button type="button" className="btn btn-light btn-sm" onClick={() => applyPreset('full')}>
                  Screening + Semi-final + Final
                </button>
              </div>
            </>
          )}
          {data.rounds.map((r, i) => {
            const last = i === data.rounds.length - 1;
            const locked = editing && r.status && r.status !== 'upcoming';
            return (
              <div key={r.id} className="card" style={{ marginBottom: 12 }}>
                <div className="card-title">
                  <strong>Round {i + 1}</strong>
                  {!last && data.rounds.length > 1 && !locked && (
                    <button type="button" className="btn btn-light btn-sm" onClick={() => removeRound(i)}>
                      Remove
                    </button>
                  )}
                </div>
                <div className="form-row">
                  <div className="field">
                    <label>Name</label>
                    <input type="text" value={r.name} disabled={locked} onChange={(e) => updateRound(i, { name: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Date</label>
                    <input type="date" value={r.date || ''} disabled={locked} onChange={(e) => updateRound(i, { date: e.target.value })} />
                  </div>
                </div>
                {last ? (
                  <p className="muted small" style={{ margin: 0 }}>
                    🏆 Final round — the top 3 teams are the winners.
                  </p>
                ) : (
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Teams that go through to the next round</label>
                    <input
                      type="number"
                      min="1"
                      value={r.advanceCount ?? ''}
                      disabled={locked}
                      onChange={(e) => updateRound(i, { advanceCount: Number(e.target.value) })}
                    />
                  </div>
                )}
              </div>
            );
          })}
          {!(editing && data.rounds.some((r) => r.status && r.status !== 'upcoming')) && (
            <button type="button" className="btn btn-light btn-sm" onClick={addRound}>
              + Add another round
            </button>
          )}
        </>
      ),
    },
    {
      title: 'Judges',
      validate: () => {
        if (!data.judgeIds.length) return 'Choose or add at least one judge.';
        if (!data.sameJudges && data.rounds.some((r) => !(data.roundJudges[r.id] || data.judgeIds).length))
          return 'Every round needs at least one judge.';
        return null;
      },
      render: () => (
        <>
          <h2>Judges</h2>
          <p className="muted">Tick existing judges, or add a new judge. New judges get a username and password straight away.</p>
          {judges.length === 0 && <p className="muted">No judges yet — add one below.</p>}
          {judges.map((j) => {
            const uid = j.uid || j.id;
            return (
              <label key={uid} className={`select-card ${data.judgeIds.includes(uid) ? 'on' : ''}`}>
                <input type="checkbox" checked={data.judgeIds.includes(uid)} onChange={() => toggleJudge(uid)} />
                <span>
                  <strong>{j.name}</strong>
                  <br />
                  <span className="muted small">
                    {j.username}
                    {j.phone ? ` · ${j.phone}` : ''}
                  </span>
                </span>
              </label>
            );
          })}

          <div className="card" style={{ background: 'var(--grey-50)', marginTop: 14 }}>
            <h3 style={{ marginTop: 0 }}>Add a new judge</h3>
            <div className="form-row">
              <div className="field">
                <label htmlFor="nj-name">Full name</label>
                <input id="nj-name" type="text" value={newJudge.name} onChange={(e) => setNewJudge({ ...newJudge, name: e.target.value })} placeholder="e.g. Dr. Musa Abdullahi" />
              </div>
              <div className="field">
                <label htmlFor="nj-phone">Phone (optional)</label>
                <input id="nj-phone" type="tel" value={newJudge.phone} onChange={(e) => setNewJudge({ ...newJudge, phone: e.target.value })} />
              </div>
            </div>
            {judgeError && <p className="field-error">{judgeError}</p>}
            <button type="button" className="btn btn-primary btn-sm" onClick={createJudge} disabled={creatingJudge}>
              {creatingJudge ? 'Creating…' : '+ Create judge login'}
            </button>
          </div>

          {data.rounds.length > 1 && data.judgeIds.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <label className="checkbox">
                <input type="checkbox" checked={data.sameJudges} onChange={set('sameJudges')} />
                <span>Use the same judges for every round</span>
              </label>
              {!data.sameJudges && (
                <div className="table-wrap" style={{ marginTop: 12 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Judge</th>
                        {data.rounds.map((r) => (
                          <th key={r.id}>{r.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.judgeIds.map((uid) => (
                        <tr key={uid}>
                          <td>{judgeName(uid)}</td>
                          {data.rounds.map((r) => (
                            <td key={r.id}>
                              <input
                                type="checkbox"
                                checked={(data.roundJudges[r.id] || data.judgeIds).includes(uid)}
                                onChange={() => toggleRoundJudge(r.id, uid)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      ),
    },
    {
      title: 'Settings',
      render: () => (
        <>
          <h2>Settings</h2>
          <label className={`select-card ${data.showResults ? 'on' : ''}`}>
            <input type="checkbox" checked={data.showResults} onChange={set('showResults')} />
            <span>
              <strong>Presenters can see their scores and feedback</strong>
              <br />
              <span className="muted small">After you publish each round, teams see their score per criterion and the judges’ comments.</span>
            </span>
          </label>
          <label className={`select-card ${data.anonymousJudges ? 'on' : ''}`}>
            <input type="checkbox" checked={data.anonymousJudges} onChange={set('anonymousJudges')} />
            <span>
              <strong>Keep judges anonymous</strong>
              <br />
              <span className="muted small">Presenters see comments as “Judge 1”, “Judge 2” instead of names.</span>
            </span>
          </label>
          <div className="alert alert-info small">
            Scoring: each judge’s score is the total of all criteria. A team’s final score is the average of its judges’
            totals. Teams are ranked from highest to lowest.
          </div>
        </>
      ),
    },
    {
      title: 'Review',
      render: ({ goTo }) => (
        <>
          <h2>Review and {editing ? 'save' : 'create'}</h2>
          <ReviewBlock title="Event info" onEdit={() => goTo(0)}>
            <p>
              <strong>{data.name}</strong>
              <br />
              <span className="muted">{data.description || 'No description'}</span>
            </p>
            <p className="small">
              Opens {formatDate(data.startDate)} · Deadline <strong>{formatDate(data.deadline)}</strong> · Ends {formatDate(data.endDate)}
            </p>
          </ReviewBlock>
          <ReviewBlock title={`Criteria (${chosenCriteria.length}) — total ${maxTotal(chosenCriteria)} points`} onEdit={() => goTo(1)}>
            <p className="small">{chosenCriteria.map((c) => `${c.name} (${c.max})`).join(' · ')}</p>
          </ReviewBlock>
          <ReviewBlock title={`Rounds (${data.rounds.length})`} onEdit={() => goTo(2)}>
            <ol className="small">
              {data.rounds.map((r, i) => (
                <li key={r.id}>
                  <strong>{r.name}</strong> {r.date ? `on ${formatDate(r.date)}` : ''}{' '}
                  {i < data.rounds.length - 1 ? `→ top ${r.advanceCount} go through` : '→ winners announced'}
                </li>
              ))}
            </ol>
          </ReviewBlock>
          <ReviewBlock title={`Judges (${data.judgeIds.length})`} onEdit={() => goTo(3)}>
            <p className="small">{data.judgeIds.map(judgeName).join(', ')}</p>
            {!data.sameJudges && <p className="small muted">Different judges for each round.</p>}
          </ReviewBlock>
          <ReviewBlock title="Settings" onEdit={() => goTo(4)}>
            <p className="small">
              Presenters see feedback: <strong>{data.showResults ? 'Yes' : 'No'}</strong> · Judges anonymous:{' '}
              <strong>{data.anonymousJudges ? 'Yes' : 'No'}</strong>
            </p>
          </ReviewBlock>
        </>
      ),
    },
  ];

  const finish = async () => {
    setBusy(true);
    try {
      const criteria = chosenCriteria.map(({ on, ...c }) => ({ ...c, max: Number(c.max) }));
      const rounds = data.rounds.map((r, i) => ({
        id: r.id,
        name: r.name.trim(),
        date: r.date || '',
        advanceCount: i < data.rounds.length - 1 ? Number(r.advanceCount) : null,
        judgeIds: data.sameJudges ? data.judgeIds : (data.roundJudges[r.id] || data.judgeIds).filter((j) => data.judgeIds.includes(j)),
        assignmentMode: r.assignmentMode || 'all',
        assignments: r.assignments || {},
        status: r.status || 'upcoming',
        pitchIds: r.pitchIds || [],
        qualifiedIds: r.qualifiedIds || [],
      }));
      const payload = {
        name: data.name.trim(),
        description: data.description.trim(),
        startDate: data.startDate,
        deadline: data.deadline,
        endDate: data.endDate,
        criteria,
        rounds,
        judgeIds: data.judgeIds,
        settings: { showResults: data.showResults, anonymousJudges: data.anonymousJudges },
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'events', eventId), payload);
        await logAction(profile, 'Edited event', payload.name);
        navigate(`/admin/events/${eventId}`);
      } else {
        const ref = await addDoc(collection(db, 'events'), {
          ...payload,
          status: 'open',
          currentRound: 0,
          createdBy: profile.uid,
          createdAt: serverTimestamp(),
        });
        await logAction(profile, 'Created event', payload.name);
        await notify(profile.uid, data.judgeIds, `You have been invited to judge "${payload.name}". Judging starts after submissions close.`, '/judge');
        localStorage.removeItem(STORAGE_KEY);
        navigate(`/admin/events/${ref.id}?created=1`);
      }
    } catch (err) {
      throw new Error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{editing ? 'Edit event' : 'Create a new event'}</h1>
          <p>{editing ? 'Update the event details.' : 'Answer a few short questions. Your progress is saved automatically.'}</p>
        </div>
      </div>
      <Wizard
        steps={steps}
        onFinish={finish}
        finishLabel={editing ? 'Save changes' : 'Create event'}
        busy={busy}
        startStep={step}
        onStepChange={setStep}
        onCancel={() => navigate(editing ? `/admin/events/${eventId}` : '/admin/events')}
      />
      {slip && <LoginSlip details={slip} orgName={settings?.orgName} onClose={() => setSlip(null)} />}
    </>
  );
}

function ReviewBlock({ title, onEdit, children }) {
  return (
    <div style={{ borderBottom: '1px solid var(--grey-200)', padding: '10px 0' }}>
      <div className="card-title" style={{ marginBottom: 4 }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <button type="button" className="link-btn" onClick={onEdit}>
          Edit
        </button>
      </div>
      {children}
    </div>
  );
}
