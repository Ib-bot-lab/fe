/** Default criteria offered in the Create Event wizard. */
export const DEFAULT_CRITERIA = [
  { id: 'problem', name: 'Problem Definition', description: 'Is the problem clear, real and important?', max: 10 },
  { id: 'relevance', name: 'Solution Relevance', description: 'Does the solution directly address the problem?', max: 10 },
  { id: 'innovation', name: 'Innovation / Originality', description: 'How new or creative is the idea?', max: 10 },
  { id: 'feasibility', name: 'Feasibility', description: 'Can the team realistically build and run it?', max: 10 },
  { id: 'impact', name: 'Impact', description: 'How many people will benefit and how much?', max: 10 },
  { id: 'sustainability', name: 'Sustainability', description: 'Can it keep running (money, people, resources)?', max: 10 },
  { id: 'presentation', name: 'Presentation', description: 'Was the pitch clear, confident and well organised?', max: 10 },
  { id: 'qa', name: 'Q&A Response', description: 'How well did the team answer questions?', max: 10 },
];

export function maxTotal(criteria) {
  return criteria.reduce((sum, c) => sum + Number(c.max || 0), 0);
}

export function evaluationTotal(evaluation, criteria) {
  return criteria.reduce((sum, c) => sum + Number(evaluation?.scores?.[c.id]?.score ?? 0), 0);
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}

/** Judges whose job it is to score a pitch in a given round. */
export function judgesForPitch(round, pitchId) {
  if (!round) return [];
  if (round.assignmentMode === 'custom') return round.assignments?.[pitchId] || [];
  return round.judgeIds || [];
}

/**
 * Works out the results of a round.
 * Returns rows sorted by average (highest first) with rank, ties and disagreement flags.
 */
export function computeRoundResults({ pitches, evaluations, round, criteria }) {
  const max = maxTotal(criteria);
  const rows = pitches.map((pitch) => {
    const expected = judgesForPitch(round, pitch.id);
    const evals = evaluations.filter(
      (e) => e.pitchId === pitch.id && e.roundId === round.id && e.status === 'submitted'
    );
    const totals = evals.map((e) => evaluationTotal(e, criteria));
    const average = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
    const perCriterion = {};
    criteria.forEach((c) => {
      const vals = evals.map((e) => Number(e.scores?.[c.id]?.score ?? 0));
      perCriterion[c.id] = vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    });
    const spread = totals.length > 1 ? Math.max(...totals) - Math.min(...totals) : 0;
    return {
      pitchId: pitch.id,
      teamName: pitch.teamName,
      title: pitch.title,
      presenterId: pitch.presenterId,
      expectedCount: expected.length,
      submittedCount: evals.length,
      complete: expected.length > 0 && expected.every((j) => evals.some((e) => e.judgeId === j)),
      totals,
      average: round1(average),
      percent: max ? round1((average / max) * 100) : 0,
      perCriterion,
      spread,
      // Big disagreement: judges' totals differ by more than 30% of the maximum
      disagreement: max ? spread > max * 0.3 : false,
      evaluations: evals,
    };
  });

  rows.sort((a, b) => b.average - a.average);
  let rank = 0;
  let prev = null;
  rows.forEach((r, i) => {
    if (r.average !== prev) rank = i + 1;
    r.rank = rank;
    prev = r.average;
  });
  return rows;
}

/** True if the team at the cut-off line is tied with the team just below it. */
export function hasTieAtCutoff(rows, count) {
  if (!count || count >= rows.length) return false;
  return rows[count - 1].average === rows[count].average;
}
