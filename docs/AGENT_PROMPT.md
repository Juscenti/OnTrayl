# My Trail — Agent Brief

You are building **My Trail** (working name; the final name is undecided, candidates are Echo-Trayl, Trayl and Echotrail). It is a run-first mobile app made of three layers that no other app combines:

1. **Ghost layer (the past):** race replays of your own or friends' saved runs on the same route.
2. **Soundmark layer (what people left):** short audio clips pinned to real places, which only unlock when a runner is physically there.
3. **Live layer (the present):** run in real time with someone anywhere, synced as distance and pace on a shared virtual track. Real locations are never shared.

**Priority right now: make it exist, not make it beautiful.** Get each feature working end to end on a real Android phone before polishing it. Follow the UI direction below, but plain working screens beat half-finished pretty ones. Polish comes later.

---

## 1. Where things are

| What | Where |
| --- | --- |
| This brief | `docs/AGENT_PROMPT.md` |
| Research + UI reference (12 pages) | `docs/research/running-app-research-ui.pdf` |
| Design concepts V1–V3 (not merged yet, reference only) | `docs/design/` (see its `README.md`) |
| Project rules for Expo | `AGENTS.md` (read it, follow it) |
| Mapbox public token | `.env.local` as `EXPO_PUBLIC_MAPBOX_TOKEN` (never commit it, never print it) |
| Routes / screens | `src/app/` (Expo Router; every file is a screen) |
| Components | `src/components/` |
| Theme | `src/constants/theme.ts` |

### What the PDF contains
Read the PDF before building any screen. If you can't read PDFs directly, extract the text with a tool (e.g. `pdftotext`) and render pages to images to look at the mockups.

| Page | Content | Use it for |
| --- | --- | --- |
| 1 | Market research: what Strava, Apple Watch, Garmin, Echoes, Pokémon GO, RunTogether, Zombies Run!, Nike Run Club etc. do well or badly | Why features work the way they do |
| 2 | **12 UI rules** + marker legend + headphone button mapping | Rules every screen must follow |
| 3 | In-run race screen (racing a ghost with a live pal) | Run screen layout |
| 4 | Map screen with soundmark pins and filters | Map tab |
| 5 | Route detail page (pick a ghost, leaderboard, upcoming live runs) | Route screen |
| 6 | Home / start screen ("Ready to run?") | Run tab home |
| 7 | Matchup setup (race a stranger) | Later phase |
| 8 | Match found / pre-race lobby | Later phase |
| 9 | Activities (stats + recent runs) | Activities tab |
| 10 | Run summary (result, splits vs ghost, soundmarks on this run) | Post-run screen |
| 11 | Profile (PBs, layer stats, badges, privacy settings) | You tab |
| 12 | Watch app concepts | **Out of scope** (needs native SwiftUI / Kotlin, later phase) |

---

## 2. Current state of the repo (updated 2026-11-24)

- Expo SDK 58, React Native 0.88, Expo Router (routes in `src/app/`), TypeScript, React Compiler.
- **App flow:** native splash → V1 zine intro (≤1.5 s, never blocks) → logged out ? Welcome / Log in / Sign up : tabs. Guarded with `Stack.Protected`; the session persists.
- **Tabs:** Run (Home, or the in-run screen during a run) · History (run log + routes) · Sounds (pins map: sounds, photos, notes) · You (Settings). The user likes this tab bar; keep it.
- **Data:** `src/db/` (expo-sqlite, `trayl.db`, migrations via `PRAGMA user_version`): settings, runs, run_points (paused flag + segment), routes, pins, notifications, friends, privacy_zones. All queries live there. Pure stat maths is in `src/lib/stats.ts`, route matching in `src/lib/route-match.ts`, units in `src/lib/units.ts`; tested with jest-expo (`npm test`).
- **Auth:** `src/lib/auth` exposes an `AuthService`. Supabase Auth when configured; otherwise a local stub (TODO-marked, not secure). A dev toggle switches between them.
- **Realtime:** `src/lib/realtime` exposes a `RealtimeService`. `mock.ts` simulates a partner; `supabase-realtime.ts` uses presence + broadcast (written, not yet tested with two phones). The together store (`src/store/together.ts`) is the only consumer.
- **Maps:** `src/components/mapbox.tsx` uses Mapbox in dev builds and react-native-maps (Apple Maps) in Expo Go.
- **Backend:** Supabase project `vflznkxtrteulxbozzhm` (PostGIS, RLS, private `soundmarks` bucket). Sync uploads finished runs and sound pins only.
- `android/` and `ios/` are generated (CNG). Never hand-edit; configure through `app.json` and config plugins.
- Testing: EAS development build on an Android phone (local Gradle hits the Windows path limit), or Expo Go over a tunnel (`npx expo start --go --tunnel`) on iOS. Expo Go can't do background location or Mapbox.

