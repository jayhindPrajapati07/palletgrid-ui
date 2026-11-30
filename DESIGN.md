# PalletGrid – design notes

## 1. How I read the brief

A single warehouse with a fixed 5×5 floor. A1 is where pallets enter and
leave; the other 24 locations each store at most one pallet. Technicians load
and unload, auditors inspect, admins do everything and manage users. Operations
are instantaneous: there is no shuttle movement to model, so "load" and
"unload" are each one atomic change to the database.

The parts the brief leaves open, and what I decided:

| Question | Decision |
| --- | --- |
| What identifies a pallet? | Pallet number and barcode. Each must be unique **among pallets currently in the warehouse**. Both are case-insensitive (stored upper-case). |
| Can a pallet number come back after unloading? | Yes. Each stay in the warehouse is its own record. |
| What happens to an unloaded pallet? | It leaves stock but its record is kept with unload time and user, because the history chart and the activity list are built from it. |
| Can A1 hold a pallet? | No. A1 is transient; it is never a destination and nothing can be unloaded "from" it. |
| Can an admin create other admins? | No. The brief says admins assign auditor or technician roles. Admin accounts come from the seed command or `createsuperuser`. |
| What does "remove user access" mean? | The account is deactivated, not deleted: it cannot log in, its open sessions stop working at once, and the pallets it handled still show who handled them. Access can be restored. |
| Can a pallet be moved or edited in place? | Not requested, not built. Unload and load again. |

## 2. Architecture

```
Browser (React SPA)  ──HTTPS/JSON──▶  Django REST Framework API  ──▶  SQLite (local) / PostgreSQL (hosted)
   polls every 3 s        token in the Authorization header
```

Two independent deployables in two repositories. The UI is static files; all
state lives in the API's database.

### Data model

```
User ──────────┐            Location (25 fixed rows; A1 has is_transfer_point = true)
  role         │               ▲
  is_active    │               │ location
               │ loaded_by     │
AuthToken      │ unloaded_by   │
  user ──▶ User└──────────▶ Pallet
  key_hash                    pallet_number, barcode, product_name, quantity
  created_at                  loaded_at, unloaded_at (NULL = in stock)

Shuttle (one row): identifier, status, battery_percent
```

- **Location** rows are created by a data migration, because the floor layout
  is part of the system, not demo data.
- **Pallet** is "one stay in the warehouse". A pallet is in stock while
  `unloaded_at` is empty. There is no separate movement or snapshot table:
  load and unload timestamps on the pallet are enough to answer both "what is
  where now" and "how full was the warehouse on a given day".
- **AuthToken** is one login session (see section 4).

### Database-level guarantees

Three partial unique constraints (they apply only to rows where `unloaded_at`
is empty) and two check constraints:

- one in-stock pallet per location;
- an in-stock pallet number is unique; an in-stock barcode is unique;
- quantity ≥ 1; battery ≤ 100.

The application checks the same rules first to give a specific message. The
constraints are the backstop: if two requests pass the checks at the same
moment, the database lets only one through and the other gets a `409`.

### UI structure

```
src/api/        client.ts (fetch wrapper, ApiError), types.ts (API shapes)
src/auth/       AuthContext: session state + the role rules the UI uses
src/components/ Layout (header + navigation), WarehouseGrid + legend, LoadDialog, ShuttleMarker
src/route.ts    shortest shuttle route between A1 and a location (section 7)
src/pages/      LoginPage, MapPage, ShuttlePage, DashboardPage, UsersPage
tests/          Playwright suite + helpers
```

Server data is fetched with TanStack Query; there is no global client-side
store. After the user's own action the relevant query is refetched
immediately; otherwise it refetches every 3 seconds.

## 3. Workflows

**Load.** The dialog validates input, then `POST /api/pallets/load/`. Inside
one transaction the API locks the location row, checks that it is a free
storage location and that the pallet number and barcode are not already in
stock, and inserts the pallet. On success the map refreshes, the new location
is selected, and a confirmation appears. On failure the dialog stays open with
the reason, and the map refreshes so the user sees the real state.

