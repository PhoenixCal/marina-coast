# Marina Coast — standalone launch bundle

The **whole** Marina Coast game as built in Muse (latest, 2026-12-28), packaged
to run on its own public website: free GitHub + free Render + free Neon
Postgres, with a **separate save per player**. This is not a core slice —
the client, server actions, every catalog (Fresh and Go grocery, Bulk
Supplies, bakery, café, pet shop, Sea Shop, Odds and Ends, jobs incl.
veterinarian, Marina Bay houses, quests, hospital pet area, aquarium
breeding, beach/nets/shells), and all 94 picked sound/music/wave audio
files are included.

Nothing about gameplay, sounds, music, or prices was changed for hosting.
The only adaptations are the hosting layer:

- `client/src/auth.tsx` — a username + PIN log-in / create-account screen
  in front of the unchanged game.
- `server/src/index.ts` — accounts, sessions, static file + audio serving
  (with HTTP Range, which iPhone Safari needs for audio).
- `server/src/game-db.ts` — each account gets its own isolated copy of
  the exact game database, stored in Postgres. The unchanged action
  handlers in `server/src/actions.ts` run against that player's save;
  a failed action saves nothing. Friends / Phone / Public Chat run
  against one shared database (also in Postgres, locked per call) so
  every player sees every other player; each phone profile is bound
  server-side to its signed-in account.
- Small shims (`server/src/sdk-shim.ts`, `client/src/api.ts`,
  `client/src/sdk-client.tsx`, `client/src/fields.ts`) replace the Muse
  host SDK surface the game used, with identical behavior: no polling, no
  background re-render/refetch, WebAudio gain loudness and the
  Music/Waves sliders + steppers are exactly as built.

Rules carried over exactly: everything open 24 hours (days still pass),
every regular player starts in a basic one-bedroom apartment with
$3,000 + the $50 starter quest, and the 40 Marina Bay houses (ten each
of 1/2/3/4 bedrooms, wraparound-porch and aquarium mixes, fully
customizable flooring/walls/porch/aquarium after purchase) are bought
later. There is no creator claim anywhere — no checkbox, button, or
sign-in option. The registered creator account (`CREATOR_USERNAME`,
live value `Phoenix`) alone shows the Creator badge and keeps its
guaranteed home, applied silently by the server and never advertised
in the game. Official credit, in-game and on the log-in screen:
**Marina Coast was created by Selena.**

> Audio/VoiceOver note: ear-test by Selena is still pending, exactly as in
> the Muse version. This bundle does not claim audio is fixed; it ships
> the same sounds and the same VoiceOver behavior for her to test.

## Deploy (free: GitHub PhoenixCal + Render + Neon)

No payment anywhere. Never commit or paste secrets: `DATABASE_URL` goes
only into Render's environment-variable settings.

1. **GitHub** — create a repository (e.g. `marina-coast`) under PhoenixCal
   and push this `full/` folder as the repository root.
   (`.gitignore` already keeps `node_modules/`, build output, local save
   data, and `.env` files out.)
2. **Neon** — in the existing Neon project, open **Connect** and copy the
   Postgres connection string. Do not paste it into chat, code, or git.
3. **Render** — New → Web Service → connect the GitHub repo:
   - Plan: **Free**
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Environment variables:
     - `DATABASE_URL` = the Neon connection string from step 2
     - `CREATOR_USERNAME` = `Phoenix` — Selena's already-registered
       creator account. That account, and only that account, shows the
       Creator badge and keeps its guaranteed home.
   - (`render.yaml` in this folder carries the same settings if you use
     Render Blueprints; it still asks you for `DATABASE_URL` in the
     dashboard — the secret is never in the file.)
4. Deploy and open the Render URL. The creator account `Phoenix` is
   already registered — Selena just logs in with her PIN and her saved
   progress is right there. Every other player who registers gets
   their own separate town and save, starting in a basic one-bedroom
   apartment.

Notes on the free tiers: Render free services nap when idle, so the first
visit after a quiet spell can take about a minute to wake; saves live in
Neon Postgres, so napping/restarts never lose progress. Node 24 is pinned
in `package.json` (`engines`) because the server uses Node's built-in
SQLite (`node:sqlite`) for each player's save.

## Run locally

Requires Node 24.

```sh
npm install
npm run build
npm start            # http://localhost:3000
```

Without `DATABASE_URL`, local runs keep accounts in `./data/accounts.json`
(development only). To test against Postgres locally, set it in your shell
only, never in a committed file:

```sh
DATABASE_URL='postgres://…' CREATOR_USERNAME=Phoenix npm start
```

## Layout

- `client/src/App.tsx`, `phone.tsx`, `sounds.ts`, `mirror.ts`,
  `theme.css`, `assets/sounds/*.mp3` — the game from Muse (only the
  import lines for the local shims differ).
- `server/src/actions.ts`, `server/src/phone.ts`,
  `server/src/schema.ts` — all game logic and catalogs (only the shim
  import lines differ, plus the creator username read from
  `CREATOR_USERNAME` in `phone.ts`).
- `server/src/index.ts`, `game-db.ts`, `sdk-shim.ts` — standalone hosting.
- `docs/SOURCE-NOTES.md` — the original build notes: every sound/music
  pick, source, and license. `docs/original-migrations/` — the original
  database migrations the per-player save schema was consolidated from.
- `CREDITS.md` — music/sound credits and licenses (also shown in-game).

## Accounts and saves

- Username (2–30 characters, unique ignoring case) + PIN (4–8 numbers).
  PINs are stored only as salted scrypt hashes; sessions are random
  tokens stored hashed in Postgres, in an HttpOnly cookie.
- There is no PIN reset yet — players must remember their PIN. (A reset
  flow would need an email or an admin step; add one before wide public
  promotion if Selena wants it.)
- Each player's whole town is one row in `marina_accounts`
  (`game_db` bytea); Friends/Phone/Public Chat share one row in
  `marina_shared`. Existing saves gain new columns/tables in place on
  first use — progress is never erased by an update. Backing up the
  game = backing up that Neon database.
