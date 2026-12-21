# Screeps Stats

A dashboard for a Screeps colony. It reads the stats frame your bot writes
to **memory segment 0**, stores a history in SQLite, and shows:

Five views watch the colony; two, under **Act**, change it.

- **Overview**, read top to bottom in a few seconds:
  - **the verdict**: "All clear" or how many things need you. One list
    decides it, and the tab badge, the tab preview and notifications count
    the same list;
  - **four decision metrics**: GCL progress an hour, CPU, energy banked a
    tick and credits, each with its change over the range and a gauge that
    names what its arc measures (GCL: progress to the next level; CPU:
    against the limit, target and pixel gate ticked; energy: the share of
    income reaching controllers; credits: days of runway to the 1M reserve,
    on a month's arc). Selecting one puts it on the chart;
  - **needs attention**: alerts, forecasts close enough to act on and the
    setting changes the colony calls for, worst first. Each row opens its
    room or view; a suggestion applies from the row (through the same
    confirm as Controls); any row can be snoozed (an hour, 4 hours, a day)
    or acknowledged until it changes or gets worse, and set-aside rows wait
    in their own list. Below 1280px wide the list comes before the chart;
  - **the chart** of the selected metric, with the lines that decide
    something (target, limit, reserve; one far off the data is named
    "off-scale" rather than flattening it) and what happened marked on the
    time axis;
  - **rooms to look at**: only the rooms that are not OK (or "all healthy");
  - folded: **what limits GCL**, **coming up** (what happens at the present
    rate, soonest first), **what moved** (since you last looked, and numbers
    far outside their usual range) and **this week vs last**.
- **Rooms:** the headline (healthy, banked and which way, RCL8 rooms at the
  cap, spawns ready, as gauges), then **every room in one sortable table**
  with two column modes: *Summary* (controller with an ETA, spawn energy,
  upgrading, CPU, bank and its change, creeps and missing roles) and
  *Vitals* (spawn fill, bank, bank trend, controller, harvest, towers, CPU
  and threat, each a status cell with its value: the old health matrix).
  The sort lives in the URL. On a phone the rows stack as cards. Below it,
  **room by room**, one at a time: the **map** on the world grid (health,
  bank, upgrading or spawn time; remotes, couriers, the next claim,
  hostiles), each room **over time** against its target or the cap,
  **upgraders** (what their time went on, spawns busy) and **value per CPU**.
- **Growth:** GCL and the boost chain, power and colonisation.
- **Economy:** where the energy comes from and goes; **energy lost** (left in
  the sources, unaccounted, links, decay; used, overhead and lost against
  income; leaks ranked with why and where; over time; by room and cause);
  **where the credits go** (bought energy, minerals and boosts, power and
  ops, fees; sales by resource; the net a day, with the biggest cost and the
  setting that controls it); each room's **mineral**; room policy, buffers,
  remote mining and the colony over time.
- **Systems:** an overview (costliest phases and roles, where code changes
  would save most, what grew, the rooms costing most), CPU against the limit
  and pixel gate by role and by phase, CPU over time, **CPU lost** (idle
  creeps, early deaths, a full bucket, overhead), intents and logic by role,
  and Memory.
- **Act · Controls:** the bot's strategy settings (bot `lib.strategy`,
  OPS-01): **suggested now**, **presets** (Save CPU, Push GCL, Bank energy,
  Save credits, Defaults), **every setting** by area with its value and
  default, the **recent changes**, and **did it help?**: every change in the
  last 7 days with the 6 hours before it against the 6 after, a verdict, and
  a warning when two changes share a window or the history barely covers it.
  Every change opens a confirm dialog with exactly what it does and the
  console command before it is sent; on a server where actions are off, it
  gives the command to copy.