---

## 3. Rules for working in this repo

- Follow `AGENTS.md`. In particular: Expo changes every SDK, so **check the SDK 58 docs before using any Expo API**. Don't trust memory.
- Install packages with `npx expo install <pkg>`, never plain npm.
- Run `npx expo lint` and `npx tsc --noEmit` before calling a task done.
- Work in small steps. After each feature, say exactly how to test it on the phone.
- Ask before adding a big new dependency or changing the architecture.
- Keep secrets out of git. `.env.local` stays local.
- Some things only show up on a real device outdoors (GPS drift, background tracking, battery). Say when something needs a real-world test.

---

## 4. Design system

**Supersedes the old dark-only direction.** The merged look blends the three concepts in `docs/design/`:
- **Splash and logged-out screens: V1 (zine)** — torn paper, brick sheet, forest-green corner, Special Elite typewriter title, stamped ticket buttons.
- **Everything else: V2 cream paper + V3 forest-green accents.** Green is an accent, never the dark-mode background.
- **Light mode = beige paper. Dark mode = warm brown** (it must never read as grey). Follows the system theme by default, with an override in Settings.
- Never use the words "single player" or "multiplayer" anywhere in the UI.

### Colours (`src/theme/index.ts`)
| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` | `#F1EADB` paper | `#221C16` | Screen background |
| `panel` | `#F8F3E7` | `#2C241C` | Cards |
| `line` | `#D6C9AE` | `#4B3E31` | Hairlines, perforations |
| `text` | `#1C2A22` | `#F1E8D6` | Ink |
| `accent` | `#1E4D3A` hunter | `#3F7A5A` | You, primary buttons |
| `accentInk` | `#1E4D3A` | `#93C6A3` | Green text on the background |
| `brick` / `behind` | `#B5452B` | `#D0674B` / `#E58468` | Behind, record, small rules |
| `mustard` | `#D8A32E` | `#E2B24C` | Ready pins, stars |
| `pal` | `#C7702E` | `#E99A55` | Live partner (square) |
| `ghost` | `#8A8272` | `#A99C85` | Ghost (hollow, dashed) |

Fonts: Oswald (big numbers), Courier Prime (typewriter headings and body, chosen by the user; Newsreader and Bricolage were rejected), IBM Plex Mono (typewriter labels), Special Elite (zine screens), Caveat (margin notes). Use `makeStyles((c) => …)` and the kit in `src/components/kit.tsx` (Button, HoldButton, Tile, Ticket, Stamp, Title, Label, Segmented, Chip, SettingRow, Toggle).

### Marker legend (UI rule from page 2)
Shape and fill differ as well as colour, so colour-blind runners and runners in bright sun can tell them apart:
- **You:** forest green, solid circle
- **Ghost:** pale grey, hollow, dashed outline
- **Live pal:** orange, square

### Type and layout
- Big numbers carry the screen. The race gap (e.g. `+4.2s`) is the largest element on the run screen.
- Stats are shown as number with unit underneath (`3.42` / `km`).
- Cards have rounded corners and sit on `panel`; V1 tickets (perforated stub + serial number) for list items.
- Bottom tab bar: **Run · History · Sounds · You** (keep it).

