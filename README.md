# PonderSPL — Acoustic & Sound Pressure Analyzer

**PonderSPL** *(v2.2.0)* is a standalone acoustic measurement app for macOS. It ships as a single universal `.app` that runs natively on both **Apple Silicon** and **Intel** Macs, with no external dependencies.

The name comes from the Latin *pondera*, "to weigh": the app weighs sound. It implements the IEC 61672-1 frequency weightings (L<sub>A</sub>, L<sub>C</sub>, L<sub>Z</sub>), and adds tools for live sound mixing (FOH): C − A bass monitoring, a time window you can set for each tile, and scheduled logging.

---

## Features

1. **Breakout HUD window**
   - A separate window you can park on an external monitor above the mixing console.
   - **Always on Top** pin: float over other apps, or behave as a normal window.
   - 1–6 modular tiles, each with its own metric and time window.
2. **Modular tiles with independent time windows** (identical in the main window and the HUD)
   - Tile types: L<sub>A</sub>, L<sub>C</sub>, L<sub>Z</sub>, C − A, L<sub>Cpk</sub> peak, Leq, SPL History and 1/3-octave RTA.
   - Time weightings: **Fast (125 ms), Slow (1000 ms), Slow (2000 ms)**, plus Leq **1s, 5s, 10s, 30s, 1m, 5m, 10m, 15m, Total**. C − A offers all of them.
   - **Color ranges per weighting** (gear button): separate A / C / Z ranges, or let C and Z *follow A* so they are colored by the A-weighted level of the same sound.
3. **Scheduled logging**
   - Unattended sessions (e.g. *"Sunday Morning Service"*, *"Friday Youth Night"*, *"Overnight Noise Compliance"*).
   - Recurrence: **Weekly** (select days), **One-off** (specific date) or **Daily**.
   - Log files are named by event and time, and start and stop on their own.
4. **3-second logging rate**: covers a full service at roughly 250 KB per 3-hour run.
5. **Log format toggle**
   - **CSV (`.csv`)**: opens directly in Excel, Numbers or Google Sheets.
   - **Text (`.txt`)**: Smaart-style tab-delimited, with a session metadata header.
6. **Optional sleep prevention**: keeps the Mac awake (`IOPMAssertion`) *only* while a log is recording.
7. **Mic calibration**: load a calibration file (see `sample_calibration/` for a UMIK-1 example).

---

## Installing

1. Open `PonderSPL_v2.2.0.dmg`.
2. Drag **PonderSPL** onto the **Applications** shortcut.
3. The first time you open it, **right-click the app → Open**. The app is ad-hoc signed rather than notarized, so macOS Gatekeeper warns about it. You can also click **Open Anyway** in System Settings → Privacy & Security.
4. Click **OK** when macOS asks for microphone access.

## Where logs are saved

`~/Documents/Ponder_Logs/`, with files named `Ponder_Log_<event>_<time>.csv` / `.txt`.
Logs from older versions in `~/Documents/Pondera_Logs/` are moved here automatically on first launch.

---

## Building from source

Requires the Xcode Command Line Tools (`xcode-select --install`).

```bash
./scripts/build.sh
```

This compiles arm64 and x86_64 binaries, merges them into a universal binary, assembles and ad-hoc signs `PonderSPL.app`, then packages `PonderSPL_v<version>.dmg`. The version comes from `CFBundleShortVersionString` in `resources/Info.plist`, so bump it there for a new release.

## Project layout

| Path | Contents |
|---|---|
| `src/DSP/` | SPL engine, IEC weighting filters, biquads, mic calibration |
| `src/Audio/` | Core Audio device selection and capture |
| `src/Logging/` | CSV/TXT logger and the event scheduler |
| `src/UI/` | App delegate and the main/HUD window controllers (WebKit hosts) |
| `ui/` | HTML/CSS/JS interface: main window (`index.html`), HUD (`hud.html`), shared tile system (`tiles.js`) |
| `resources/` | `Info.plist`, app icon, and `fonts/` (Figtree, SIL Open Font License; used only at build time) |
| `scripts/make_brand.m` | Regenerates `ui/logo.svg` and the app icon from Figtree Black: `clang -fobjc-arc -framework Cocoa -framework CoreText scripts/make_brand.m -o build/make_brand && build/make_brand` |
| `scripts/build.sh` | Build + DMG script |
| `brand/` | Logo (SVG for light and dark backgrounds) and 1024 px icon |
