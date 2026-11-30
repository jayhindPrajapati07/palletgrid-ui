# PalletGrid

A small warehouse management system: a 5×5 floor with one transfer point (A1)
and 24 storage locations, one shuttle, and three roles (admin, auditor,
technician). React + TypeScript UI, Django REST Framework API.

| | |
| --- | --- |
| UI repository (this one) | https://github.com/jayhindPrajapati07/palletgrid-ui |
| API repository | https://github.com/jayhindPrajapati07/palletgrid-api ([setup README](https://github.com/jayhindPrajapati07/palletgrid-api#readme)) |
| Hosted UI / login page | https://palletgrid-ui.vercel.app/login |
| Hosted API | https://palletgrid-api.onrender.com |
| Design decisions | [DESIGN.md](DESIGN.md) |
| AI usage | [AI_USAGE.md](AI_USAGE.md) |

Demo usernames: `demo_admin`, `demo_auditor`, `demo_technician`. Passwords are
supplied separately (submission form); none are stored in either repository.

## What it does

- **Map** (all roles): the whole floor, green "Free" / red "Occupied" with text
  and icons, A1 marked as the transfer point, legend, pallet details on
  selection. Refreshes every 3 seconds, so other sessions' changes appear
  without a reload.
- **Load / Unload** (technician, admin): Load dialog with pallet number, barcode,
  item name, quantity and destination; Unload from the selected location with a
  confirmation. After either, the map shows the shuttle's shortest route between
  A1 and the location, going around occupied locations, with a marker travelling
  along it (see DESIGN.md section 7).
- **Shuttle** (all roles): identifier, status and battery from the database,
  and a log of every trip with the route it took. Each load or unload uses 5%
  of the battery; under 10% the app asks for a charge, and at 0% load and
  unload stop until a technician or admin charges it with one button
  (see DESIGN.md section 8).
- **Dashboard** (auditor, admin): current occupied/free counts, a 7-day
  occupancy chart with the same values as a table, pallets in stock, recent activity.
- **Users** (admin): create users, assign auditor/technician, reset passwords,
  remove or restore access.

## Supported runtimes

- Node.js **22** (developed on 22.23; Vite 8 needs Node 20.19+ or 22.12+)
- API: Python 3.12 — see the API README
- Tests: Playwright with Chromium

## Run locally

