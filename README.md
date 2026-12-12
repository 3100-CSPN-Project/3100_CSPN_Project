# 3100_CSPN_Project
[![Current CI Testing Status](https://github.com/3100-CSPN-Project/3100_CSPN_Project/actions/workflows/ci-testing.yml/badge.svg?branch=main)](https://github.com/3100-CSPN-Project/3100_CSPN_Project/actions/workflows/ci-testing.yml)

## Local Development & Feature Setup
There are five major steps to setting up all major project features for local development:
1. Setting up the environment variables in a `.env` file.
2. Running the `create_mlb_tables.sql` Supabase migration
3. Running the `add_image_columns.sql` Supabase migration
4. Running the `add_player_search.sql` Supabase migration
5. Running the `create_user_favorites.sql` Supabase migration

The following sections go further in depth on the uses of the `.env` file and the needed supabase migrations.

### Frontend & Supabase Setup

This repository uses React, Vite, and TypeScript. Run `npm run dev` to start
the frontend. Create a local `.env` file, then set the Vite-prefixed Supabase
project URL and publishable key from the shared Supabase Dashboard:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Each contributor should create their own `.env` file. Do not commit it or
share credentials in GitHub issues or pull requests.

The typed Supabase client is in `src/lib/supabase.ts`. It is created lazily
with `getSupabaseClient()`:

```ts
import { getSupabaseClient } from './lib/supabase.js';

const supabase = getSupabaseClient();
const { data, error } = await supabase.from('your_table').select('*');
```

Run `npm run typecheck` to verify the TypeScript connection layer. Do not put a
Supabase secret/service-role key in client-facing code; add a separate
server-only client if privileged operations are needed.

### MLB Data Importing

The server-side importer loads 2026 regular-season games and postseason games
(`F`, `D`, `L`, and `W`). It stores schedules and finalized team/player box
score stats, but does not persist Statcast or pitch-level data.

Apply `supabase/migrations/20261007000000_create_mlb_tables.sql` through the
Supabase SQL editor or Supabase CLI before running the importer. Then set the
server-only credentials in the shell where the importer runs:

```bash
export SUPABASE_URL=https://your-project.supabase.co
export SUPABASE_SECRET_KEY=your-server-only-secret-key
```

Older Supabase projects can use `SUPABASE_SERVICE_ROLE_KEY` instead. Do not
use the publishable key for the importer.

Run the complete backfill with:

```bash
npm run ingest:mlb -- --mode backfill
```

Run a subsequent sync with a seven-day regular-season lookback and a refresh
of all 2026 postseason games:

```bash
npm run ingest:mlb -- --mode sync --days 7
```

Use `--dry-run` to discover games without writing to Supabase. The importer is
safe to rerun: games and stats are upserted by MLB IDs, requests retry on
transient failures, and each run is recorded in `mlb_ingest_runs`.

Boxscore requests hydrate MLB person metadata. Rerun the backfill after an
importer update if existing player rows have null first/last names or
batting/throwing-hand fields.

The JSON parsing functions remain in `scripts/mlb/import-2026.mjs`.
`extractGames`/`gameRow` handle schedule responses (`dates[].games[]` or
`games[]`), while `parseBoxscore` handles `teams.home` and `teams.away`,
preserving batting, pitching, and fielding stats as JSON.
Raw MLB objects are retained in the `source_json` columns so fields can be
added later without losing the original response.

The on-demand read layer is `src/lib/mlbStats.ts`. Each call reads finalized
regular-season player-game rows from Supabase, then `scripts/mlb/aggregator.mjs`
adds counting stats and recalculates rates such as AVG, OBP, OPS, ERA, and WHIP
in memory. No aggregate split rows are stored. Its default query is regular
season, last 7 games:

```ts
import { getMlbPlayerStats } from './lib/mlbStats.js';

const defaultStats = await getMlbPlayerStats();
const seasonStats = await getMlbPlayerStats({ split: 'season' });
```

Hitter output includes at-bats, runs, hits, home runs, RBI, stolen bases,
batting average, OBP, and OPS. Pitcher output includes wins, losses, ERA,
games, games started, saves, innings pitched, strikeouts, and WHIP.

Run the parser/aggregation tests with:

```bash
npm run test:mlb
```

This parser covers MLB Stats API schedule and boxscore JSON. Statcast or
pitch-level responses should use a separate parser and tables because they
have a different grain: one row per pitch rather than one row per game or
player-game.

### Image Data with Cloudinary

Images are uploaded to Cloudinary once and the delivery URL is stored on the
Supabase row, so the frontend shows images without any Cloudinary credentials.

Apply `supabase/migrations/20261019000000_add_image_columns.sql` through the
Supabase SQL editor or Supabase CLI before running the sync. It adds
`logo_url`/`logo_public_id` to `mlb_teams` and `image_url`/`image_public_id` to
`mlb_players`. Then add the server-only credentials to your local `.env`. The
three Cloudinary values are on the Cloudinary dashboard:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-server-only-secret-key
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
```

`npm run sync:mlb-images` loads `.env` automatically, so no `export` is needed.
Do not give these a `VITE_` prefix, because Vite inlines those into the browser
bundle, and do not commit `.env`.

Upload the team logos, then the much larger player set:

```bash
npm run sync:mlb-images -- --target teams
npm run sync:mlb-images -- --target players
```

Use `--limit 1` first to check one image end to end before spending Cloudinary
credits on the rest. The sync is safe to rerun: it only reads rows whose image
column is still null, so it never re-uploads and resumes where it stopped. A
missing source image stops the run, so rerun it to continue past the images
that already succeeded. The source URLs are the `source` fields in the
`TARGETS` object in `scripts/mlb/sync-images.mjs`, where `{id}` is the MLB ID.

The read layer is `src/lib/mlbImages.ts`. `getMlbTeamLogos()` returns the
stored URLs, and `transformedImageUrl(url, width)` inserts `f_auto,q_auto,w_*`
so Cloudinary optimizes and resizes on delivery:

```tsx
<img src={transformedImageUrl(team.logoUrl, 128)} alt="" />
```

`src/pages/TeamListPage.tsx` uses both.

### Player Name Search and Stats Joins Setup

Apply `supabase/migrations/20261027000000_add_player_search.sql` after the MLB
tables and image columns migrations. It keeps player names in `mlb_players`,
builds a PostgreSQL `tsvector` inverted index over those names and IDs, and
exposes `search_mlb_players(search_query, result_limit)` for ranked prefix
search. Search results return `player_id`; the frontend uses that ID to read
the matching player stats.

The `mlb_player_game_stats_with_names` view is the direct name-to-game-stats
query. It joins `mlb_players.player_id` to
`mlb_game_player_stats.player_id`, so the player name is never copied into
each stats row.

### User Favorites Setup

Apply `supabase/migrations/20261202000000_create_user_favorites.sql` after
the MLB tables have been created. It adds private, account-scoped favorites
for teams and players. Signed-in users can save or remove items from their
detail pages; the Profile page lists their saved teams and players.

## Testing Scripts

Using these scripts and test suites, CSPN's repository reached 89.17% branch coverage on 12/11/2026.

### General Testing

Run `npm run test` to run all test suites across all the systems of the CSPN project.

### Frontend-layer Testing

Run `npm run test:dom` to run a test suite on frontend components.

### Data-layer Testing

Run `npm run test:data` to run a test suite on the data-layer functionality.

Run `npm run test:data:compare` to compare the shared in-memory and Jest mock
suites. The latest run took **1,991.17 ms** with PGlite and **23.32 ms** with
Jest mocks (about **85× faster** for mocks). The timing includes PGlite startup,
migrations, fixture resets, and contract tests; it excludes the TypeScript build
and Jest startup.

### Authentication Testing

Run `npm run test:auth` to run a test suite on the project's authentication systems.

### Aggregator Testing

Run `npm run test:mlb` to run a test suite on the project's data aggregation systems.

### Server System Testing

Run `npm run test:server` to run a test suite on the project's server system.

## CI/CD

The deployed version of CSPN can be accessed at: [https://red-coast-0e350f51e.3.azurestaticapps.net](https://cspn-custom-auth-version-arawcnfugmevbdak.westus-01.azurewebsites.net/)

ONLY AFTER MERGING PULL REQUEST: cspn-custom-auth-version-arawcnfugmevbdak.westus-01.azurewebsites.net 

Use Node.js 24 to match the CI environment. 

To ensure code quality matches the standards of the CI pipeline, run `npm ci`, `npm run lint` and
`npm test` before pushing. Alternatively, the script `npm run gauntlet` would run the same steps in one command, revealing any flaws that would interrupt CI/CD deployment.

## Styling and Formatting

Prettier is used for formatting: https://prettier.io/docs/configuration
Install Prettier here: https://prettier.io/docs/install

ESLint is used for code quality: https://eslint.org/docs/latest/use/
Install ESLint here: https://eslint.org/docs/latest/use/getting-started

Run `npm run qualitycheck` to run both formatting and code quality checks.

Run `npm run format` to run prettier formatting checks.

Run `npm run format:fix` to run prettier formatting overwrites.

Run `npm run lint` to run ESLint code quality checks.

Run `npm run lint:fix` to run ESLint code quality overwrites.

## More on the Custom CSPN auth (+ demo)

Set `VITE_CSPN_AUTH=true` locally to test CSPN's username/password accounts.
With the flag unset, the app uses the existing Supabase accounts, favorites,
and settings. Demo accounts have a separate profile backed by `/api/me`.
The Express routes in `server/backend.js` call the three functions from
`server/auth.js`:

| Request            | What it does                                                                                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/signup` | Accepts `{ username, pwd }`, creates a bcrypt salt and password hash, inserts the username and hash into SQLite, and returns a JWT with status `201`. Duplicate usernames return `409`. |
| `POST /api/login`  | Looks up the stored hash and calls `bcrypt.compare`. Returns a signed JWT with `200` or rejects incorrect credentials with `401`.                                                       |
| `GET /api/me`      | Uses `authenticateUser` to verify the `Authorization: Bearer <token>` header. Returns the account ID and username, or `401` if authentication fails.                                    |

The browser keeps the JWT in `sessionStorage` for the current tab and sends it
when loading Profile. The server signs tokens with `TOKEN_SECRET` and expires
them after one hour. Log out clears the browser's token. The local database
`.auth-data/users.sqlite` is created on first launch and keeps accounts across
server restarts. Create a new username and password for the demo.

### Run locally

1. Keep your existing `VITE_SUPABASE_*` values in `.env` for sports data.
   Generate a signing secret with this command:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Add `VITE_CSPN_AUTH=true` and `TOKEN_SECRET=<paste the generated value here>`
   to `.env` on separate lines. Keep the secret and SQLite database out of Git.
   Use the same secret across restarts.

2. Run `npm run dev:api` in one terminal and `npm run dev` in another. Vite
   forwards `/api` requests to the backend at `127.0.0.1:3001` by default.
3. Open `/auth` on the Vite URL and choose **Sign Up**. Use a username of
   3–32 letters, digits, dots, underscores, or hyphens and a password of at
   least 8 characters. Signup signs you in and opens Profile. Log out and test
   signing back in. `npm run test:auth` runs the API tests.

For a built demo, run `npm run build` with the flag set, then `npm start` to
serve both the app and API. The Azure Static Web Apps workflow leaves the
flag unset and serves the existing account flow. Turning on custom auth for
the live app requires hosting the Node backend and moving the existing
favorites and settings to the new account system.

## Documentation:
### UI Prototype / Figma
https://www.figma.com/design/f7ZhdeWsFpY5vW2Xm0LFuE/CSPN-Prototype?node-id=0-1&t=IHOb7gwBKmcrmydc-1

### Technical Specification Document
https://docs.google.com/document/d/11gUEr9FYed-JIKgcaY4DwRXO6rs4VAkP07LJtVv6SCs/edit?usp=sharing
