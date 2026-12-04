# Project Specification: Minimalist Coffee Roast Logger & Bean Catalog

## 1. Vision & Core Philosophy

A fast, zero-bloat, local-first web application built in React for logging real-time coffee roast telemetry from a Raspberry Pi Pico thermocouple sensor and cataloging roast profiles across green coffee beans.

* **Purpose-Built:** Replaces heavy desktop tools (e.g., Artisan) with only the critical roasting KPIs—specifically Bean Temperature (BT), Rate of Rise (RoR), and phase timing.
* **Zero-Backend Architecture:** Runs directly in Chromium browsers using the Web Serial API—no local Python/Node serial bridges required.
* **Data Sovereignty & Longevity:** All roast logs and bean records use human-readable, self-contained, versioned JSON schemas with plain-text export/import so any future app can ingest the dataset trivially without database migrations or proprietary lock-in.

---

## 2. System Architecture & Hardware Contract

### 2.1 Raspberry Pi Pico (Sensor Broadcaster)

* **Hardware:** Raspberry Pi Pico wired to a thermocouple amplifier (e.g., MAX6675 or MAX31855) via SPI, flashed with MicroPython (`main.py`).
* **Transport:** USB CDC Serial (`115200` baud, 8N1).
* **Wire Protocol:** Newline-delimited JSON (`\n`) emitted once every `1000ms` (1 Hz).

  ```json
  {"temp": 204.5, "unit": "C"}
  ```

  *(Optional error field if probe disconnects: `{"error": "OPEN_CIRCUIT"}`)*

### 2.2 Browser Runtime (React + Web Serial)

* **Target Browser:** Google Chrome / Chromium-based browsers (desktop Linux, macOS, Windows).
* **Serial Reader Service:**
  * Triggered by explicit user click (`navigator.serial.requestPort()`).
  * Uses `TextDecoderStream` + line-buffer splitter so partial USB byte chunks are reassembled cleanly on `\n` before `JSON.parse()`.
  * Handles hot-reload/unmount cleanup gracefully to prevent locked `/dev/ttyACM*` ports.

---

## 3. Signal Processing & Roasting KPIs

### 3.1 Rate of Rise (RoR) Calculation

* **Unit:** Degrees per minute (`°C/min` or `°F/min`, user-selectable global unit).
* **Smoothing Algorithm:** To eliminate 0.25°C thermocouple quantization spikes, compute RoR using a **30-second sliding delta** (configurable 15s / 20s / 30s window) combined with an optional Exponential Moving Average (EMA) filter:

  $$
  \text{RoR}_t = \left(T_t - T_{t - \Delta t}\right) \times \frac{60}{\Delta t}
  $$
* **Display:** Plotted at 1 Hz resolution alongside Bean Temperature on a dual-axis live chart.

### 3.2 Roast Milestones & Phase Metrics

One-click buttons and single-key keyboard shortcuts stamp timestamps (in seconds from Charge) and temperature values:

1. **Charge (`C` / `1`):** Bean drop into roaster (`t = 0`).
2. **Turning Point (`T` / `2`):** Lowest BT recorded after Charge (auto-detected with manual override).
3. **Dry End / Yellowing (`D` / `3`):** End of drying phase (\~150°C / 300°F).
4. **First Crack (`F` / `4`):** Start of exothermic first crack; automatically begins live **Development Time (DT)** and **Development Time Ratio (DTR %)** counters.
5. **Second Crack (`S` / `5`):** Optional marker for darker roasts.
6. **Drop (`Space` / `Enter`):** End of roast; stops recording and prompts for final roasted weight and tasting notes.

**Auto-Calculated Summary KPIs:**

* Total Roast Time (`mm:ss`)
* Drying Phase % / Maillard Phase % / Development Time Ratio (DTR %)
* Moisture / Weight Loss %: $\frac{W_{\text{charge}} - W_{\text{drop}}}{W_{\text{charge}}} \times 100$

