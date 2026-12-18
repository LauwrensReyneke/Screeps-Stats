# Screeps Stats

A dashboard for a Screeps colony. It reads the stats frame your bot writes
to **memory segment 0**, stores a history in SQLite, and shows:

- **Overview**, read top to bottom in a few seconds:
  - **the verdict**: "All clear" or what needs you (distressed rooms, attacks,
    decaying controllers, starved rooms, CPU over target, the boost chain,
    credits, a room whose upgrading keeps stopping although its budget allows
    its usual rate and no rebuild is running, with the cause when the bot
    reports it: no upgrader, waiting for energy, spawns busy). Each item opens its room or the view that shows it;
  - **six vital signs**: GCL, CPU (with the bucket), waste, energy, rooms and credits, each with
    its state in a word (OK, Watch, Act), its limit and its trend. A tile opens
    its view;
  - **every room** as a tile, worst first: its state and why, stored energy
    and its change, and the controller (upgrade rate against the 15 cap at
    RCL8, otherwise progress to the next level; the rate a room held over
    the last hour, since one 20-tick frame reads 0 while an upgrader is
    replaced), with its bank over the range
    as a sparkline, and its creeps: how many, and how many of each role as
    icons (a key above the tiles; a miner, lorry or upgrader the room lacks
    shows at 0 in red). A tile opens the room;
  - **what limits GCL**, ranked by the progress at stake;
  - **when**: what happens at the present rate, soonest first (the bucket
    empty, a room starved, credits at the reserve, the next RCL and GCL, a
    rebuild done), each with how steady its rate has been;
  - **since you last looked** (alerts new and resolved, rooms that changed
    state, settings, rebuild steps; a snapshot is kept in the browser when
    you leave the page) and **unusual now** (numbers far outside their own
    usual range: CPU by role, income, upgrading, waste, each room's bank,
    upgrading and CPU), also flagged on the vital and room tiles;
  - **this week vs last**: GCL and upgrading a tick, harvest, credits a day,
    CPU, bucket, creeps, rooms, spawns busy and upgrader time, each with its
    change, green when better and amber when worse. Rates come only from
    stretches the history recorded, and the share of each week recorded is
    shown (the history records only while the API server runs);
  - **every area**: one card per view with its verdict, its numbers, its
    trend and its biggest issue, which opens the section it is about.