**Unload.** Select an occupied location → Unload → confirm (it cannot be
undone). The API stamps the pallet with the unload time and user in one
transaction. The location turns free.

**Live updates.** The map, shuttle and dashboard pages poll every 3 seconds, so
a change made in another session shows within the required 5 seconds. Polling
was chosen over WebSockets because the brief accepts it, the data is tiny
(25 cells), and it needs no extra infrastructure on a free host. If the Load
dialog is open when someone else takes the chosen destination, the dialog says
so instead of letting the submit fail.

## 4. Authentication and permissions

**Tokens.** Login returns a random token; the UI sends it as
`Authorization: Token …`. Each login creates its own session row, so logging
out ends only that session — important because several reviewers share the
demo accounts. Only a SHA-256 hash of the token is stored. Sessions expire
after 12 hours. Removing a user's access or resetting their password deletes
all their sessions.

*Trade-off:* the token is kept in `localStorage`, which a script injected into
the page could read. The alternative, an HttpOnly cookie, needs cross-site
cookie and CSRF configuration because the UI and API are on different domains,
and third-party cookies are increasingly blocked by browsers. For this
exercise I chose the header token: it has no CSRF exposure, React escapes
rendered content, and the app loads no third-party scripts.

**Permissions** are enforced by DRF permission classes on every view; the UI
only mirrors them.

| Capability | Admin | Auditor | Technician |
| --- | --- | --- | --- |
| View map, pallet details, shuttle | ✔ | ✔ | ✔ |
| Load / unload | ✔ | ✘ (403) | ✔ |
| Dashboard | ✔ | ✔ | ✘ (403) |
| User administration | ✔ | ✘ (403) | ✘ (403) |

The default permission is "must be logged in", so a new endpoint is private
unless it explicitly opts out (only login and the health check do).

**Safeguards in user administration.** Admin accounts cannot be modified
through the API, which makes it impossible to lock every admin out or to demote
yourself by mistake. Passwords go through Django's validators (length, common
passwords, similarity to the username, not all digits).

## 5. Validation and failure handling

| Situation | Result |
| --- | --- |
| Missing field, quantity < 1 or not a whole number, quantity > 1,000,000, identifier with spaces or symbols other than `. _ -`, name longer than 120 characters | `400` with a message per field; shown under the field |
| Destination is A1 | `400`; A1 is also never offered in the dialog |
| Unknown location | `400` on load, `404` on unload |
| Destination already occupied | `409` "Location X is already occupied." |
| Pallet number or barcode already in stock | `409` naming the duplicate |
| Unload an empty location | `409` "Location X has no pallet to unload." |
| Two requests race for the same location | One succeeds; the other gets `409` (constraint backstop) |
| Not logged in / session expired / access removed | `401`; the UI returns to the login page |
| Wrong role | `403`; the UI shows "You do not have access to this page." |
| API unreachable | The UI shows a connection error; a failing background refresh shows "the map may be out of date" and keeps the last known state |

`400` means "the request itself is wrong"; `409` means "the request is fine but
the warehouse is not in a state that allows it". The UI treats them
differently: a `409` also refreshes the map.

## 6. The history chart

**Definition.** For each of the last seven calendar days (including today) the
chart shows how many of the 24 storage locations were occupied and how many
were free **at the end of that day**, in the warehouse time zone
(`Asia/Kolkata` by default). Today is not over, so today's bar is the state
right now. Occupied + free is always 24.

**How it is computed.** Nothing is stored per day. A pallet counts as occupying
a location at a given moment if it was loaded at or before that moment and not
unloaded by then. The dashboard evaluates that for the seven end-of-day
moments. Because the chart and the live map are derived from the same pallet
records, they cannot disagree, and every real load or unload becomes part of
the history automatically.