Start the API first (full steps in the [API README](https://github.com/jayhindPrajapati07/palletgrid-api#readme)):

```bash
# in palletgrid-api
python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
export SQLITE_PATH="$PWD/palletgrid.sqlite3"
export EVAL_ADMIN_USERNAME=demo_admin           EVAL_ADMIN_PASSWORD='<password-1>'
export EVAL_AUDITOR_USERNAME=demo_auditor       EVAL_AUDITOR_PASSWORD='<password-2>'
export EVAL_TECHNICIAN_USERNAME=demo_technician EVAL_TECHNICIAN_PASSWORD='<password-3>'
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

Then the UI:

```bash
# in palletgrid-ui
npm install
VITE_API_BASE_URL=http://127.0.0.1:8000 HOST=127.0.0.1 PORT=5173 npm start
```

Open http://127.0.0.1:5173 and sign in with one of the demo accounts.

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL`, `REACT_APP_API_BASE_URL`, `API_BASE_URL` | `npm start`, build | Address of the API. The first one that is set wins (mapped in `vite.config.ts`). Default `http://127.0.0.1:8000`. |
| `HOST`, `PORT` | `npm start` | Dev server address. Default `127.0.0.1:5173`. The port is strict: the server fails rather than choosing another port. |
| `UI_BASE_URL` or `BASE_URL` | `npm test` | UI address the tests open. |
| `API_BASE_URL` | `npm test` | API address the tests call directly. |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` | `npm test` | Demo credentials. The same values must have been given to `seed_demo`. |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | `npm test` | Where the full JSON report is written. Default `playwright-report/results.json`. |

`.env.example` lists these with placeholders. Vite reads a `.env` file for
`npm start`; Playwright does not, so export the test variables in the shell.

## Tests

The suite needs the UI and API **already running** (it does not start servers)
and a seeded database.

```bash
npx playwright install chromium      # once
export UI_BASE_URL=http://127.0.0.1:5173 API_BASE_URL=http://127.0.0.1:8000
export EVAL_ADMIN_USERNAME=... EVAL_ADMIN_PASSWORD=...        # same values as the seed
export EVAL_AUDITOR_USERNAME=... EVAL_AUDITOR_PASSWORD=...
export EVAL_TECHNICIAN_USERNAME=... EVAL_TECHNICIAN_PASSWORD=...
npm test
```

`npm test` runs `playwright test` on Chromium, non-interactively, with the list
reporter and a full JSON report, and exits non-zero if any test fails.

**Recorded result** (30 Nov 2026, macOS, Node 22.23, Python 3.12.7, fresh SQLite
database after `migrate` + `seed_demo`): **28 passed, 0 failed, 0 skipped** in
about 70 seconds, and again on an immediate second run against the same
database. Output is in [`recorded-test-results/`](recorded-test-results/).
The API repository has 39 separate Django tests (`python manage.py test`), all passing.

What the suite covers:

| File | Scenarios |
| --- | --- |
| `tests/access.spec.ts` | Redirect to login, wrong password, logout; what each role sees; API returns 401/403 for the wrong role even when the UI is bypassed |
| `tests/stock.spec.ts` | Load → inspect → unload through the UI, checked on screen and through the API; A1 cannot be a destination; duplicate pallet number; invalid quantity; length and quantity limits (form and API); occupied location and double unload (409) |
| `tests/live-updates.spec.ts` | A second browser session sees a load and an unload within 5 seconds; the Load dialog warns if the destination is taken meanwhile |
| `tests/route.spec.ts` | After a load and an unload the map shows exactly the route the API logged (text, marked cells, marker) and clears it. The shortest-path search itself is unit-tested in the API repository |
| `tests/shuttle.spec.ts` | A load and an unload each use 5% battery and appear in the shuttle log with their route; under 10% the charge prompt appears and an auditor cannot charge (UI and API 403); at 0% load and unload are refused (409) with a clear message and a "battery drained" popup appears on open maps; the technician follows "Go to shuttle", charges, and loading works again |
| `tests/dashboard-shuttle.spec.ts` | Dashboard counts match the API, 7 history rows that each add up to 24, today equals the live state, dashboard follows a change; shuttle page for all three roles |
| `tests/users.spec.ts` | Admin creates a user, changes the role, resets the password, removes access (open session is cut off, new login refused); weak password and admin role are refused |

Test data: tests ask the API for free locations, create pallets with unique
`E2E-…` numbers, and unload them after each test, so the suite can be repeated
on the same database. See "Known limitations" for what it leaves behind.

## Known limitations

- **Test leftovers.** Users are never deleted, so each run leaves one
  deactivated `e2e_user_…` account (and a rejected-user attempt creates
  nothing). Unloaded test pallets remain in the history, so "Recent activity"
  shows them. Occupancy counts are unaffected.
- **Tests need at least two free storage locations**; they fail with a clear
  message if the warehouse is full.
- **Polling, not push.** The map refreshes every 3 seconds while the tab is
  visible; a hidden tab pauses and refreshes when it becomes visible again.
- **Login tokens are kept in `localStorage`** (see DESIGN.md for the trade-off).
  There is no login rate limiting.
- **Admin accounts cannot be edited in the app** (to prevent lock-out); they are
  managed with `seed_demo` / `createsuperuser`.
- **The shuttle model is simple and partly my own addition.** The brief says
  battery simulation is not required; I added a fixed 5% per trip, a
  low-battery prompt under 10% and a charge button. **At 0% load and unload are
  refused** (HTTP 409) until a technician or admin charges the shuttle. From a
  full battery that is 20 trips. Anyone exercising the demo heavily, or an
  automated check that loads many pallets, will meet this; the fix is one click
  on "Charge shuttle" or `POST /api/shuttle/charge/`. The Playwright suite
  charges before every test. Charging is instant, and the stored status stays
  "Idle" because every operation completes immediately.
- **Reachability is not enforced.** If a free location is walled in by occupied
  ones, the load is still accepted; the route shown and logged is the direct
  one, marked as passing through occupied locations. The route animation is
  shown only for the user's own action.
- **No pagination or search** on the dashboard tables; fine for 24 locations.
- **Hosted demo:** free tier, so the API sleeps when idle and the first request
  can take up to about a minute. Data on the hosted demo is shared by everyone
  using the demo accounts.
- The production bundle is a single ~1 MB JavaScript file (310 kB gzipped); no code splitting.

## Attribution

Built with React, Vite, MUI (Material UI), TanStack Query, React Router,
Recharts and Playwright; API with Django, Django REST Framework,
django-cors-headers, dj-database-url, psycopg and gunicorn. The project started
from the standard `create-vite` React + TypeScript template and
`django-admin startproject`; there is no other pre-existing code.
