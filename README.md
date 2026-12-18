# RecallOS

RecallOS is a flashcard app that helps students remember what they study. It turns a topic or notes into flashcards with AI, schedules each card for revision, and shows where the student was confident but wrong.

**The problem:** rereading notes feels productive, but it does not show what you have forgotten. RecallOS asks for your confidence *before* it shows the answer, so you can see the gap between what you think you know and what you can recall.

![Dashboard](docs/screenshots/dashboard.png)

## Features

- **Accounts:** register and log in. Each user sees only their own cards.
- **AI flashcards:** generate 5–20 cards from a topic or your own notes, then edit, remove or deselect them before saving.
- **Library:** add, edit, delete, search and filter cards by subject.
- **Revision:** choose your confidence, reveal the answer, then rate your recall.
- **Scheduling:** Again = 10 minutes, Hard = 1 day, Good = 3 days, Easy = 7 days.
- **Dashboard:** due cards, success rate, overconfidence misses, weekly activity and topics that need more work.

## Technologies

| Part | Used |
| --- | --- |
| Frontend | React, React Router, Axios, Recharts, Vite |
| Backend | Node.js, Express |
| Database | MongoDB with Mongoose |
| Security | JSON Web Tokens, bcryptjs, express-rate-limit |
| AI | Google Gemini through `@google/genai` |

## Architecture

```
React pages  ->  api.js (adds the login token)  ->  Express routes  ->  Mongoose models  ->  MongoDB
                                                         |
                                                         +-> gemini.js (AI flashcards)
                                                         +-> scheduler.js (next review date)
```

```
client/src/
  api.js                 One Axios client for every request; handles expired logins
  pages/                 Login, Dashboard, Library, Revision
server/
  server.js              App setup, settings check, error handler
  routes/authRoutes.js   Register, login, current user
  routes/cardRoutes.js   Cards, AI generation, reviews, history
  models/                User, Flashcard, Review
  middleware/auth.js     Checks the login token
  config/                Database connection and Gemini
  utils/scheduler.js     Works out the next review date
```

**Why reviews use a transaction:** submitting a review updates the card *and* adds a history record. The transaction makes sure both are saved, or neither is.

### API

All `/api/cards` routes need an `Authorization: Bearer <token>` header.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Log in and get a token |
| GET | `/api/auth/me` | Current user |
| GET, POST | `/api/cards` | List or create cards |
| PUT, DELETE | `/api/cards/:id` | Update or delete a card |
| GET | `/api/cards/due` | Next 20 due cards, plus the total due |
| POST | `/api/cards/:id/review` | Submit a review |
| GET | `/api/cards/review-history` | Recent reviews |
| POST | `/api/cards/generate` | Generate cards with AI (not saved yet) |

## Setup

You need Node.js 22.22 or newer, a [MongoDB Atlas](https://www.mongodb.com/atlas) database and a [Gemini API key](https://aistudio.google.com/apikey).

> MongoDB must be Atlas or a replica set. Reviews use transactions, which a plain standalone MongoDB does not support.

```bash
git clone https://github.com/harivardhansinnam/RecallOS.git
cd RecallOS

cd server
npm install
# Copy .env.example to .env, then fill in your values

cd ../client
npm install
```

## Run the app

Use two terminals:

```bash
cd server
npm run dev        # http://localhost:5000
```

```bash
cd client
npm run dev        # http://localhost:5173
```

Open http://localhost:5173. If PowerShell blocks `npm`, use `npm.cmd` instead.

The client calls `http://localhost:5000/api`. To use another server, create `client/.env` with `VITE_API_URL=https://your-server/api`. Use HTTPS for any deployment.

## Screenshots

| Library | Revision |
| --- | --- |
| ![Library](docs/screenshots/library.png) | ![Revision](docs/screenshots/revision.png) |

The screenshots use sample data.

## Testing

The main flows were tested with scripted API and browser checks: registration, login, card management, AI generation, revision, scheduling, the dashboard, expired logins and separation between users. These checks used an in-memory database and simulated AI replies, and are not part of this repository.

Bugs found, fixes and manual test steps are in [docs/ISSUES.md](docs/ISSUES.md).

## Known limitations

- Review intervals are fixed. They do not yet adapt to a card's history.
- Registration says when an email is already registered, because there is no email verification. Attempts are limited to 10 every 15 minutes.
- Rate limits are kept in memory, so they reset when the server restarts. Behind a proxy, Express `trust proxy` must be set so that each user is counted separately.
- Deleting a card lowers the dashboard totals, but its review history stays.
- Local development uses HTTP. Any deployment must use HTTPS.
- There is no automated test suite in the repository.

## AI development experience

### How Code0 was used

| Task | What Code0 did | What was checked | Outcome |
| --- | --- | --- | --- |
| **1. Reviewing the main flows** | Traced due cards from `/cards/due` to the Revision page and dashboard. It reported that the queue stops at 20 | Tested with 26 due cards: the dashboard said 20, and Revision said "complete" with 6 cards left | Confirmed and fixed |
| **2. Planning the fixes** | Wrote a plan with one task per issue, checks to run and an undo step | Compared with the app. Two real bugs were missing (cards saved under the wrong topic, Edit form off screen), so they were added | Plan corrected before approval |
| **3. Security review** | Reported no limit on login attempts, and API traffic over HTTP | 25 wrong logins in a row were all accepted. The HTTP point applies to deployment, not localhost | Login and registration limits added; HTTPS noted above |
| **4. A design decision** | Asked whether registration should hide that an email already exists | Hiding it only helps with email verification, which the app does not have | Kept the clear message and limited attempts |

**What I learned:** Code0 was most useful for following a problem across files. Its findings still needed checking: two security reviews of the same code rated one issue differently, and neither noticed that registration also had no limit.

### Other AI help

Code0 reached its monthly tool limit before the planned fixes were complete. Claude was then used to make and test the fixes in [docs/ISSUES.md](docs/ISSUES.md) and to help write this README.