**Sample data.** `seed_demo` inserts 14 fixed sample pallets whose load and
unload times are set relative to the day the seed runs (loads at 10:00,
unloads at 15:00, between 8 and 1 days earlier). That gives end-of-day
occupancy of 6, 8, 6, 9, 8, 10 for the six previous days and 10 pallets in
stock on the seed day. The seed is reproducible (same pallets, same pattern
every time) and the ten pallets still in stock are the ones on the map, so
sample history leads directly into current state. Since dates are relative to
the seed day, a database seeded several days ago shows those days as real
elapsed history.

*Trade-off:* a day with a load and an unload of the same location shows only
its end state; peaks inside a day are not visible. A daily snapshot table
would not show them either, and would need a scheduled job.

## 7. Shuttle route animation

The brief does not ask for movement animation; this is an addition, and it is
display only.

**What the user sees.** After their own load or unload succeeds, the cells of
the shuttle's route are outlined, a marker travels along it (A1 → location for
a load, location → A1 for an unload), and a line of text under the map lists
the route and its number of steps. It clears by itself a few seconds later.
Any cell whose content changes, including a change made in another session,
flashes once.

**Movement rule (my assumption).** The shuttle moves one cell at a time, up,
down, left or right, and cannot cross an occupied location.

**Shortest path.** `src/route.ts` runs a breadth-first search from A1 over the
cells that are not occupied. BFS visits cells in order of distance, so the
first time it reaches the target it has found a route with the fewest steps;
the route is recovered by walking back through the "reached from" links. The
target is never treated as blocked, because on unload it holds the pallet.

**No free route.** A free location can be walled in by occupied ones. The API
still accepts a load there, because the brief has no reachability rule and I
did not want the server to enforce a rule I invented. The UI then shows the
direct route (along row 1, then down the column) and states that it passes
through occupied locations. The sample pallets are placed so that every free
location starts out reachable.

**Why it cannot disagree with the data.** The load or unload is saved before
the animation starts and the cell changes state immediately; the marker is
drawn on top. Interrupting it changes nothing. The route is computed from the
map the page already has, so it needs no API call. The marker does not travel
when the system asks for reduced motion; the route and the text still appear.

*Trade-off:* the stored shuttle status stays "Idle" while the marker moves.
Operations are instantaneous in this system and the brief rules out status
simulation, so I did not fake a "Moving" status.

## 8. Other decisions and trade-offs

- **Seeding is idempotent.** Demo accounts are created or updated from the
  `EVAL_*` variables. Sample pallets are added only when there are no pallet
  records at all, so re-running setup never duplicates or removes data. The
  destructive `reset_demo` is a separate command that runs only on SQLite and
  only when given the exact path of the configured database file.
- **No default passwords.** Without `EVAL_*_PASSWORD` the account is created
  unable to log in, and the command says so.
- **Colour is not the only cue.** Every cell carries a text label and an icon;
  A1 has a dashed border; the chart has a table of the same numbers.
- **Mobile.** The grid scales to the screen width, the details panel moves
  below the map, the Load dialog becomes full-screen, and wide tables scroll
  inside their card.
- **SQLite vs PostgreSQL.** `select_for_update` is used for row locking on
  PostgreSQL and is ignored by SQLite (which allows a single writer). The
  constraints behave the same on both.
- **CORS.** Allowed origins come from configuration; localhost origins are
  always allowed so local runs need no setup. With header tokens and no
  cookies, CORS is not what protects the API — authentication is.

## 9. Deferred / not done

- Login rate limiting and account lock-out.
- Audit trail of user-administration actions (who changed whose role).
- Moving a pallet between locations or correcting a loaded pallet's details.
- Search, filtering and pagination on the dashboard tables; CSV export.
- Push updates (WebSocket/SSE) instead of polling.
- Showing the route animation for other sessions' operations, and enforcing
  reachability on the server.
- Deleting test-created users; an admin can only deactivate accounts.
- Code splitting of the UI bundle.
- UI unit tests; coverage is end-to-end (Playwright) plus API tests.
