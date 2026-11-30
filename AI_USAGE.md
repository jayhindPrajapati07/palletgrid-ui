# AI usage

## Tool

**Claude Code** (Anthropic's coding agent, running in my terminal). No other AI
tool was used.

## What it was used for

Almost all of the code and documentation in both repositories was written by
the agent under my direction. I supplied the assignment brief, chose the
project name and repository layout, and approved the plan before
implementation started. Specifically, the agent:

- read the brief and proposed the plan, stack and data model;
- wrote the Django API (models, permissions, services, seed/reset commands, API tests);
- wrote the React UI (pages, components, API client, auth handling);
- wrote the Playwright suite and its helpers;
- ran the servers and tests locally and fixed what failed;
- drafted `README.md`, `DESIGN.md`, this file and the API README;
- prepared the deployment configuration.

## How the output was checked

Checks that were actually run during development:

- **API by hand:** after the first version, every endpoint was called with
  `curl` on a fresh SQLite database for each role, including the failure cases
  (no token, wrong role, occupied location, duplicate pallet, A1 as
  destination, quantity 0, double unload).
- **API tests:** `python manage.py test` – 39 tests, all passing.
- **Idempotent seed:** `seed_demo` was run twice in a row on a fresh database
  and the output compared (accounts updated, no pallets added the second time).
- **End-to-end:** the UI and API were started the way the brief describes
  (`migrate --noinput`, `seed_demo`, `runserver … --noreload`, `npm start` with
  `HOST`/`PORT`, credentials from `EVAL_*`) and `npm test` was run. The final
  code passed 28/28 on a fresh database and again on an immediate second run
  against the same database, with exit code 0 and a JSON report.
- **Visual check:** screenshots of the map, Load dialog, dashboard and users
  page at phone and desktop widths were captured and inspected.

## Concrete corrections made along the way

- **Login sessions.** The first version used Django REST Framework's built-in
  token, which is one token per user: logging out in one browser would have
  signed out everyone sharing a demo account. Replaced with one token per
  login, stored hashed, with a 12-hour lifetime.
- **Chart.** Screenshots showed the occupancy chart with no bars. The bar
  animation restarted on every 3-second refresh; animation was turned off.
- **First Playwright run: 21 passed, 3 failed.** The three failures were the
  role-navigation tests: the navigation element had no accessible name, so the
  test's locator found nothing. The markup was fixed (a labelled `<nav>`), not
  the assertion loosened.
- **Mobile layout.** Screenshots showed the role selector on the Users page cut
  to two letters and unnecessary scroll arrows on the navigation; both fixed.
- **Build error.** An icon import that does not exist in the installed MUI
  version was caught by the TypeScript check and replaced.
- **Route animation (added at my request after the first version).** I asked
  for the shuttle's shortest path to be animated and chose the rule that it
  goes around occupied locations. Two problems were found by looking at
  screenshots taken mid-animation: the marker was invisible because it was
  stretched over the whole grid (wrong grid placement), and with the original
  sample data most routes reported "no free route" because a full row of
  pallets walled off the lower half. The marker was fixed and the sample
  pallets were re-placed so every free location is reachable.
- **Shuttle battery and log (added at my request).** I asked for 5% battery
  use per trip, a charge prompt under 10%, and a log of trips with their
  routes. To log the route, the path search was moved from the browser to the
  API so there is a single implementation; its tests moved with it. The agent
  first made the low-battery warning a prompt only, and pointed out that
  blocking could make the brief's required operations fail. I decided that an
  empty battery (0%) should stop load and unload until charged; that is what
  is implemented, with the risk noted in the README. The Playwright fixture
  was changed to charge before every test, otherwise the suite would run the
  battery flat. The reset command was also fixed: it would have failed once
  log rows referred to pallets.
- **Input limits (added at my request).** Pallet number and barcode are limited
  to 32 characters, item name to 120, quantity to 1,000,000, in the form and in
  the API. The first test for this failed because the field already refuses a
  33rd character, so the "too long" message could not appear; the test now
  checks that the extra character is dropped.
- **Load dialog race.** Added a message when the chosen destination is taken by
  another session while the dialog is open, with a test for it.

## Remaining uncertainty

- The system was tested on one machine (macOS, Node 22, Python 3.12, Chromium).
  Other Node/Python versions listed as supported were not run.
- Concurrency is covered by database constraints and a constraint-level test,
  not by a true parallel-request test; PostgreSQL row locking was not
  exercised by the automated tests, which run on SQLite.
- The Playwright suite was run against local servers only, not against the
  hosted deployment.
- The five-second update requirement is tested with a 3-second poll on a local
  network; a slow network or a sleeping free-tier server can exceed it.
