# Gintoki Tweaks

A local Windows optimisation suite for Windows 10 and 11 — **198 reversible settings** across three tweak apps plus **CleanPC**, a six-tool cleanup and maintenance centre, wrapped in a desktop-app workspace with a live **System Monitor** dashboard, **Overclocker**, **Latency Analyzer**, **Boost For Game**, **Presets**, **Diagnostics**, **Settings** and a local **AI Assistant**. Everything runs on your PC through a small local engine, and every change is backed up before it is written so it can be undone.

> Independent, clean-room project with its own branding, assets and code. Not affiliated with, or copied from, any other tweak utility or website.

![Gintoki Tweaks dashboard](docs/screenshots/dashboard.png)

| Restore menu | CleanPC after cleanup |
|---|---|
| ![Restore menu](docs/screenshots/restore-menu.png) | ![CleanPC](docs/screenshots/cleanpc.png) |

| Storage Analyzer + Drive Optimiser | Overclocker |
|---|---|
| ![Storage Analyzer](docs/screenshots/storage-analyzer.png) | ![Overclocker](docs/screenshots/overclocker.png) |

---

## Quick start

### Option A — ready-to-run EXE (no Python needed)

1. Download **`GintokiTweaks.exe`** from this folder.
2. Double-click it. The copy in this repository is currently unsigned (see [Code signing policy](#code-signing-policy)); Windows SmartScreen may show *"Windows protected your PC"* the first time — click **More info → Run anyway**. Release builds produced by the included GitHub Actions workflow are signed by SignPath Foundation once onboarding is complete.
3. Accept the UAC prompt to run as administrator for full control (or decline to stay in limited mode).
4. The app opens in its own Edge app window.

`GintokiTweaks.exe` is a single self-contained file (about 9 MB) with the engine, web UI and tweak catalogues bundled inside. Your backups and activity log are stored in a `data` folder created next to the exe — or in `%LOCALAPPDATA%\GintokiTweaks\data` if the exe's folder is read-only (for example under `Program Files`). Keep the exe in its own writable folder so `data` can sit beside it. The SHA-256 of the included EXE is listed in [`SHA256SUMS.txt`](SHA256SUMS.txt) — check any download with `Get-FileHash .\GintokiTweaks.exe -Algorithm SHA256`.

### Option B — from source (Python)

1. Install Python 3.10 or newer (3.12 recommended) with `pythonw.exe` on PATH or in a standard install location.
2. Double-click **`GintokiTweaks.vbs`** (no console window) or **`GintokiTweaks.bat`**.
3. Accept the UAC prompt for full control, or decline to open in limited mode.

The engine uses only the Python standard library and built-in Windows tools — no third-party runtime packages. Microsoft Edge is used for the app window (falls back to your default browser if Edge is missing).

### Command line (optional)

```
GintokiTweaks.exe                                  # normal launch (UAC → Edge app window)
GintokiTweaks.exe --no-elevate                     # start in limited mode
GintokiTweaks.exe --server --no-elevate --port 47899   # headless engine for testing; prints URL=...
python gintoki.py                                  # same, from source
```

If you decline UAC (or it is unavailable) the app still opens in **limited mode**: user-level tweaks and CleanPC scanning/cleaning, Startup Manager (current-user entries), Storage Analyzer and Diagnostics work, while machine-wide actions explain that they need administrator rights. You can relaunch elevated at any time from the **Limited mode** button in the top bar.

---

## What's new in v1.1

- **CleanPC cleanup now finishes with an optimisation pass.** After removing files it always flushes the DNS resolver cache, re-reads drive usage and updates the System Monitor. The result panel shows the areas cleaned, optimisation chips (DNS flushed, drive usage refreshed, System Monitor updated), the drives after cleanup with any freed space, and updates the dashboard and Storage Analyzer automatically — no restart needed. The last cleanup summary is remembered across page reloads.
- **Dashboard Storage & Cleanup panel.** The System Monitor home now shows live drive cards (used %, free space, bar), **Analyze** and **Optimize** buttons per drive, **Optimize all drives**, shortcuts to the Storage Analyzer and CleanPC, and a last-cleanup banner showing what was freed and the refreshed drive usage.
- **Windows Drive Optimiser (TRIM / defrag) built in.** Uses Windows' own `defrag.exe <drive> /O /U`, which picks the right operation for the media — TRIM / retrim on SSDs, classic defragmentation on hard drives. Available per drive or for all fixed drives from the dashboard and Storage Analyzer, with a confirmation dialog. Requires administrator rights; in limited mode it explains why. Files are never touched or deleted.
- **New top-bar Restore menu.** The restore button is now a proper horizontal **Restore** pill with an icon and chevron (fixed the empty/glitched button). Clicking it opens a dedicated dropdown with: restore-point status, **Create restore point**, **Restore defaults** for PC Tweaks / KBM Tweaks / Network Optimizer with live applied counts, **Restore all products** (restores every applied tweak across the suite after one confirmation), plus links to Diagnostics and Presets. Closes on outside click, Escape or navigation.
- **Credit line.** "Made by Atyansh · All trademarks and rights reserved" appears small in the bottom-right corner of every screen, and in the Overclocker top bar.
- **Product switcher polish.** The *KBM Tweaks* label in the sidebar no longer gets truncated, and the layout scales cleanly down to narrow windows.
- **Standalone `GintokiTweaks.exe`.** Self-contained single-file build with the web UI and catalogues embedded; runtime data goes to `data` next to the exe (with `%LOCALAPPDATA%` fallback).
- **Open-source code signing pipeline prepared.** A GitHub Actions workflow (`.github/workflows/build-sign-release.yml`) builds the EXE on every release tag, submits it to SignPath Foundation for Authenticode signing, verifies the signature and publishes a GitHub Release with `SHA256SUMS.txt` — see [`docs/SIGNING.md`](docs/SIGNING.md).

---

## What's inside

| App | Settings | Highlights |
|---|---|---|
| **PC Tweaks** | 122 | System Monitor dashboard + Storage & Cleanup panel, Performance, Gaming & FPS, Network / Ping, Debloat, Privacy & Telemetry, Power & CPU, Advanced |
| **KBM Tweaks** | 43 | Mouse tweaks, keyboard tweaks, delay tweaks, USB & driver power options |
| **Network Optimizer** | 33 | Live Network Monitor (ping graph + adapters) + DNS, TCP/IP, latency, WiFi, firewall, advanced and stability tweaks |
| **CleanPC** | 10 cleaner areas + 5 tools | System Cleaner, Game Cleaner, Startup Manager, Storage Analyzer, Services, Scheduled Tasks |

Every tweak card shows its risk level (low / medium / high), whether it is **Recommended**, needs **Admin**, needs a **Restart**, is **Automatic**, or is a one-shot action — and a **What it writes** list of the exact registry keys, services, commands or policies it touches.

### App shell
- **Sidebar** — product switcher chips (PC Tweaks / KBM Tweaks / Network / CleanPC), navigation for the current product, plus **Tools** (Overclocker, Latency Analyzer, Boost For Game) and **Manage** (Presets, Diagnostics, Settings). A footer shows restore-point state, the **Restore Defaults** button for the current product and the access mode.
- **Top bar** — breadcrumb, **Local engine** indicator (turns amber if the engine stops answering), the **Restore** menu pill described above, and the access-mode button (click to elevate).
- **AI Assistant rail** — docked on the right on wide screens (collapses to a slim handle) and a slide-in drawer on narrower windows, opened from the top bar.
- **Responsive layout** — below 920 px the sidebar becomes an off-canvas drawer with a hamburger button and scrim; below 1020 px the AI assistant becomes a drawer. The restore menu stays inside the viewport on phones.
- **Loading splash** — runs while the UI fetches state from the local engine and turns into an error screen with a clear explanation if the session token is missing or the engine cannot be reached.

### System Monitor (PC Tweaks home)
- **Optimization overview** — progress ring and score for applied PC tweaks, with **Apply Recommended** (confirmation lists every pending tweak before anything changes).
- **System Heartbeat** — live graph sampled every 2 seconds from the local engine, switchable between CPU load and GPU utilisation/temperature.
- **Live cards** — CPU load, memory, GPU telemetry (temperature, utilisation, clock, power) and uptime, with page-file detail.
- **Specs** — processor, graphics, memory and operating system read from this PC.
- **Quick links** — Latency Analyzer, Boost For Game and Diagnostics.
- **Storage & Cleanup** — live drive cards with **Analyze** / **Optimize** actions, **Optimize all drives**, **Storage Analyzer** and **Open CleanPC** buttons, and a banner showing the last cleanup & optimisation (or a prompt to run one). Changes after every cleanup without reloading.

### PC Tweaks
- **Performance** — visual effects, transparency, animations, menu/startup delays, Prefetch, search indexing, SSD TRIM, NTFS timestamps / 8.3 names, hibernation, Fast Startup, Delivery Optimization P2P, Storage Sense, lock screen, toast notifications.
- **Gaming & FPS** — Game Mode, GPU scheduling, Game DVR & Game Bar, fullscreen optimisations, power throttling, Win32 priority separation, Xbox background services, sticky/filter/toggle keys, high-DPI override, GPU preference.
- **Network / Ping** — Nagle's algorithm, network throttling, DNS priority, RSS, task offload, TCP timestamps, LMHOSTS/NetBIOS, IPv6, MTU, QoS packet scheduler, checksum offload, adapter power saving, one-shot DNS flush.
- **Debloat & Privacy** — background apps, Cortana, OneDrive startup, tips & suggestions, widgets, suggested apps, Start recommendations, People/Meet Now/Chat, Copilot, Recall, Spotlight ads, telemetry, activity history, advertising ID, location, feedback, inking & typing, speech recognition, clipboard sync, Wi-Fi sharing, camera/mic/notification access and more.
- **Power & CPU** — High Performance and Ultimate Performance plans, processor min/max state, core parking, boost mode, throttle states, idle demote, USB selective suspend, PCIe link-state power management, disk/sleep timeouts, wake timers, Wi-Fi performance, adaptive brightness, lid-close action.
- **Advanced** — classic context menu (Windows 11), BCD options (`tscsyncpolicy`, `bootux`, `disabledynamictick`, `useplatformclock`), MSI mode for the GPU, Spectre/Meltdown and KVA mitigations, timer resolution requests, page file, SMBv1, network adapter buffers.
- **Search & filters** — each category is its own sidebar page. The toolbar filters by risk (**All / Low / Medium / High**) and with **Admin Only** and **Recommended** toggles. Search matches name, description or ID; press `/` to jump to the search box.

### KBM Tweaks
Mouse acceleration, enhanced pointer precision, pointer trails, sonar, click lock, raw input, snap-to-default, cursor shadow, double-click speed, mouse sample rate, Sticky/Filter/Toggle Keys, keyboard repeat delay and rate, accessibility shortcuts, Caps Lock remapping, NumLock, DPC watchdog, HPET and dynamic-tick delay settings, USB selective suspend, HID start delay and xHCI host controller options.

### Network Optimizer
- **Network Monitor** — the product's home page. A live ping graph to Cloudflare 1.1.1.1 / 1.0.0.1, Google 8.8.8.8 and Quad9 9.9.9.9 with last / min / avg / max / jitter / loss, the adapters this PC is using right now (IPv4, gateway, DNS, link speed) and links into every tweak category.
- **Tweaks** — DNS presets (Cloudflare, Google, Quad9), DNS-over-HTTPS, DNS cache size and negative TTL, mDNS, TCP settings (timestamps, Nagle, window size, FIN wait, SYN retransmissions, ECN, auto-tuning, RSS), network throttling index, system responsiveness, TTL, MTU, QoS game-traffic policy, telemetry/WU bandwidth firewall rules, adapter properties (interrupt moderation, flow control, packet coalescing, roaming aggressiveness, Large Send Offload), adapter power saving, Wi-Fi performance/Hotspot 2.0, and a one-shot DNS cache flush. Categories: DNS, TCP/IP, Latency, WiFi, Firewall, Advanced and Stability.

### CleanPC
1. **System Cleaner** — 10 areas: Windows Temp, Windows Update leftovers, error logs & crash dumps, thumbnail cache, old prefetch files, DNS cache, browser cache, Delivery Optimization cache, Recycle Bin, Windows Installer patch cache. Scans show the size of each area before anything is deleted; low-risk areas with data are pre-selected, medium-risk areas require you to tick them and confirm. Files in use are skipped safely. **Every run ends with an optimisation pass:**
   - DNS resolver cache flushed (even if only temp files were cleaned),
   - drive usage and free space re-measured (with the delta freed shown per drive),
   - System Monitor and dashboard state refreshed,
   - Storage Analyzer refreshed when you open it,
   - activity log and last-cleanup banner updated.

   The result panel summarises freed space, files removed, the optimisation chips, each area's outcome and the drives after cleanup — plus a reminder that Drive Optimiser is available on the dashboard and in Storage Analyzer.
2. **Game Cleaner** — finds logs, crash dumps, shader caches and leftover files for Counter-Strike 2, Fortnite and Valorant. Game installs, configs and saves are never touched. After cleaning it also refreshes drive usage.
3. **Startup Manager** — lists current-user and all-users Run entries, startup-folder shortcuts and approved state; toggle or remove entries with the pill switches. (Machine-wide entries need admin and are shown locked in limited mode.)
4. **Storage Analyzer** — pick a drive, see its largest folders and files with size bars, drill into folders and go back up. Junctions and symlinks are skipped; folder sizes are measured on demand within a 25-second budget per view.
   - **Windows Drive Optimiser bar** — **Optimize all drives** or **Optimize <drive>** for the drive you are viewing. Runs `defrag.exe <drive> /O /U` (TRIM / retrim on SSDs, defrag on HDDs). Administrator rights required; the button explains this in limited mode. A confirmation dialog appears before anything runs.
5. **Services** — browse, search and filter all Windows services; start, stop, restart and change startup type in administrator mode (read-only in limited mode).
6. **Scheduled Tasks** — browse, search and filter tasks (e.g. *Non-Microsoft only*); run, stop, enable or disable in administrator mode (read-only in limited mode).

### Restore menu (top bar)
The **Restore** pill opens a dedicated dropdown:
- **Status header** — shows whether a System Restore Point is ready, pending, failed or unavailable, with the reason.
- **Create restore point** — asks Windows to create one now (administrator mode; limited mode explains how to relaunch).
- **Restore defaults** — one row per product (**PC Tweaks**, **KBM Tweaks**, **Network Optimizer**) with the live count of applied tweaks; disabled when nothing is applied. Each asks for confirmation before reverting.
- **Restore all products** — reverts every applied tweak across all three products in one confirmed action and reports how many were restored (and any that could not be reverted, with the reason).
- **Open Diagnostics** and **Presets & one-click setups** — quick links to the backup/log view and the profile cards.

Closes automatically on outside click, Escape, route change or choosing an action. The sidebar *Restore Defaults* button and the Settings/Diagnostics buttons remain available as before.

### Overclocker
A full-screen workspace (sidebar + top bar collapse into its own navigation bar, with the credit line in its top-right corner) with six pages driven by live telemetry:
- **Hardware Monitor** — GPU temperature, clock, power, memory clock, fan readout and CPU load/frequency cards, plus a live status / panic bar.
- **Live Graphs** — rolling temperature, utilisation and CPU load graphs.
- **GPU Overclock** — Safe / Medium / High presets and sliders for core clock, memory clock and power limit, with live GPU name and staged values in the sidebar.
- **Stability Test** — a timed staged sequence that reads live telemetry while it runs and reports temperature / clock readings at each step.
- **Fan Curve** — an honest readout of what the driver exposes (manual fan control is not available through the tools Gintoki uses).
- **Settings** — telemetry source (NVIDIA driver via `nvidia-smi` when present) and workspace preferences.

> **Honest by design:** writing clock, voltage or power-limit offsets to a GPU requires vendor driver interfaces (NVAPI / ADL) that Gintoki Tweaks does not ship. Presets and sliders **stage a profile for planning** and the Stability Test reads live telemetry — nothing there is written to your hardware. **Panic — Reset to Stock** resets the staged offsets immediately.

### Latency Analyzer
- **Real scan** — measures the things that shape how a PC feels in games: active power plan, Game Mode, Hardware-accelerated GPU scheduling (HAGS), Game DVR, mouse acceleration, Memory Integrity (HVCI), network throttling index, display refresh rate, SSD TRIM, memory speed, system drive free space, page file and the boot clock flag (HPET / `useplatformclock`).
- **Findings** — grouped into **Needs attention** (red) and **Worth knowing** (gold), with the measured value, what it means and, where possible, a one-click fix. Passed checks are listed in an expandable row.
- **Fixes are real** — each fix button applies the corresponding Windows setting through the local engine (with the same backup/log behaviour as every other tweak). Fixes that need administrator rights explain that clearly in limited mode; some findings link straight to the relevant CleanPC tool.

### Boost For Game
- Search 40+ popular titles (with match highlighting) or let an unknown name fall back to a **general gaming optimisation**.
- **Applies real tweaks** — the recommended **low-risk, user-level** PC tweaks in Performance, Gaming & FPS and Network / Ping that are not applied yet, then flushes the DNS cache. It does not claim to touch files or settings that are skipped (for example admin-only ones in limited mode).
- **Complete panel** — "Ready to Play <game>" with the real applied count, per-category chips (Performance / Gaming & FPS / Network), the list of applied and skipped tweaks, and a **Boost Another Game** button. Everything remains reversible with Restore Defaults.

### Presets
Five one-click PC profiles: **Max FPS**, **Low Latency**, **Privacy First**, **Full Recommended** and **Windows Defaults**. Applying a profile applies its missing tweaks *and* reverts applied PC tweaks outside the profile, so your PC lands exactly on that profile — every change backed up first and logged. Each card shows live progress, preview chips, and an honest *Partially applied* state when admin-only tweaks were skipped in limited mode. **Windows Defaults** reverts every applied PC tweak to the exact Windows values saved before Gintoki changed them.

### Diagnostics
- **Health checks** — access level, restore-point state, backup store, applied tweaks and stored logs, each with a clear status and an action where relevant (relaunch as administrator, try the restore point again, open CleanPC or Startup Manager).
- **Applied tweaks** — every applied setting across PC, KBM and Network with a one-click **Revert** button.
- **Activity log** — recent entries from `data\activity.jsonl`.
- **Report** — copy a plain-text report or export the full JSON (checks, backups, activity log).

### Settings
- **Access level** — administrator vs limited, current user, host and OS, with the relaunch button in limited mode.
- **System restore point** — status, reason and create button.
- **Appearance & assistant** — reduce motion (disables animations) and the AI Assistant rail preference, both remembered in this browser.
- **Engine** — local address, app version, Python version, tweak/cleaner counts.
- **Restore defaults** — per-product restore buttons with applied counts.
- **About** — logo, version and the local data folder path.

### AI Assistant
- **Local and rule-based** — there is no cloud model and nothing leaves this PC. Replies are generated from your live specs, applied tweaks, live monitor telemetry and the last Latency Analyzer result.
- **Ask about** gaming, input lag, ping/network, temperatures/hardware, RAM/page file, disk/CleanPC, undo/revert, presets, diagnostics, overclocking or your overall status — in your own words, or with the quick chips (Gaming, Input Lag, Ping).
- Replies type out with a short typing indicator; the rail can be collapsed to its handle or switched off in Settings.

### Activity log
Every apply, revert, cleanup, drive optimisation, restore point and system event is recorded in `data\activity.jsonl` and shown in Diagnostics.

---

## Drive health: cleanup and optimisation explained

| Step | What Gintoki does | Requires admin? |
|---|---|---|
| **Analyse** | `storage_scan` walks a folder (skipping junctions/symlinks) and lists its largest children with sizes, file counts and percentage bars, with a 25-second budget per view. | No |
| **Clean** | Removes the selected cleaner areas; files in use are skipped and reported. Recycle Bin / browser cache / installer patch cache are medium-risk and must be ticked + confirmed. | No (some protected items are skipped until elevated) |
| **Optimise after clean** | Flushes DNS, re-measures every fixed drive, refreshes the dashboard/Storage Analyzer state and shows the freed delta per drive. | No |
| **Drive Optimiser** | Runs `defrag.exe <drive> /O /U` on the chosen drive(s). `/O` lets Windows pick the right operation per media: TRIM/retrim on SSDs, classic defrag on HDDs. Safe for data; can take a minute or two. | Yes |

Gintoki never deletes personal files as part of drive optimisation, and CleanPC never touches user folders — only the listed cache/temp locations.

---

## Safety and how it works

- **Saved first.** Before a setting is written, its current value is stored in `data\backups.json`. If a multi-part tweak fails halfway, the parts already written are rolled back automatically.
- **One switch = one undo.** Flip an applied tweak off and the exact original value is restored — including deleting values that did not exist before.
- **Restore Defaults.** Revert per product from the **Restore** menu in the top bar, the sidebar button, Settings, Diagnostics or the Presets *Windows Defaults* card — or revert everything with **Restore all products**.
- **Restore point.** On the first change after launch (in administrator mode) the app asks Windows to create a System Restore Point; you can also create one at any time from the Restore menu or Settings. Windows may decline if System Protection is off or if a restore point was already created in the last 24 hours — the app shows the exact reason.
- **Automatic tweaks.** A few catalogue entries (for example *Automatic Restore Points*) are always-on safety behaviour rather than switches; they show as *Active*.
- **Restart badge.** Tweaks marked *Restart* take full effect after a reboot (the change itself is already saved).
- **Native tools only.** Registry, `sc.exe`, `powercfg`, `netsh`, `bcdedit`, `fsutil`, `ipconfig`, `defrag.exe`, PowerShell cmdlets, `nvidia-smi` for read-only GPU telemetry and the Windows Shell API. No drivers, no kernel patches, no downloads.
- **One backend = one writer.** Writes are serialised so two tweaks cannot interleave; switching between apps or pages is instant because the engine is in-process.
- **Honest telemetry.** Overclocker stages offsets for planning only; Latency Analyzer, Boost For Game, Presets, Diagnostics and the AI Assistant only report what they actually measured or changed. Fixes or tweaks that need administrator rights say so instead of pretending to succeed.

### Limited mode vs administrator mode

| Feature | Limited | Administrator |
|---|---|---|
| User-level tweaks (HKCU, current-user startup entries, activation-free items) | ✅ | ✅ |
| Machine-wide tweaks (HKLM, services, power plans, BCD, DNS, firewall, QoS, MSI mode, adapter power, policy keys) | — | ✅ |
| CleanPC scan, games scan, System Cleaner & Game Cleaner (protected items skipped in limited mode), startup view, Storage Analyzer, services/tasks browsing | ✅ | ✅ |
| System Cleaner DNS flush & drive-usage refresh after every cleanup | ✅ | ✅ |
| Startup all-users toggle/remove, service & task actions | — | ✅ |
| Drive Optimiser (`defrag /O`), restore points | — (clear notice) | ✅ |
| System Monitor, Overclocker telemetry, Latency Analyzer scan, Boost For Game, Presets, Diagnostics, AI Assistant, Settings | ✅ | ✅ |
| Boost For Game / Presets / Latency fixes that need admin | skipped with a clear note | ✅ |

The *Relaunch as administrator* / *Relaunch elevated* button starts a new elevated instance (UAC prompt) and closes the old engine; the old window tells you it is safe to close. In the EXE this re-launches `GintokiTweaks.exe` itself via UAC.

---

## Privacy and security

- The engine listens on `127.0.0.1` only — never on your network.
- Every API call needs a random per-launch session token. It is handed to the UI once in the launch URL, kept in `sessionStorage`, sent as an `X-Gintoki-Token` header, and the token is stripped from the address bar immediately.
- Requests with a non-local `Host` header are rejected, which blocks DNS-rebinding attacks from web pages.
- The interface is served from the local engine; no CDN, no fonts, no analytics, no telemetry.
- The AI Assistant is local and rule-based — nothing is sent anywhere.
- The only outbound traffic is the ping used by Network Monitor (ICMP to the host you pick) and `nvidia-smi` reading local driver telemetry.
- The Edge app window uses its own profile folder (`%LOCALAPPDATA%\GintokiTweaks\EdgeProfile`) so it does not mix with your normal browser session.

---

## Folder layout

```
github-upload\
├─ GintokiTweaks.exe        ← standalone app (single file, no Python needed)
├─ README.md
├─ LICENSE                  ← MIT
├─ SHA256SUMS.txt           ← SHA-256 of the included EXE
├─ .gitignore
├─ .github\workflows\build-sign-release.yml ← CI: build → SignPath signing → GitHub Release
├─ .signpath\artifact-configuration.xml     ← SignPath signing rules + metadata restrictions
├─ docs\
│  ├─ SIGNING.md            ← free open-source code signing guide (SignPath Foundation)
│  └─ screenshots\          ← images used in this README
├─ gintoki.py               ← source entry point (elevation, server, Edge app window)
├─ GintokiTweaks.bat        ← source launcher (alternative)
├─ GintokiTweaks.vbs        ← source launcher (no console window)
├─ gintoki\
│  ├─ paths.py              ← bundle/runtime path resolution (source + frozen EXE)
│  ├─ server.py             ← local HTTP API + static file server
│  ├─ backend\
│  │  ├─ catalog.py         ← builds the 198-tweak catalogue from the data files
│  │  ├─ engine.py          ← apply / revert / rollback handlers for every action type
│  │  ├─ cleaner.py         ← CleanPC, drive optimiser, startup, storage, services, tasks, ping
│  │  ├─ insights.py        ← monitor telemetry, Latency Analyzer, Diagnostics, Presets
│  │  ├─ store.py           ← backups, activity log, in-memory session state
│  │  └─ winutil.py         ← registry and process helpers
│  └─ data\
│     ├─ pc_tweaks.json     ← PC Tweaks catalogue (122)
│     ├─ kbm_meta.json      ← KBM Tweaks catalogue (43)
│     └─ net_meta.json      ← Network Optimizer catalogue (33)
├─ web\
│  ├─ index.html            ← app shell, restore menu, AI rail, Overclocker host, credit footer, splash
│  ├─ app.css               ← liquid-glass theme, core layout, restore menu, storage panel, icon rules
│  ├─ suite.css             ← CleanPC, Network Monitor, Overclocker credit + responsive rules
│  ├─ app.js                ← core frontend: routing, dashboard, tweak pages, restore menu, Overclocker,
│  │                          Latency, Boost, Presets, Diagnostics, Settings, AI, events, boot
│  ├─ suite.js              ← CleanPC + Network Monitor (ping graph, adapters) suite module
│  ├─ favicon.svg           ← favicon
│  └─ img\
│     ├─ logo.png           ← full Gintoki Tweaks logo (shield + katana)
│     ├─ logo-mark.png      ← shield mark used in the sidebar brand tile and splash
│     ├─ logo-mark-white.png ← white shield glyph used on the loading screen
│     └─ favicon.png        ← 256 px app icon
└─ build\
   ├─ build_exe.py          ← one-command EXE build (icon → PyInstaller)
   ├─ make_icon.py          ← generates GintokiTweaks.ico from web\img\logo-mark.png
   ├─ version_info.txt      ← Windows version resource
   └─ GintokiTweaks.ico     ← multi-resolution app icon

data\                        ← created at runtime (next to the exe, or project root in source mode)
├─ backups.json              ← saved original values for applied tweaks
└─ activity.jsonl            ← activity log
```

### Resetting everything

1. Open the **Restore** menu in the top bar → **Restore all products** (or revert individual tweaks / use *Windows Defaults* in Presets).
2. Close the Gintoki Tweaks window.
3. To forget history as well, delete the `data\` folder next to the exe (or `%LOCALAPPDATA%\GintokiTweaks\data` if the exe folder is read-only) — it only holds backups and logs, no program files.
4. To remove the app entirely, delete `GintokiTweaks.exe` and its `data\` folder (and optionally `%LOCALAPPDATA%\GintokiTweaks\` for the Edge app profile).

If you ever need to roll back a Windows change manually, `data\backups.json` lists the original value of every item a tweak changed, keyed by `app:id`.

---

## Build the EXE yourself

Requirements for building only (not for running the exe): Python 3.10+, PyInstaller and Pillow.

```
python -m pip install pyinstaller pillow
python build\build_exe.py
```

The script generates `build\GintokiTweaks.ico` from the shield logo and builds a single-file windowed `dist\GintokiTweaks.exe` with the `web` folder and `gintoki\data` catalogues embedded, plus the Windows version resource. `PIL`, `numpy`, `tkinter`, `unittest` and `pydoc` are excluded; the bundled app runs on the Python standard library only.

Pushing a `v*` tag (or running the **Build, sign and release** workflow manually) builds the same EXE on a GitHub-hosted Windows runner from the version in `build\version_info.txt`, submits it to SignPath Foundation for Authenticode signing once configured, and publishes a GitHub Release with the signed EXE and `SHA256SUMS.txt` — see [`docs/SIGNING.md`](docs/SIGNING.md).

---

## Tips

- **Start on the System Monitor.** Click **Apply Recommended** to review and apply the low-risk PC recommendations, or pick a profile in **Presets** (Max FPS, Low Latency, Privacy First, Full Recommended).
- **Clean, then optimize.** Run the System Cleaner with the low-risk areas ticked: it frees space, flushes DNS, updates drive usage and the dashboard in one go. Then use **Optimize** on the dashboard or in Storage Analyzer to ask Windows to TRIM SSDs / defrag HDDs.
- **Check latency before and after.** Run the **Latency Analyzer** scan first; after applying fixes, scan again to see the passed checks grow.
- **Boost For Game is a one-click pass**, not a magic wand — it applies the remaining recommended low-risk gaming/performance/network tweaks and flushes DNS, then tells you exactly what it changed.
- **Restart when convenient.** *Restart* badges mean Windows will only pick up the change after a reboot (BCD options, some services, MSI mode).
- **Risk badges.** Low-risk settings are safe and reversible; medium/high-risk ones change deeper system behaviour — read the description and *What it writes* first. High-risk tweaks live in Advanced.
- **Networking tweaks need a reconnect.** DNS, MTU, QoS and adapter changes can briefly drop the connection; a reconnect or reboot finishes them.
- **Storage Analyzer** measures folder sizes live; very large folders stop at a 25-second budget per view so the UI stays responsive.
- **Narrow window?** Below 920 px use the hamburger button; the AI assistant moves to a top-bar drawer below 1020 px, and the Restore pill keeps its icon and chevron in the top bar.
- **Move the exe with its `data` folder** if you want to keep backups, logs and last-cleanup state on another drive.

## Troubleshooting

| Symptom | Fix |
|---|---|
| SmartScreen says “Windows protected your PC” on first run of the exe | Expected for the unsigned copy in this repo: click **More info → Run anyway**. Signed GitHub Releases show a verified publisher (SignPath Foundation); SmartScreen reputation may still build up over downloads. |
| Nothing happens when double-clicking `GintokiTweaks.vbs` / `.bat` | Those launchers need Python 3.10+ with `pythonw.exe` on PATH. Use `GintokiTweaks.exe` instead, or install Python from python.org and tick *Add python.exe to PATH*. |
| “Something went wrong — Session token missing / expired” splash | The engine restarted (new token) or the page was opened without its launch token. Close the window and launch again. |
| “Engine offline” dot | The local engine has stopped. Close the window and relaunch. |
| Tweak says “Administrator rights are required” | You are in limited mode. Click **Limited mode** in the top bar (or the relaunch button) and accept UAC. |
| Drive Optimiser says administrator rights are required | Same — relaunch elevated. TRIM/defrag needs elevation; the cleanup/refresh pass in CleanPC works without it. |
| Restore defaults rows are disabled in the Restore menu | Nothing is applied for those products (the count shows 0). |
| Boost skipped a tweak / Preset says Partially applied | Those tweaks need administrator rights. Relaunch elevated and apply again, or Restore Defaults to undo. |
| Overclocker sliders do not change GPU clocks | Expected — offsets are staged for planning only; Gintoki does not write GPU clock, voltage or fan settings. Use GPU vendor software for real overclocking. |
| Restore point fails | Turn on System Protection (*Control Panel → System → System Protection*) or wait 24 hours if Windows reports a recent restore point already exists. |
| A port is busy | The launcher automatically picks the next free port starting at 47821. |
| Edge window did not open | The URL is printed to the console when launched from a terminal; open it in any browser on the same PC, or check your default browser. |

---

## Verify a download

- `SHA256SUMS.txt` lists the SHA-256 of the EXE committed to this repository:

  ```powershell
  Get-FileHash .\GintokiTweaks.exe -Algorithm SHA256
  ```

- Once SignPath onboarding is complete, GitHub Releases created by the signing workflow include their own `SHA256SUMS.txt` for the signed build, and the EXE carries a valid Authenticode signature (publisher: *SignPath Foundation*):

  ```powershell
  Get-AuthenticodeSignature .\GintokiTweaks.exe | Format-List Status, SignerCertificate
  ```

---

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- **Authors / committers and reviewers:** Atyansh (repository owner)
- **Approvers:** Atyansh (repository owner)
- **Privacy:** This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

The `GintokiTweaks.exe` committed to this repository is built locally and is **unsigned** until SignPath Foundation onboarding is complete. Signed builds are produced on GitHub-hosted runners by [`.github/workflows/build-sign-release.yml`](.github/workflows/build-sign-release.yml) from the source in this repository, approved for each release by the project approver, and attached to GitHub Releases. See [`docs/SIGNING.md`](docs/SIGNING.md) for the setup guide.

---

## Credits and license

- **Made by Atyansh.** All trademarks and rights reserved.
- Released under the **MIT License** — see [LICENSE](LICENSE). Copyright (c) 2026 Atyansh.

### Disclaimer

Gintoki Tweaks changes Windows settings and removes temporary/cache files at your request. Low-risk tweaks are designed to be reversible and every change is backed up first, but medium- and high-risk tweaks alter deeper system behaviour — read the description and *What it writes* before applying, and keep a restore point. The software is provided “as is”, without warranty of any kind. Use at your own risk.

*Gintoki Tweaks v1.1 — built for Windows 10/11.*