- **Act · Layout:** the **migration** onto modular plans across all rooms
  (each room's step, rate, ETA and stalls), **what is left to move** by room
  and phase, **migration over time**, and each room's plan as a map
  (*Changes*, *Plan*, *Now*) with what moving costs and saves, the CPU
  pilot, and buttons to start, pause, resume or stop a room's rebuild.

Every view carries its state on its tab (a count, or an amber or red dot),
and hovering a tab shows its verdict without opening it. **Search**
(Cmd/Ctrl+K or `/`) goes to any view, section, room, room plan, setting or
suggestion. Every time chart marks what happened in the range: settings
changed, rebuild stages, levels. A room's drawer holds its whole picture.
Each detail view leads with its answer in a sentence and its headline
numbers; long views have a bar to jump between sections; panels that rarely
change fold to one line.

**Trends and deploys:** every line is drawn smooth without passing the
data (monotone curves; counts and credits as steps). Economy charts credits
by cause, energy in and out, and remote mining's energy per CPU over the
range; Systems charts Memory, creeps and CPU a creep, and **creep logic by
branch**: what each role's own decisions cost a run, over time (stored with
every frame), and each room's lorry runs by branch. Each deploy of the bot
(its commit, from the deploy's `lib.build`) is marked on every time chart and
judged in **Did it help?** like a setting, with the branches whose logic it
moved most. The Overview's chart can draw the period before the range as a
faint dashed line, and Rooms over time can put each room on its own scale.

**Links:** the URL says what is on screen, so any state can be linked,
survives a reload and walks back with the browser's Back:
`#rooms/W57S27?sort=stored.desc&section=sec-table` (view, open room, the
rooms table's sort, a section). An old `#waste` link opens Economy at
energy lost.

**Freshness:** the header shows how old the snapshot is (when the API read
the game, not when the browser asked) and turns to *Stale*, with the reason,
when the API serves a cached snapshot or the last refresh failed. Polling
pauses while the tab is hidden and backs off after errors. If history fails
to load, the page says so (and offers a retry) instead of showing empty
charts.

Keys: `1`–`7` switch views, `R` refreshes, `j`/`k` or the arrows move in the
attention list, arrows move between heatmap cells.

**Notifications:** the bell in the header turns on a browser notification
for each alert that turns to Act, so the dashboard can sit in a background
tab (alerts already on screen when it is turned on are not repeated). For a
phone, set `NOTIFY_URL` on the local server: each poll posts new Act alerts
there as plain text (an [ntfy](https://ntfy.sh) topic works as is).

Your Screeps token never reaches the browser: every Screeps call goes
through the API functions.

```
Browser ──► /api/stats   ──► Screeps API (memory segment 0)
        ──► /api/history ──► SQLite (local file, or Vercel Blob)
```

---

## Project structure

```
.
├── api/
│   ├── stats.js        # fetch segment 0, normalise, persist a snapshot
│   ├── history.js      # range queries, downsampled server-side
│   ├── summary.js      # the colony for an agent, from the dashboard's own lib
│   ├── health.js       # liveness
│   └── _db.js          # SQLite schema, migrations, queries
├── dashboard/          # Vue 3 + Vite + Tailwind
│   └── src/
│       ├── App.vue               # the shell: header, routing (URL hash), one view, drawer, search, confirm
│       ├── views/                # Overview, Rooms, Growth, Economy, Systems, Act: Controls and Layout
│       ├── composables/
│       │   ├── useColonyData.js      # fetching, polling (paused when hidden, backoff), snapshot age
│       │   ├── useColonyStatus.js    # every verdict: meters, alerts, the attention list, KPIs, tab states
│       │   ├── useViewSummaries.js   # each view's sentence, tiles, sections and (on hover) tab preview
│       │   ├── useStrategyActions.js # the shared confirm-and-send for setting changes
│       │   ├── usePalette.js         # search items
│       │   └── useNotify.js          # browser notifications
│       ├── components/           # header, KPI cards, gauges, chart, attention list, rooms table, panels, drawer
│       └── lib/                  # pure functions, shared with /api/summary; tests in lib/__tests__
│           ├── derive.js         # ETAs, alerts, and the one bank and RCL8-cap definition
│           ├── format.js         # numbers and times: one locale, missing prints as —
│           ├── route.js          # the URL hash: view, room, sort, section
│           ├── roomVitals.js     # each room against each vital (the rooms table's Vitals mode)
│           ├── scale.js          # chart axis bounds that hold still between refreshes
│           ├── charts.js         # the one ApexCharts build (core + line, area, bar, legend, annotations)
│           ├── apex.js           # ApexCharts defaults and event marks
│           ├── tokens.js         # room-map colours
│           ├── health.js         # one state per room (OK / Watch / Act)
│           ├── status.js         # the OK / Watch / Act rules, shared with /api/summary
│           ├── waste.js          # energy and CPU lost, by cause and room
│           ├── migration.js      # the rebuild onto modular plans
│           ├── strategy.js       # the bot's settings, presets, checks and suggestions (OPS-01)
│           ├── forecast.js, anomaly.js, events.js, changes.js, summary.js, prefs.js, ...
├── server.js           # local Express wrapper around api/*.js
└── vercel.json
```

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `SCREEPS_TOKEN` | yes | Screeps API token (Account → Auth Tokens) |
| `SCREEPS_API_BASE_URL` | yes | `https://screeps.com`, or a private server URL |
| `SCREEPS_SHARD` | no | shard name, default `shard0` |
| `BLOB_READ_WRITE_TOKEN` | Vercel only | stores the SQLite history in Vercel Blob; leave unset locally |
| `STATS_POLL_MS` | no | local server only: records a history snapshot this often even with no dashboard open, default `120000` (2 min); `0` turns it off |
| `NOTIFY_URL` | no | local server only: each poll POSTs every alert newly at Act here as plain text (an ntfy topic URL, or any URL that takes a text POST); off when unset |

```bash
cp .env.example .env   # then fill in your values; never commit .env
```

---

## Local development

```bash
npm install     # API packages
npm run setup   # creates .env from the example, installs the dashboard's packages
npm run dev     # API on :8080 and UI on :8000
```

Open **http://localhost:8000**. Locally, history is written to
`data/screeps-history.db`, which is git-ignored.

To run a second copy alongside (for example, to try changes without
stopping the first):

```bash
PORT=8081 node server.js
cd dashboard && API_PORT=8081 npx vite --port 8001
```

A snapshot is stored whenever `/api/stats` reads a new stats frame: at most
once a minute, and only while the dashboard (or something else) is polling.

Checks, in `dashboard/`:

```bash
npm test        # Vitest: the lib/ functions the dashboard and /api/summary share
npm run lint    # ESLint with eslint-plugin-vue
npm run check   # lint, test and build
```

---

## API

| Endpoint | Returns |
|---|---|
| `GET /api/stats` | latest normalised frame |
| `GET /api/history?since=<ms>&points=<n>` | global series for the range, folded into about `n` time buckets |
| `GET /api/history?since=<ms>&points=<n>&scope=rooms` | `{ rooms: { W1N1: [...] } }`, every room in one response |
| `GET /api/history?scope=compare[&days=7]` | this window against the one before: GCL and upgrading a tick, credits a day, CPU, bucket, creeps, rooms, harvest, spawns busy, upgrader time, and the share of each window recorded |
| `GET /api/history?scope=impact[&days=7&hours=6]` | every change in the last `days` (settings, presets and rebuild commands from the dashboard or the console) with the `hours` before it against the `hours` after |
| `GET /api/history?room=W1N1&limit=<n>` | legacy: newest raw rows |
| `GET /api/layout?room=W1N1` | the room's terrain, structures now, modular plan (segment 40) and the rebuild diff; cached (terrain forever, plans 5 min, objects 90 s) |
| `GET /api/action` | `{ enabled }`: whether game actions work from here |
| `POST /api/action` `{ action, room }` | runs one fixed command in the game through the Screeps console API: `start`, `pause`, `resume`, `stop`, `preview` (a room), `pauseAll`, `resumeAll` |
| `POST /api/action` `{ action: 'set', key, value }` | a strategy setting (`strategy.set`); the key from the list in `dashboard/src/lib/strategy.js`, the value checked against its type and range |
| `POST /api/action` `{ action: 'preset', name }` / `{ action: 'reset', key? }` | a preset, or a setting (or all) back to its default |
| `GET /api/action?log=1` | whether actions are on here, and the last commands sent (kept in SQLite) |
| `GET /api/summary?range=6h` | the colony in one object for an agent: verdict and state by area, what to look at first, alerts, vitals, what limits GCL, waste, the migration, settings and suggested changes, forecasts, unusual movements, where the credits go, minerals, this week against the last, value per room, recent changes and whether they helped, every room (with its upgrader time and spawns busy); `range` is `1h`, `6h` (default), `24h`, `7d` or `30d` |
| `GET /api/summary?format=text` | the same as plain text, look-at-first on top |
| `GET /api/health` | `{ ok: true }` |

`since=0` means all history. Within each bucket:

- gauges (CPU, energy, creeps) are averaged;
- levels and counters (tick, GCL, RCL, credits) take the bucket's last value;
- per-role CPU and phases are averaged per key.

### Game actions

The Layout view's buttons call `POST /api/action`, which sends the bot's own
`layout.*` console command; the bot's safety gates still decide what happens.
Only the fixed actions above are sent, with a validated room name. They need
a token with the console permission, and they are on only:

- on the local server (`npm run dev`), for requests from this machine, as
  JSON, from a localhost page: so neither the network nor another website can
  start a rebuild;
- on a deployment, if `GAME_ACTIONS_KEY` is set and the request carries it in
  an `X-Actions-Key` header. Without it, the view shows the console commands
  to copy instead.

---

## The stats frame (segment 0)

The bot writes one JSON object to `RawMemory.segments[0]` every 20 ticks.
Anything missing is treated as zero or empty.

```js
{
  tick, ts,
  cpu: { used, limit, bucket, start },
  phases: { creeps: 14.2, spawns: 0.6, ... },          // CPU per main-loop phase
  roles: { miner: { count, cpu, cpuPer }, ... },       // CPU per creep role
  cpuPerCreep, creepCount, roomCount, memoryBytes,
  global: {
    gcl: { level, progress, progressTotal }, credits, pixels,
    waste: {                                             // lib.waste (ECO-37)
      ticks, cpuOverflow,                                // CPU a tick lost at a full bucket
      early: { creeps, energy, roles },                  // creeps that died with life left
      idle: { lorry: { runs, idle, idleCpu }, ... },     // runs that neither moved nor acted
    },
    creditFlow: {                                        // lib.credits (ECO-45), credits a tick
      energyBuy, boostBuy, powerBuy, otherBuy, sales,
      other,                                             // what transactions do not explain: fees, pixels
      net, sold: { O: 4.2, ... }, samples, missed,
    },
  },
  rooms: {
    W1N1: {
      shard, owned, rcl,
      energyAvailable, energyCapacityAvailable,
      storageEnergy, terminalEnergy,
      creepCount, spawnCount, creepsByRole: { miner: 2, ... },
      controllerProgress, controllerProgressTotal, ticksToDowngrade,
      safeMode, safeModeAvailable,
      hostiles, hostileOffence,
      distress: ['no miner for 400 ticks', ...],         // health watchdog reasons
      creeps, spawns, defense, towers, links, planner,   // room CPU by phase
      sources, harvestCap, dropped, decay,               // waste inputs (ECO-37)
      spawnBusy,                                         // share of spawn-ticks spawning (ECO-45)
      upgraders: { upgrade: 0.8, wait: 0.2, ... },       // upgraders doing each act on an average tick
      mineral: { type, amount, regen, stock, keep, wanted, extractor },
    },
  },
}
```

---

## Deploy to Vercel

```bash
vercel          # first deploy; vercel.json builds dashboard/ and deploys api/*
vercel --prod
```

Set `SCREEPS_TOKEN`, `SCREEPS_API_BASE_URL`, `SCREEPS_SHARD` and
`BLOB_READ_WRITE_TOKEN` under Project → Settings → Environment Variables.
`dashboard/dist` is built on deploy and not committed.

---

## Tech stack

| Layer | Tech |
|---|---|
| UI | Vue 3, Vite, Tailwind CSS (light theme), Karla (self-hosted via Fontsource) |
| Components | Headless UI (tabs, listbox, radio group, switch, popover, dialog) |
| Icons | Font Awesome (solid) |
| Charts | ApexCharts (`vue3-apexcharts`) |
| API | Vercel serverless functions (Node), Express locally |
| Storage | SQLite (`better-sqlite3`), in Vercel Blob when deployed |
