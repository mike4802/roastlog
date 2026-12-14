# RoastLog

A minimalist, browser-based coffee roast console built with React, TypeScript, Vite, Tailwind CSS, and uPlot.

## What This App Is

RoastLog (`roast-logger`) is a client-side web application for logging, visualizing, and replaying coffee roasts in real time:

- **Live Console**: Real-time Bean Temperature (BT), Environmental Temperature (ET), and Rate of Rise (RoR) charting powered by `uPlot`, with milestone stamping (Charge, Turning Point, Dry End, First Crack, Second Crack, Drop), phase/development-time-ratio metrics, and Ghost Roast curve overlays.
- **Multiple Telemetry Sources**:
  - **Artisan `.alog` Simulator** (`alog-sim`): Replays bundled sample profiles (`public/samples/*.alog`) or uploaded `.alog` files at 1x or accelerated speeds.
  - **Raspberry Pi Pico (Web Serial)** (`pico-serial`): Connects over USB CDC Serial at `115200` baud expecting newline-delimited JSON.
  - **Phidget 1048_2 (WebUSB)** (`phidget-1048`): Zero-driver WebUSB connection to a Phidget 1048_2 4-input thermocouple interface (Type K, `CH0` = BT, `CH1` = ET).
- **Bean Library & Roast Archive**: Browse green coffee bean records and review completed roast logs.
- **Customization**: `tokyo-night` (default) and `tokyo-day` themes, `°F` / `°C` temperature unit switching, configurable RoR window/EMA smoothing, and a debug telemetry toggle.

## Requirements

- **Browser**:
  - Any modern browser for the **Artisan `.alog` Simulator**.
  - **Google Chrome** or **Microsoft Edge** (Chromium-based) for live hardware telemetry (**Web Serial** or **WebUSB**).
  - **Secure Context**: Web Serial and WebUSB only work over `https://` (or `http://localhost` during local development).
- **Build & Dev Tooling**:
  - **Node.js** (modern LTS; tested on Node v26) and **npm**.

## TL;DR — Get It Running

```bash
git clone git@github.com:mike4802/roastlog.git
cd roastlog
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`), leave the source set to **Artisan .alog Simulator** (or choose your hardware source in Chrome/Edge), and click **Connect**.

## Building & Distributing

RoastLog compiles to a 100% static client-side bundle with no backend required.

### Build

```bash
npm run build
```

This runs TypeScript project compilation (`tsc -b`) followed by `vite build`, outputting production assets to `dist/` (`dist/index.html`, `dist/assets/`, and `dist/samples/`).

To verify the production bundle locally before deploying:

```bash
npm run preview
```

### Distribute

Deploy the contents of `dist/` to any static hosting provider **over HTTPS** (required for WebUSB and Web Serial):

- **Cloudflare Pages / Vercel / Netlify / GitHub Pages**:
  - **Build command**: `npm run build`
  - **Output / publish directory**: `dist`
- **Subpath hosting note** (e.g., `https://<user>.github.io/roastlog/`): Set `base: '/roastlog/'` in `vite.config.ts` before building so `/samples/*.alog` and asset URLs resolve under the subpath.
- **Self-hosted**: Serve `dist/` from Nginx, Caddy, or an S3 + CloudFront bucket over HTTPS.

### Local LAN Hosting with Docker Compose (HTTPS via Caddy)

A [compose.yaml](compose.yaml) and [Caddyfile](Caddyfile) are included to serve `dist/` over HTTPS (`8443`) and redirect HTTP (`8080`) using `caddy:alpine` with `restart: unless-stopped` (so Docker Desktop automatically starts it on launch/reboot):

```bash
npm run build
docker compose up -d
```

- Access locally at `https://localhost:8443` or from other devices on your LAN at `https://<this-machine-ip>:8443` (ports `8443`/`8080` avoid macOS Docker Desktop's privileged-port LAN reset on `< 1024`).
- Whenever you make code changes, run `npm run build` again—Caddy serves `./dist` directly, so no container rebuild is needed.
- **First-time HTTPS cert on LAN**: Caddy's `tls internal` uses a self-signed local CA. You can accept the browser warning on first visit, or export Caddy's root certificate once and trust it on your devices for a clean HTTPS lock:
  ```bash
  docker cp roastlog:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
  ```

---

## Developer Guide

### 1. Local Setup

1. Ensure **Node.js** and **npm** are installed (`node -v && npm -v`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite dev server with hot module replacement:
   ```bash
   npm run dev
   ```
4. If testing **Phidget 1048_2 (WebUSB)** or **Raspberry Pi Pico (Web Serial)**, open the dev URL (`http://localhost:5173`) in **Chrome** or **Edge**.

### 2. Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check (`tsc -b`) and build the production bundle into `dist/` |
| `npm run preview` | Serve the `dist/` production build locally |

### 3. Project Structure

```text
├── index.html                  # App shell & default theme (data-theme="tokyo-night")
├── public/samples/             # Bundled .alog sample profiles served at /samples/*.alog
├── src/
│   ├── App.tsx                 # Main application state, session loop, and views
│   ├── main.tsx                # React entry point
│   ├── index.css               # Tailwind CSS v4 & theme CSS variables
│   ├── components/             # UI components (Header, RoastChart, TelemetryStrip, MilestoneBar, BeanLibraryView, RoastArchiveView)
│   ├── telemetry/              # TelemetrySource implementations & parsers
│   │   ├── types.ts            # TelemetrySource, TelemetryReading, TelemetryStatus interfaces
│   │   ├── AlogReplaySource.ts # .alog file simulator
│   │   ├── alogParser.ts       # Artisan .alog parser
│   │   ├── PicoSerialSource.ts # Web Serial (115200 baud NDJSON)
│   │   ├── Phidget1048Source.ts# WebUSB driver for Phidget 1048_2
│   │   ├── thermocoupleK.ts    # Type-K thermocouple voltage-to-°C conversion
│   │   └── debug.ts            # Debug logging toggle (persisted in localStorage)
│   ├── types/roast.ts          # Domain types (BeanRecord, RoastRecord, RoastMilestones, SEED_BEANS)
│   └── utils/roastMath.ts      # Temperature conversion, RoR smoothing, and phase metrics
├── tsconfig.app.json           # Strict TypeScript config (noUnusedLocals, noUnusedParameters)
└── vite.config.ts              # Vite + React + Tailwind v4 configuration
```

### 4. Adding or Modifying Telemetry Sources

All telemetry inputs implement `TelemetrySource` in `src/telemetry/types.ts` and are registered in `src/App.tsx`. To inspect raw packet/parser logs during development, enable the **Debug** toggle in the header (persists `roastlog:debug=true` in `localStorage`) and open DevTools Console.

### 5. Before Committing Changes

Run the full type-check and production build to catch strict TypeScript errors (`strict`, `noUnusedLocals`, `noUnusedParameters`) and bundling issues:

```bash
npm run build
```
