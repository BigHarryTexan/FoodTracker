# Personal Food & Nutrition Tracker (V1.0)

A lightweight, local-first, offline-capable Progressive Web App (PWA) for recording food consumption, tracking nutritional intake, and understanding eating patterns. Designed for mobile-first portrait use on iPhone with a Minimalist Maritime interface.

> **Motto:** Measure first. Understand patterns. Optimize later.

---

## Key Features (V1.0)

- **Hybrid food entry:** Deterministic multiline natural-language parsing (no LLM, no internet), context-aware local search, favorites (with manual ordering), saved meals (one-tap logging), and manual food creation.
- **Personal food library:** Brand, aliases, serving size/unit, optional weight/volume equivalents, verification status, data source, primary 6 nutrients + expandable micronutrients, and food-specific custom portions.
- **Strict nutritional integrity:** Missing values are stored as absent/`null` (never `0`). Cross-density conversions are never invented. Every logged entry retains an immutable nutritional snapshot that survives library edits, saved-meal edits, and backup/restore.
- **Smart confirmation & Undo:** Previously verified exact matches save immediately; new, ambiguous, incomplete, unconverted, or unusual (`>= 5×` serving or `>= 2,000 kcal`) entries prompt review. Unique `transactionId` prevents double-tap duplicates while allowing intentional repeat entries.
- **Daily status & honest reporting:** Days are explicitly `Unlogged`, `Partially Logged`, or `Complete`. Unlogged days are never treated as fasting days or averaged. Weekly (Sunday start, 00:00 local) and monthly summaries show explicit day counts and exclude complete days missing a specific nutrient from *that* nutrient's average.
- **Minimalist Maritime UI:** Light and dark mode support, progressive disclosure dashboard, accessible touch targets (`>= 44px`), native system fonts, `>= 16px` body text, and no horizontal scrolling.
- **Data ownership:** IndexedDB local persistence, offline Service Worker, Excel-compatible CSV export (UTF-8 BOM + formula-injection protection), and full JSON backup & validated transactional replace-restore.
- **Empty by default + optional Sample Data:** Starts completely empty with no invented foods. Includes a clearly marked, one-tap removable *Sample Data* loader in Settings for exploring features before adding your own labels.

---

## Local Development

### Prerequisites
- Node.js LTS (verified with `v26.15.1` and `npm` `11.21.3`)

*(Note on Windows PowerShell: if `.ps1` script execution is restricted, use `npm.cmd` instead of `npm`.)*

### Commands
```powershell
npm.cmd install
npm.cmd run dev        # Start local dev server
npm.cmd run typecheck  # TypeScript strict check
npm.cmd test           # Run Vitest automated acceptance suite
npm.cmd run build      # Typecheck + build production static bundle into dist/
npm.cmd run preview    # Preview the built dist/ bundle locally
```

---

## Installing on iPhone (Home Screen PWA)

1. Host the contents of `dist/` on an **HTTPS** static host (required by iOS Safari for Service Workers and standalone PWA installation).
2. Open the HTTPS URL in **Safari** on your iPhone.
3. Tap **Share** (square with upward arrow) → **Add to Home Screen**.
4. Confirm **Food Tracker** and tap **Add**.
5. Launch from your Home Screen icon for offline standalone use.

---

## Static HTTPS Deployment Guide *(do not deploy without approval)*

The `dist/` folder is purely static (zero backend, zero API keys, zero environment variables). Any free static host works:

- **Cloudflare Pages:** Connect repo or drag-and-drop `dist/` (build command: `npm run build`, output directory: `dist`).
- **Netlify:** Drag-and-drop `dist/` onto Netlify Drop or configure build command `npm run build` and publish directory `dist`.
- **GitHub Pages:** Serve `dist/` over HTTPS (`vite.config.ts` already uses `base: './'` so subpath hosting works cleanly).

---

## Backup & Restoration

- **Backup:** Go to **Settings → Download JSON Backup**. Files are named `FoodTracker_Backup_YYYY-MM-DD_HHMM.json` using your device's local date and time.
- **Restore:** Go to **Settings → Restore from JSON**, select a backup file, review the validation preview (record counts & export timestamp), and explicitly confirm replace-restore. Corrupt or invalid files are rejected safely without altering existing data.
- **Reminder:** Browser IndexedDB storage is local to the device and is *not* a permanent backup. Safari on iOS can clear browser storage under low disk space or prolonged inactivity. Keep periodic JSON backups in iCloud Drive, Files, or another safe location.

---

## Project Structure

```text
public/
  manifest.webmanifest   # PWA manifest (standalone, portrait, burger icons)
  sw.js                  # Offline-first app-shell Service Worker
  icons/                 # Minimalist maritime burger SVG + PNGs (180, 192, 512)
src/
  domain/                # Pure, unit-tested business logic (no UI)
    types.ts             # Normalized data model types
    nutrients.ts         # Nutrient catalog & rounding/formatting helpers
    dates.ts             # Local 00:00 boundaries, Sunday week math
    units.ts             # Hybrid units & strict density-safe conversions
    nutrition.ts         # Scaling, immutable snapshots, aggregation
    parser.ts            # Deterministic multiline text parser
    search.ts            # Local context-aware ranked search
    csv.ts               # Excel-compatible CSV export (17 columns)
    backup.ts            # JSON backup schema validation & integrity checks
    sampleData.ts        # Optional user-triggered sample dataset
  db/
    database.ts          # IndexedDB v1 schema & versioned migrations
    repository.ts        # Transactional CRUD, dedup, Undo, backup/restore
  components/            # Bottom sheet, Quick Add, editors, icons
  views/                 # Today, History, Foods, Reports, Settings
  styles/                # Maritime light/dark CSS tokens & layout styles
tests/
  domain.test.ts         # AT-001, AT-002, AT-003, AT-007, AT-012, search, CSV
  database.test.ts       # AT-004, AT-005, AT-006, AT-008, AT-009, sample data
```

---

## Known Limitations (V1.0)

- **Manual restore replaces dataset:** Merge-based restoration is deferred past V1.0 per `SPEC.md`.
- **Archiving UI deferred to V1.1:** Schema and CSV export already include `isArchived` / `Archived Status` (defaulting to active) for forward compatibility.
- **No barcode/photo/OCR/external database:** Deferred to V1.1/V1.2 per `SPEC.md` scope freeze.
- **iOS storage limits:** Local IndexedDB is subject to Safari storage policies; periodic manual JSON backups are strongly recommended.
- **Production deployment pending approval:** App is verified locally only until you authorize hosting.
