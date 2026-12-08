export default function Privacy() {
  return (
    <div className="card" style={{ maxWidth: 780, margin: '0 auto' }}>
      <h1>Privacy notice</h1>
      <p className="muted">How Pitching Evaluator handles your information.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Your name, username and (optionally) phone number.</li>
        <li>Your pitch information: team details, problem, solution, impact and any files or links you attach.</li>
        <li>Judges' scores and comments on each pitch.</li>
        <li>A record of important actions (for example, when scores are submitted or results are published).</li>
      </ul>

      <h2>Why we collect it</h2>
      <p>
        Only to run the pitch competition: to let judges review and score pitches, calculate results, and share
        feedback with presenters.
      </p>

      <h2>Who can see it</h2>
      <ul>
        <li>Presenters can see only their own pitch and, after results are published, their own scores and feedback.</li>
        <li>Judges can see the pitches they are asked to score and their own scores.</li>
        <li>Administrators (event organisers) can see all pitches, scores and records.</li>
        <li>The public results page shows only team names, pitch titles, ranks and average scores.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        Event data is kept until the organiser archives or deletes the event after the competition. Organisers should
        delete data that is no longer needed.
      </p>

      <h2>Your choices</h2>
      <p>You can ask the event administrator to correct or delete your information.</p>

      <div className="alert alert-info">
        This website is an academic prototype. It is not an official KASITDA system. Do not upload confidential
        information you are not willing to share with the event judges.
      </div>
    </div>
  );
}
