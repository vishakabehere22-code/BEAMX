# BEAMX – Smart RCC Beam Designer (IS 456:2000)

Full-stack RCC beam structural analysis, design, detailing, comparison, and PDF reporting application built with React, TypeScript, Vite, Express, and built-in SQLite (`node:sqlite`).

## Requirements

- **Node.js 22.5 or newer** (Node.js 22 LTS or newer, e.g., v26.15, works out of the box).
- Check installed version: `node -v`

## Quick Start (Easiest — Windows)

1. **Extract the ZIP file first** (right-click → **Extract All...**). Do **not** open the `.zip` directly in VS Code.
2. Double-click **`START_BEAMX.bat`** inside the extracted folder.
   - It automatically runs `npm.cmd install` the first time, starts the server, and opens `http://localhost:3000`.

## Quick Start (macOS / Linux)

```bash
chmod +x start_beamx.sh
./start_beamx.sh
```

## Quick Start (VS Code Terminal)

1. Open VS Code → **File → Open Folder...** → choose the **extracted** folder (the one containing `package.json`).
2. Press `` Ctrl + ` `` to open the terminal.
3. Run:
   ```bash
   npm.cmd install
   npm.cmd run dev
   ```
   *(On macOS/Linux use `npm install` and `npm run dev`.)*
4. Open **`http://localhost:3000`** in your browser.

Or use VS Code's menu: **Terminal → Run Task → BEAMX: Start App (Port 3000)**.

## Common Issues

- **`npm.ps1 cannot be loaded because running scripts is disabled` (Windows PowerShell):**
  Use `npm.cmd install` and `npm.cmd run dev`, or simply run `START_BEAMX.bat`.
- **`Cannot display binary file` when opening `data/beamx.db`:**
  That is normal — `beamx.db` is the SQLite database file, not a code file. Open files inside `src/` or `server/` to view the code (for example `src/App.tsx` or `server.ts`).
- **Port 3000 already in use:**
  Stop the other app, or run:
  - Windows PowerShell: `$env:PORT=3001; npm.cmd run dev`
  - macOS / Linux: `PORT=3001 npm run dev`

## Useful Commands

- Start development server: `npm run dev`
- Production server (after build): `npm run build && npm start`
- Run engineering tests: `npx tsx tests/beamx.test.ts`
- Type check: `npm run lint`