### The 12 UI rules (page 2, summarised; follow them)
1. **One glanceable number: the gap.** Lead with seconds (`+4.2s`), coloured for ahead or behind, with metres underneath. Never only an ETA.
2. **Announce, then race.** Ghost races start at the route's start line after a heads-up ("Riverside Loop ghost in 200 m"), not silently mid-run.
3. **Audio is the main screen.** Cues and soundmarks **duck** the user's music, never stop it. Every in-run action needs an audio or headphone equivalent eventually.
4. **Fewer, better interruptions.** Only starred routes trigger ghost alerts. At most one soundmark every few hundred metres.
5. **Big targets.** In-run buttons are at least 72 px tall and sit in the bottom half. Ending a run needs **press and hold**.
6. **Locked pins tease, never spoil.** A locked clip shows distance, length, category and author, never the content. Three states: **locked, unlocked, heard**.
7. **Never show an empty map.** Seed with your own clips, a daily global pick and a "be the first here" prompt.
8. **Privacy zones on by default.** Ask for home and work during onboarding. Trim ghosts and route starts and ends around them.
9. **Speed gate.** Above about 25 km/h, pause clip drops and leaderboard credit and show "Looks like you're in a vehicle." This doubles as anti-cheat.
10. **Free safety, front and centre.** Safety-contact link one tap from the start screen. Report and block in every stranger lobby. Never paywalled.
11. **Instant result, then a share card.** Show "Ghost beaten by 6s" the moment the run ends.
12. **Lock screen is a second HUD.** Show the gap and next cue in an ongoing notification (Android) or Live Activity (iOS).

---

## 5. Screens to build

Build them roughly in this order. Match the PDF page layouts, but working beats pixel-perfect.

### Run tab: Home — BUILT (this order is fixed)
1. Header: greeting with day and time ("Tuesday, 6:12am"). Nothing on the right: no settings icon, no map.
2. Four stat tiles for this week (week_start setting): distance, runs, avg pace (moving time ÷ distance), avg run time. "—" with no runs.
3. Weekly goal: TIME by default ("3h 12m of 4h") or distance, with a progress bar; tap opens the goal sheet.
4. Weekly streak: consecutive weeks with the goal met. The current week counts once met; an unfinished week doesn't break it. Current and best.
5. **Run Solo** ("Race your past self") and **Run Together** ("Friends or a new running partner"), 72 px+.
6. "Drop something here" (sound, photo or note, no run needed).
7. Notifications at the bottom: latest 3 + View all. Only this area scrolls.

### In-run screen (PDF page 3)
- Header: "Racing on Riverside Loop", plus a menu.
- Subtitle "vs your PB ghost", then the **gap** in huge type, with "12 m ahead" under it.
- **Shared track** bar: a horizontal line showing route progress (`3.4 / 5.2 KM`) with markers for the ghost, you and your pal. Pal status line: "Maya is 3s ahead · live · Lisbon".
- Stats row: distance, pace /km, time.
- Upcoming soundmark card: "Soundmark in 80 m · Left by your PB ghost · Tip · 14s".
- Bottom buttons, each at least 72 px tall: **Drop clip**, **Cheer [pal]** (orange), **Hold to pause** (blue, press and hold).
- Solo runs use the same screen without the gap and shared track.

### Run summary (PDF page 10)
- Result banner: `+6s` "PB ghost beaten. New PB!", plus times and leaderboard move.
- Stats grid: distance, moving time, avg pace, best km, elevation gain, weather. Heart rate, cadence and kcal only when data exists.
- Pace vs ghost line chart.
- Splits table: km, your pace, ghost pace, cumulative gap (+ = ahead).
- "Soundmarks on this run": clips heard and dropped.
- Buttons: **Share card**, **Send ghost**.
- Footnote: "Start and end trimmed by your privacy zone".

### Map tab (PDF page 4)
- Full-screen dark Mapbox map with soundmark pins in three states: **locked, ready (in range), heard**.
- Filter chips: All · Tips · Story · Ambient · Night.
- Bottom sheet for the nearest locked clip: "A tip from @rin · Tip · 22s · unlocks within 30 m" with a **Guide me** button.
- Hotspot cards: "Bridge hotspot · 8 clips · 2 replies · 300 m · Haunted Lv 3".

### Route detail (PDF page 5)
- Name and stats (5.2 km · mostly flat · loop), Haunted level, ghost count, clip count.
- **Pick a ghost:** Your PB, Last run, Friend (with times).
- Leaderboard (top entries plus your position).
- Upcoming live runs on this route, with **Join**.
- Primary button: **Race your PB ghost**.

### Activities tab (PDF page 9)
- Period tabs: Week · Month · Year · All.
- Stat cards: time run, avg per week vs goal, avg per run, avg pace, distance, races.
- Bar chart: hours per week for the last 8 weeks, with a goal line.
- Recent runs list, each tagged by type (Ghost race, Matchup, Live with pal, Solo) with distance, time, pace and the result line.