- **Rooms:** an overview first, so the charts below are optional: healthy
  rooms, the bank and its change, RCL8 rooms upgrading at the cap (14 or
  more of 15), spawns ready; then **highlights**, the top rooms for each
  question (bank falling, bank growing, upgrading least, most CPU, levels
  next). A **map** of the rooms on the world grid, coloured by health, bank,
  upgrading or spawn time, with the remotes (active or paused), the next
  claim and rooms with hostiles. **Spawns and upgraders**: for each room, what
  its upgraders spent their time on (upgrading, waiting for energy, fetching,
  walking, getting boosted, recycling, travelling), how often it had no
  upgrader at all, and how busy its spawns were, worst upgrading first.
  **Value per room**: each room's upgrading a tick for each CPU a tick it
  costs (every room's upgrading adds to GCL), best first against the colony's
  average, and the share of its own income that reaches its controller; a
  room under half the average is flagged (below RCL8 it is also paying for
  its next level). Then a **health matrix** (every room against spawn fill, bank, bank
  trend, controller, harvest, towers, CPU and threat, coloured OK, Watch or
  Act with the value in each cell, worst room first); **rooms over time**, a
  heatmap of each room's bank, bank change, upgrade rate, spawn fill, spawns
  busy, upgrader time or CPU across the range; and every room in a sortable table: controller level with an ETA to
  the next RCL, spawn energy, stored energy and its trend, creeps, upgrade
  rate, room CPU and status. Select a room for its detail drawer.
- **Waste:** what the colony loses, in energy and in CPU, and to what:
  energy left in the sources, unaccounted, link losses, decay on the ground,
  creeps that die early; idle creeps and CPU thrown away at a full bucket;
  overhead (freight, repairs, creep CPU above the 0.2 floor, end-of-tick
  writes, collecting the stats). Where the sources' energy goes, the leaks
  ranked with why each happens and the rooms it happens in, the leaks over
  time, a room × cause heatmap, and idle creeps by role. Sources, decay, early deaths, idle
  runs and bucket overflow need the bot's waste metrics (ECO-37).
- **Systems:** an **overview** first: the costliest phases and roles, where
  code changes would save most (each role's own logic), the phases that grew
  over the range, and the rooms costing most. Then CPU usage against the
  limit and the 85% pixel gate, plus CPU **by role** (table and stacked
  history) and **by phase**, a heatmap of CPU by role or phase over the
  range (which one made a spike), and **intents and logic by role**: each
  role's CPU split into intents (0.2 each, which only fewer actions cut),
  shared room work, and logic (the bot's own code).
- **Growth** and **Economy:** GCL and the boost chain; where the energy comes
  from and goes; **where the credits go** (bought energy, minerals and
  boosts, power and ops, fees; sales by resource; the net a day, with the
  biggest cost and the setting that controls it); each room's **mineral**
  (left in the deposit, held against the keep, sold, and whether it is mined:
  no extractor, not mined and a stock not selling are flagged; a mineral the
  chain and the market have enough of shows as "enough held"); remote
  mining and the colony over time.
- **Controls:** the bot's strategy settings (bot `lib.strategy`, OPS-01):
  **suggested now** (the changes the colony's state calls for, each with
  its reason in numbers: CPU over its limit, credits running toward the
  reserve, rooms short of a buffer, RCL8 rooms held under the cap, a free
  GCL slot with claims off); **presets** (Save CPU, Push GCL, Bank energy,
  Save credits, Defaults) showing what each changes; **every setting** by
  area (CPU target, remote mining, pixels, bank per room, boost stock target,
  market buying, credit reserve, buy energy above, mine minerals, claims,
  automatic rebuilds and their wave) with its value and default; the
  **recent changes**; and **did it help?**: every change in the last 7 days
  (from here or typed at the game console) with the 6 hours before it against
  the 6 after: GCL and upgrading a tick, CPU, credits a day, banked energy and
  the bucket, a verdict (better, worse, mixed, measuring), and a warning when
  two changes share a window or the history barely covers it.
  Each change shows exactly what it does and the console command before it
  is sent; on a server where actions are off, it gives the command to copy.
- **Layout:** the **migration** onto modular plans across all rooms: one
  block per room coloured by its step (planned, banking, moving, done), the
  rooms rebuilding now with their rate, ETA and whether they have stalled (no
  change for 2 hours); **what is left to move**, a room × phase grid in the
  rebuild's removal order with the phase in progress marked and the energy
  each room costs; and **migration over time**, each room's step across the
  range. Then each room's modular plan as a map (*Changes*: kept, removed
  and built; *Plan*; *Now*), where its rebuild stands, what moving costs and
  saves, the CPU pilot, and buttons to start, pause, resume or stop a room's
  rebuild and to show its plan in the game.

Every heatmap can switch to a plainer chart (remembered per chart): the
health matrix to a **list** of what is not OK, room by room; rooms and CPU
over time to **lines**, one per row with its value now and its change; waste
by room and the migration's structures left to stacked **bars**.

Each view tab carries its state (a count, or an amber or red dot), so a
problem shows before the view is opened, and hovering a tab shows its
verdict and numbers without opening it. **Search** (Cmd/Ctrl+K or `/`) goes
to any view, section, room, room plan, setting or suggestion. Every time
chart marks what happened in the range: settings changed (from here or the
console), rebuild stages, levels. A room's drawer holds its whole picture:
state and why, its alerts, forecasts and unusual movements, budget, bank
against target, waste and harvest, and its rebuild. Each detail view leads with its
answer in a sentence and its headline numbers; long views have a bar to jump
between their sections, and panels that rarely change (power, colonisation,
memory) fold to one line until opened. Keys: `1`–`8` switch views, `R`
refreshes.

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
│       ├── App.vue               # data loading and layout
│       ├── components/           # header, verdict, vital tiles, room grid, panels, rooms table, room drawer
│       └── lib/
│           ├── apex.js           # ApexCharts defaults (Karla, light grid)
│           ├── derive.js         # ETAs and alerts
│           ├── health.js         # one state per room and per area (OK / Watch / Act)
│           ├── waste.js          # energy and CPU lost, by cause and room
│           ├── migration.js      # the rebuild onto modular plans: steps, what is left, stalls
│           ├── status.js         # the OK / Watch / Act rules, shared with /api/summary
│           ├── strategy.js       # the bot's settings, presets, checks and suggestions (OPS-01)
│           ├── forecast.js       # when things happen at the present rate
│           ├── anomaly.js        # numbers far outside their usual range
│           ├── events.js         # what happened, marked on the time charts
│           ├── changes.js        # since you last looked
│           ├── summary.js        # /api/summary: the colony as one object, and as text
│           ├── format.js         # number and time formatting
│           └── prefs.js          # UI preferences in localStorage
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
