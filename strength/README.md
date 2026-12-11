# DC Strength Profile

Strength and conditioning dashboard for Deer Creek (football pilot). One file, no build step: `index.html`.
Live at `/strength/`.

## What it does
- Radar dashboard per athlete against the starter benchmark, position average, team average or growth over time.
- Point system on 9 tests plus attendance (10 possible): Spike 1-3, Six Point 4-6, Eight Point 7-9, Ten Point 10.
  Ten Point is not possible without meeting the attendance goal.
- Tests: Bench, Squat, Clean, 40-yd, Vertical, Broad, Flying 10, Static 10, RSI.
- Every position is its own group (QB, RB, WR, TE, OL, DL, LB, CB, S, ST). An athlete can have more than one (TE/LB).
- Roster import (CSV or XLSX, columns found automatically), results import (CSV or XLSX with column matching),
  daily attendance with Late and notes, roster editor, backup and restore.

## Data and privacy
Everything is stored in the browser on the device (`localStorage`, key `strength_v1`). There is **no sync yet**:
each device has its own copy, so download a backup after each testing day. The XLSX reader (SheetJS) loads from
cdnjs the first time an `.xlsx` file is opened; CSV works offline.

This repo is public. **Never commit student names, rosters, results or backup files.** `.gitignore` in this folder
blocks the common export formats as a safety net; do not work around it.

## Next
Passcode sign-in and server sync (a dedicated `dc-strength` program), reusing the suite's login and document sync.
