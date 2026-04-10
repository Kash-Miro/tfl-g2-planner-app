# TfL Underground — Even Realities G2 Plugin

Live London Underground status, favourite stations, and journey planning
on your G2 glasses — controlled with the R1 ring or G2 temple touchpads.

---

## What it does

| Screen | What you see |
|---|---|
| **Home** | All tube/Elizabeth/DLR/Overground line statuses, auto-refreshes |
| **Favourites** | Status for your watched lines + your saved stations |
| **Route picker** | Scrollable station list to pick From and To |
| **Route results** | Journey legs, times, duration — toggle quickest vs fewest stops |
| **Settings** | Set refresh rate, pick watched lines, manage favourite stations |

---

## Controls (R1 ring or G2 touchpads — same gestures)

| Gesture | Action |
|---|---|
| Swipe up / down | Scroll through lists |
| Single press | Confirm / go forward |
| Double press | Go back / toggle mode |

---

## First-time setup (step by step)

You will need: a computer, Node.js, and your G2 glasses + phone.

### Step 1 — Install Node.js

Download from https://nodejs.org — choose the "LTS" version.
After installing, open a terminal and check it worked:

```
node --version
```

You should see something like `v20.x.x`.

### Step 2 — Get a TfL API key (free)

1. Go to https://api-portal.tfl.gov.uk
2. Click **Sign Up** and create a free account
3. After logging in, click **Products** in the top menu
4. Subscribe to the **500 Requests** plan (free)
5. Click **Profile** — you'll see your `app_key`
6. Copy it — you'll need it in the next step

### Step 3 — Set up the project

```bash
# 1. Install dependencies
npm install

# 2. Create your .env file
cp .env.example .env
```

Open `.env` in any text editor and replace `your_tfl_app_key_here` with
the key you copied from the TfL portal.

### Step 4 — Install the Even Realities tools

```bash
# Install the simulator (lets you preview without glasses)
npm install -g @evenrealities/evenhub-simulator

# Install the CLI (for deploying to glasses)
npm install -D @evenrealities/evenhub-cli
```

### Step 5 — Run in the simulator

```bash
# Terminal 1: start the dev server
npm run dev

# Terminal 2: start the simulator
npm run sim
```

The simulator opens a window showing what the glasses display would look like.
You can click the touchpad buttons in the simulator to test navigation.

### Step 6 — Test on real glasses

Make sure your phone has the **Even Realities App** installed and your
glasses are paired and connected.

Find your computer's local IP address:
- Mac: System Settings → Wi-Fi → Details
- Windows: `ipconfig` in Command Prompt
- Linux: `ip addr`

Then run:

```bash
npx evenhub qr --url "http://YOUR_IP:5173"
```

A QR code appears in the terminal. Open the Even Realities App on your
phone and scan it. Your app loads on the glasses with live reload.

### Step 7 — Package and deploy

When you're happy with the app:

```bash
npm run build
npm run pack
```

This creates `tfl-g2.ehpk`. Upload it to https://evenhub.evenrealities.com
to install it as a private build on your own devices.

---

## Project structure

```
tfl-g2/
├── src/
│   ├── main.ts              # App entry, navigation, input routing
│   ├── tfl.ts               # TfL API calls (line status, journey planner)
│   ├── storage.ts           # Settings persistence via SDK local storage
│   └── screens/
│       ├── home.ts          # All lines status
│       ├── favourites.ts    # Watched lines + fav stations
│       ├── routePicker.ts   # Station picker list
│       ├── routeResults.ts  # Journey legs and timing
│       └── settings.ts      # Settings menu
├── index.html               # WebView entry point
├── app.json                 # Even Hub manifest (for packaging)
├── package.json
├── vite.config.ts
├── tsconfig.json
└── .env.example             # Copy to .env and add your TfL key
```

---

## Customising your experience

### Change your favourite stations

Open the app → navigate to **Settings** (double press from Home) →
scroll down to **Fav Stations** → press any station to toggle ★.

### Change watched lines

In **Settings**, scroll to **Watched Lines** and press any line to toggle.
Watched lines appear at the top of the Home screen.

### Change refresh rate

First item in Settings → press to cycle: 1 / 2 / 5 / 10 / 30 minutes.

---

## TfL API endpoints used

| Purpose | Endpoint |
|---|---|
| All line statuses | `GET /Line/Mode/tube,elizabeth,dlr,overground/Status` |
| Specific line status | `GET /Line/{ids}/Status` |
| Journey planning | `GET /Journey/JourneyResults/{from}/to/{to}` |
| Station search | `GET /StopPoint/Search?query={q}&modes=tube,...` |

All calls go through the phone (not the glasses). The free TfL tier gives
500 requests/day, which is plenty for personal use (the app uses ~1 call
per refresh cycle).

---

## Troubleshooting

**"Failed to load" on the glasses**
→ Check your TfL API key in `.env`. Test it in a browser:
`https://api.tfl.gov.uk/Line/Mode/tube/Status?app_key=YOUR_KEY`

**Glasses not showing anything**
→ Make sure the Even Realities App is open on your phone and the glasses
are connected (solid indicator light). Re-scan the QR code.

**Simulator doesn't open**
→ Run `npm run dev` first, then `npm run sim` in a separate terminal.

**TypeScript errors**
→ Run `npm install` to make sure all dependencies are installed.

---

## Extending the app

Some ideas for what to add next:

- **Arrivals board** — use `/StopPoint/{id}/Arrivals` to show next trains
  at a specific station
- **Service alerts push** — poll every minute and use `textContainerUpgrade`
  to flash when a new disruption appears
- **Nearby stations** — use the IMU or phone location + `/StopPoint` geo
  search to show the closest stations
- **Saved routes** — store From/To pairs and jump straight to results