---

## 4. UI / UX & Theme System

### 4.1 Themes (`Tokyo Night` & `Tokyo Day`)

Built using CSS custom properties (`data-theme="tokyo-night"` | `data-theme="tokyo-day"`) with a header toggle and system preference detection:

* **Tokyo Night (Dark Default):**
  * Background Primary: `#1a1b26` | Surface/Cards: `#24283b` | Border: `#414868`
  * Text Primary: `#c0caf5` | Text Muted: `#565f89`
  * Bean Temp Curve: `#ff9e64` (Warm Orange) | RoR Curve: `#7aa2f7` (Electric Blue)
  * Ghost/Reference Curve: `#7dcfff` at 30% opacity | Event Markers: `#9ece6a` (Green) / `#f7768e` (Red)
* **Tokyo Day (Light):**
  * Background Primary: `#e1e2e7` | Surface/Cards: `#d5d6db` | Border: `#9699a3`
  * Text Primary: `#3760bf` / `#343b58` | Text Muted: `#6172b0`
  * Bean Temp Curve: `#b15c00` (Burnt Amber) | RoR Curve: `#2e7de9` (Cobalt Blue)
  * Ghost/Reference Curve: `#007197` at 30% opacity | Event Markers: `#587539` (Sage) / `#f52a65` (Crimson)

### 4.2 Core Application Views

#### View 1: Live Roast Console

* **Top Telemetry Strip:** High-contrast digital readouts for **Current BT**, **Current RoR**, **Elapsed Timer**, **DTR %**, and **Serial Connection Status**.
* **Pre-Roast Setup Bar:** Select Green Bean from catalog, enter Charge Weight (`g`), and optionally pick a **Reference ("Ghost") Roast** of that bean to overlay on the chart.
* **Main Dual-Axis Chart:** Real-time BT (left Y-axis) and RoR (right Y-axis) over elapsed time (X-axis), with vertical dashed flags for milestones and faded ghost curves in the background.
* **Milestone Action Bar:** Large, high-contrast touch/click buttons with keycap hints (`[1] Charge`, `[2] TP`, `[3] Dry End`, `[4] First Crack`, `[Space] Drop`).

#### View 2: Bean Library & Catalog

