# Pitching Evaluator

A web-based system for running pitch competitions: organisers create an event, teams submit pitches,
judges score every pitch on the same criteria, and results are calculated, published and exported.

Academic prototype for pitch evaluation in a KASITDA-related programme context. **Not an official KASITDA system.**

## Technology

| Part | Tool |
|---|---|
| Front end | React 18 + Vite, React Router |
| Styling | Plain CSS (`src/styles/global.css` + a few component CSS files) |
| Login | Firebase Authentication (username + password, no email needed) |
| Database | Cloud Firestore |
| File uploads | Cloudinary (unsigned upload preset) |
| Hosting | Vercel |

There is **no separate back-end server**. The browser talks directly to Firebase and Cloudinary, and the
Firestore security rules in `firestore.rules` protect the data.

## Users and roles

| Role | Created by | Can do |
|---|---|---|
| Administrator | First-time setup (first user), or another admin | Create events (wizard), criteria, rounds, judges; assign pitches; reopen scores; publish results (wizard); export; audit log; data management |
| Judge | Administrator (login details shown once, then printed / copied / WhatsApp) | Score assigned pitches (wizard or one-page), with a remark per criterion and an overall comment. Scores lock on submit. |
| Presenter | Signs up on their own | Submit a pitch (wizard), follow its progress through the rounds, see scores and feedback after publishing |

Everyone uses the same login page. Behind the scenes a username like `musa.judge` is turned into a hidden
login address `musa.judge@pitchevaluator.app` (set by `VITE_USERNAME_DOMAIN`). Users never see it.

**Forgotten passwords:** Firebase cannot change another user's password from the browser without email.
So when the admin clicks **Reset password**, the app creates a fresh login for the same username, moves
the person's pitches/scores to it, turns the old login off, and shows the new temporary password once.
The user must change it the first time they log in.

## Setup

### 1. Install

```powershell
npm install
```

### 2. Firebase

1. Go to <https://console.firebase.google.com> → **Add project**.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable**.
3. **Build → Firestore Database → Create database** (production mode, pick a nearby region).
4. **Firestore → Rules**: replace everything with the contents of `firestore.rules` and click **Publish**.
5. **Project settings (gear) → General → Your apps → Web (`</>`)** → register an app and copy the config values.

### 3. Cloudinary

1. Sign up at <https://cloudinary.com>. Copy your **Cloud name** from the dashboard.
2. **Settings → Upload → Upload presets → Add upload preset** → Signing mode **Unsigned** → Save. Copy the preset name.

### 4. Environment file

Copy `.env.example` to `.env` and fill in the values:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_CLOUDINARY_CLOUD_NAME=...
VITE_CLOUDINARY_UPLOAD_PRESET=...
VITE_USERNAME_DOMAIN=pitchevaluator.app
```

### 5. Run

```powershell
npm run dev
```

Open the address shown (usually <http://localhost:5173>). The first visit shows **Set up the system**:
the person who completes it becomes the administrator.

### 6. Deploy to Vercel

1. Push the project to GitHub and import it in Vercel (framework: **Vite**).
2. Add the same `VITE_...` variables under **Settings → Environment Variables**.
3. Deploy. `vercel.json` makes page refreshes work on every route.

## How a competition runs

1. **Admin signs up** (first-time setup wizard).
2. **Create Event wizard**: info → criteria → rounds (e.g. Screening → Semi-final → Final) → judges → settings → review.
3. **Judges** receive their login slip and set their own password on first login.
4. **Presenters sign up** and use the **Submit Pitch wizard**: team → problem → solution → impact & plan → attachments → review & consent.
5. Admin clicks **Close submissions & start judging** → round 1 begins.
6. **Judges score** with the **Score wizard** (one criterion per screen) or the one-page view. Drafts save automatically; submitted scores lock.
7. Admin opens the **Publish wizard**: progress → disagreements (judges more than 30% apart) → choose who goes through (top N, ties flagged) → publish.
   Qualified teams move to the next round automatically and everyone is notified.
8. After the **Final**, the top 3 are published as winners. Presenters see rank, score per criterion and judges' comments.
9. Admin **exports** the results (CSV, opens in Excel), **closes** the event, and later **archives or deletes** its data.

## Scoring

- A judge's score for a pitch = the sum of their scores on all criteria.
- A pitch's score in a round = the average of its judges' totals.
- Pitches are ranked from highest to lowest average; equal averages share a rank.
- Each round starts fresh (scores are not carried over).

## Firestore collections

| Collection | Contents |
|---|---|
| `settings/app` | Organisation name, logo, admin ids |
| `users/{uid}` | Name, username, role, phone, active, mustChangePassword |
| `usernames/{username}` | Maps a username to its hidden login |
| `events/{id}` | Details, criteria, rounds (judges, assignments, pitches, status), settings |
| `pitches/{id}` | Team, problem, solution, impact, attachments, progress (`roundsPassed`, `outcome`) |
| `evaluations/{event_round_pitch_judge}` | Scores and remarks per criterion, overall comment, status |
| `results/{event_round_pitch}` | Published result for a pitch (rank, averages, anonymised comments) |
| `leaderboards/{event_round}` | Public ranking for a round |
| `notifications/{id}` | In-app notifications |
| `auditLogs/{id}` | Write-once record of important actions |

## Pages

Public: Landing, Login, Register, Privacy notice, Public results, First-time setup, Change password, 403, 404.
Admin: Dashboard, Events, Create/Edit Event wizard, Event detail (overview, pitches, judges & assignments, results), Publish wizard, Pitch detail (all scores, reopen), Users, Audit log, Settings (organisation, data management).
Judge: My pitches, Score wizard, Completed scores.
Presenter: Dashboard with progress tracker, Submit Pitch wizard, View pitch (update deck between rounds), My results.
Shared: Notifications, Profile.

## Known limits

- The rules check that a judge belongs to the event, but not which round or pitch they are assigned to; the app enforces that.
- Notifications are in-app only (no SMS/email).
- Results export is CSV, which opens directly in Excel.