### You tab — BUILT as the profile ("running passport")
Taped polaroid photo (or initials), name, nickname, bio (edit via `/profile-edit`), @handle, running since, partner count; totals (runs, distance, time, pace, longest, best streak); personal bests 1K/5K/10K/Half (fastest stretch inside any run); ghosts beaten, routes, pins dropped and found, runs together; running partners list.
**Settings** live behind the gear (`/settings`): Display, Training, Audio & haptics, Notifications, Privacy (default pin visibility, privacy zones), Account & security (`/security`: change email/password, delete this phone's data, log out), Safety, About, Developer.

### Built since the original brief
- Run Solo sheet: free run, or race a route (starred first) vs Best / Last / a specific run.
- Run Together: friends room (6-character code, lobby, host starts, synced 3-2-1) and new-partner matchup (distance, pace band, Ready / Skip / Report-block). Shared track; progress only, never coordinates. Mutual "Run again sometime?" creates a friend.
- Pause sheet: Resume · Drop a sound · Take a photo · Add a note · End run (hold).

### Later screens (do not build yet)
- Activities stats screen (page 9), Route detail with leaderboard (page 5), share card.
- Watch apps (page 12): need native watchOS and Wear OS apps. A much later phase.

---

## 6. Features and how to implement them

Build in phases. Each phase must work on the phone before starting the next.

### Phase 1: Tracking and run history (local only)
**What:** start, pause and stop a run. Record GPS in the background with the screen off. Draw the route live. Save runs locally and list them.

**How:**
- Use `expo-location` background location updates with an `expo-task-manager` task. Android must run a **foreground service** with an ongoing notification. That notification later becomes the lock-screen HUD (rule 12). Check the SDK 58 docs for the exact API.
- Sample about every 1–2 s or every few metres. Store `{lat, lng, timestamp, accuracy, speed, altitude}`.
- Filter bad points: drop points with poor accuracy and impossible jumps, and smooth with a light moving average or Kalman filter. Use Turf.js (`@turf/turf` or individual modules) for distance.
- Detect pauses (auto-pause when speed is near zero for a few seconds) and compute moving time separately from elapsed time.
- Store in SQLite (`expo-sqlite`), with tables `runs` (id, started_at, ended_at, distance_m, moving_time_s, type, route_id nullable) and `run_points` (run_id, t_offset_ms, lat, lng, accuracy, speed, alt).
- Draw the route with a Mapbox `ShapeSource` + `LineLayer` in the `you` colour.
- Stopping uses **press and hold** (rule 5).
- **Speed gate (rule 9):** above about 25 km/h, flag those segments and exclude them from leaderboards later.

**Done when:** an outdoor walk with the phone locked produces a clean route line, correct distance and time, and appears in Activities.

### Phase 2: Routes and ghost racing (local only)
**What:** save routes, race a previous run on the same route, show a live gap and play audio cues.

**How:**
- **Route detection:** after a run, compare its line to saved routes (start point within ~50 m, end point within ~50 m, similar length, and a similarity check such as average distance between sampled points). Following Apple Watch, a run becomes a "route" after it's been run twice. Users can also save a route manually.
- **Starred routes (rule 4):** only starred routes trigger ghost alerts.
- **Ghost choice:** PB, last run, or a specific date. A pacer ghost (fixed target pace) is a simple extra.
- **Announce, then race (rule 2):** near a starred route's start, show and speak "Riverside Loop ghost in 200 m". Start the race when the runner crosses the start line.
- **Replay:** at elapsed time `t`, the ghost's position is the interpolated point in its stored track at `t`. Compute progress along the route for both runners.
- **Gap:** seconds = time difference at the same distance along the route. Metres = distance difference at the same elapsed time. Show both (rule 1). Positive means ahead.
- **Audio cues:** speak updates with `expo-speech` (install with `npx expo install expo-speech`) at intervals and on lead changes ("You took the lead", "8 seconds behind"). Configure audio so cues **duck** other audio rather than stopping it (rule 3). Check `expo-audio`'s audio mode options in the SDK 58 docs.
- **Summary:** splits vs the ghost and an instant result banner (rule 11).
- Ghost marker style: pale grey, hollow, dashed.

**Done when:** you walk a route twice and the second time race the first, with a correct live gap, voice cues and a summary with splits.

### Phase 3: Soundmarks (local first, then backend)
**What:** record a short clip mid-run, pin it to the current spot, and unlock clips by proximity.

**How:**
- **Drop clip:** a big button in-run (and later a headphone gesture). Record with `expo-audio`, capped at about 30 s. Pin it to the current location with a category (Tip, Motivation, Ambient, Story, Music) and visibility (public, friends, one person).
- **Speed gate:** block drops above about 25 km/h.
- **Unlocking:** a clip unlocks within about 30 m. Use `expo-location` geofencing. **Platform limit:** iOS watches only 20 geofences per app, Android 100. Register the nearest N clips and refresh the set as the runner moves (e.g. every 500 m). During an active run, background location updates can do the proximity check directly too.
- **Playback ducks music** (rule 3), with at most one clip every few hundred metres (rule 4).
- **Pin states:** locked, ready, heard (rule 6). Locked pins show only metadata.
- **Seed content (rule 7):** a few clips of your own and a "be the first here" prompt where the map is empty.
- **Cross-layer:** a ghost carries the clips its runner dropped. When racing that ghost, those clips play at the same point on the route.

**Done when:** you drop a clip on one walk and it plays automatically when you pass the spot on the next.

### Phase 4: Backend and accounts (Supabase)
**What:** accounts, cloud sync of runs, routes and clips, friends, friend ghosts, leaderboards.

**How:**
- Supabase: Postgres + **PostGIS**, Auth and Storage (audio files).
- Tables: `profiles`, `routes` (PostGIS LineString), `runs`, `run_points` (or a compressed polyline per run), `soundmarks` (PostGIS Point, audio path, category, visibility, author, created_at), `soundmark_listens`, `friendships`, `route_stars`, `privacy_zones`.
- Enable Row Level Security on every table. Users write only their own rows. Visibility rules decide who can read soundmarks.
- Nearby clips: an RPC using `ST_DWithin`.
- Keep local SQLite as the offline source and sync when online.
- **Privacy zones on by default (rule 8):** onboarding asks for home and work. Trim the start and end of any shared run inside a zone. Never expose real coordinates to strangers.
- **Safety link (rule 10):** share live location with up to 3 contacts by link, no account needed. Free forever.

### Phase 5: Live layer
**What:** run with a friend by room code. Later, matchups with strangers.

**How:**
- Realtime via Supabase Realtime first, or a small Node.js + Socket.IO service with Redis if Supabase isn't enough.
- Each phone sends `{distance, pace, elapsed}` every 1–2 s. **Never send coordinates** to the other runner.
- Synced countdown so both start at zero. Both appear on the shared track bar (pal marker: orange square).
- Reconnect: keep tracking offline and catch up on reconnect.
- **Quick reactions / cheers:** a button sends a cheer that plays as a short sound for the pal.
- A finished live run saves as **one shared card** with both runners, and becomes two ghosts.
- **Matchup (pages 7–8):** a pace-band queue, elevation fairness, report and block in the lobby, a "Skip this runner" option. Build after room codes work.

### Later (out of scope for now)
Voice chat (LiveKit), ranked leagues, health integrations (Health Connect / Apple Health), a full headphone button mapping (check what Android actually exposes through media controls first, since some presses belong to the system or music app), badges, iOS Live Activities, and watch apps.

---

## 7. Cross-layer features (the product's edge)
These are what nobody else ships. Design data models so they're easy to add:
- A live run saves as two ghosts others can race.
- Ghosts carry their runner's soundmarks, which play at the same point on the route.
- Near a stranger's ghost: "Run this live with them next time?"
- "Haunted" routes: a level based on how many ghosts and clips the route holds.
- Route pages with ghosts, clips, leaderboard and upcoming live runs in one place.

---

## 8. Open questions (don't decide these alone; ask)
- Final app name.
- Whether ghosts and soundmarks are public by default or friends-only.
- Whether stranger matchups are worth the moderation and safety work.

---

## 9. Status and next steps

Done (Nov 2026): the full flow from launch to settings above, in commits per step. Known stubs and TODOs are marked `TODO(area)` in the code: auth stub security, push notifications, pin-nearby notifications (backend), photo/note/route sync, report/block moderation, a server clock for countdowns, safety contacts, iOS Live Activities.

Next candidates: Activities screen, Route detail + leaderboard, real-world testing of route matching, auto-pause and the Supabase realtime path with two phones.
