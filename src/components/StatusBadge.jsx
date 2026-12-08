const LABELS = {
  open: 'Open for submissions',
  judging: 'Judging',
  completed: 'Results published',
  closed: 'Closed',
  archived: 'Archived',
  draft: 'Draft',
  submitted: 'Submitted',
  scoring: 'Scoring',
  upcoming: 'Upcoming',
  qualified: 'Qualified',
  eliminated: 'Not selected',
  winner: 'Winner',
  pending: 'Pending',
  done: 'Done',
  locked: 'Locked',
};

export default function StatusBadge({ status, label }) {
  return <span className={`badge badge-${status}`}>{label || LABELS[status] || status}</span>;
}