* **Bean Cards / Table:** Lists all green coffees with origin, farm/lot, process (Washed, Natural, Honey, Anaerobic), harvest year, green stock remaining (`g`), and total roasts logged.
* **External Sourcing Links:** Dedicated URL field(s) per bean (e.g., direct link to Sweet Maria's, Burman Coffee, Bodhi Leaf offering page, or cupping notes URL) rendered as clickable external badges.
* **Quick Actions:** "Start Roast with Bean", "View Roast History", "Edit Bean".

#### View 3: Roast Archive & Multi-Roast Comparison

* **Filterable History:** Filter roasts by Bean, Date, DTR %, Weight Loss %, or Rating.
* **Overlay Comparison Mode:** Select 2 to 4 past roasts (same bean or cross-bean) to plot their BT and RoR curves simultaneously on one normalized chart (`t = 0` aligned at Charge), with a side-by-side KPI diff table (Charge Temp, TP, Dry End, FC time, DTR %, Weight Loss %, Cupping Notes).

---

## 5. Data Storage, Portability & Export Spec

### 5.1 Storage Strategy (Zero-Server + Future-Proof)

* **Primary Runtime Store:** Browser `IndexedDB` (via lightweight wrapper like `idb` or `Dexie`) for instant startup, zero-latency querying, and offline persistence.
* **Direct Folder Sync (Optional Chromium Enhancement):** Support linking a local directory via the **File System Access API** (`window.showDirectoryPicker()`) so every completed roast is automatically written as an individual `.json` file on disk alongside `IndexedDB`.
* **Export / Import Engine:**
  * **Single Roast Export:** Download individual roast as `<YYYY-MM-DD>_<bean-slug>_<roast-id>.json` or `.csv` (for spreadsheet analysis).
  * **Full Catalog Backup / Restore:** One-click **"Export All Data (.json)"** and **"Import / Merge Backup (.json)"** that validates schema version and deduplicates by `id`.

### 5.2 Canonical JSON Data Schema (`v1.0.0`)

Every exported file—whether a single roast or a full catalog bundle—uses plain, self-describing JSON with explicit `schemaVersion` so a future application can parse it with a simple script.

```json
{
  "schemaVersion": "1.0.0",
  "exportedAt": "2026-12-03T23:10:00Z",
  "beans": [
    {
      "id": "bean_ethiopia_guji_uraga_2026",
      "name": "Ethiopia Guji Uraga Natural",
      "vendor": "Sweet Maria's",
      "sourceUrl": "https://www.sweetmarias.com/ethiopia-guji-uraga.html",
      "origin": {
        "country": "Ethiopia",
        "region": "Guji, Oromia",
        "process": "Natural",
        "cultivar": "Heirloom",
        "harvestYear": 2026
      },
      "initialWeightGrams": 2268,
      "notes": "Heavy blueberry jam, jasmine, dense bean—handles high initial heat.",
      "createdAt": "2026-11-15T14:00:00Z"
    }
  ],
  "roasts": [
    {
      "id": "roast_20261203_223000",
      "beanId": "bean_ethiopia_guji_uraga_2026",
      "roastDate": "2026-12-03T22:30:00Z",
      "unit": "C",
      "rorWindowSeconds": 30,
      "weights": {
        "chargeGrams": 250.0,
        "dropGrams": 213.8,
        "weightLossPercent": 14.48
      },
      "milestones": {
        "charge": { "t": 0, "bt": 205.0 },
        "turningPoint": { "t": 78, "bt": 94.2 },
        "dryEnd": { "t": 260, "bt": 151.0 },
        "firstCrack": { "t": 485, "bt": 196.5 },
        "secondCrack": null,
        "drop": { "t": 580, "bt": 208.2 }
      },
      "summary": {
        "totalDurationSeconds": 580,
        "developmentTimeSeconds": 95,
        "developmentTimeRatioPercent": 16.38,
        "rating": 5,
        "tastingNotes": "Vibrant blueberry, clean cocoa finish. Great filter roast."
      },
      "telemetry": [
        { "t": 0, "bt": 205.0, "ror": null },
        { "t": 1, "bt": 198.4, "ror": null },
        { "t": 30, "bt": 120.2, "ror": -169.6 }
      ]
    }
  ]
}
```

---

## 6. Suggested Tech Stack

* **Framework:** React 19 + TypeScript + Vite
* **Styling:** Tailwind CSS (mapped to Tokyo Night / Tokyo Day CSS variables)
* **Charting:** `uPlot` (ultra-fast canvas rendering for live 1 Hz updates + multi-curve overlays) or `Recharts`
* **Local Persistence:** `idb` (lightweight IndexedDB) + File System Access API
* **Icons:** `lucide-react`

---

## 7. Phased Implementation Roadmap

1. **Phase 1 — Serial Telemetry & Live Chart:** Build Web Serial hook, mock serial stream generator (for UI testing without Pico plugged in), RoR 30s smoother, and live dual-axis BT/RoR chart with Tokyo Night/Day themes.
2. **Phase 2 — Roast Session & Milestones:** Add Charge/TP/Dry/FC/Drop hotkeys, DTR timer, weight-loss calculator, and post-roast save modal.
3. **Phase 3 — Bean Catalog & JSON Import/Export:** Implement Bean Library with vendor URLs (Sweet Maria's, etc.), IndexedDB persistence, File System Access folder sync, and v1.0.0 JSON/CSV export & import.
4. **Phase 4 — Ghost Curves & Roast Comparison:** Add ghost overlay selector on the Live Console and multi-roast overlay comparison view.