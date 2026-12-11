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
Everything is saved in the browser on the device first (`localStorage`, key `strength_v1`), so the tool works offline.
Optional sync: Backup & settings > Sync > sign in with the program id and passcode. The sign-in is kept under its own
key (`strength_sync`) and never touches the suite's `suite_sync` sign-in. Download a backup after each testing day anyway.

### How sync works
- Documents on the suite server, per program: `str/roster`, `str/settings`, `str/res/<year>` (results) and
  `str/att/<yyyy-mm>` (attendance). Size stays well under the server's 1.5 MB per document limit.
- Merge is per record: the newest edit of each result, roster entry or attendance day wins; deletions are remembered
  as tombstones so they reach other devices. Edits on two devices to different records are both kept.
- Anyone with the program passcode sees all of the data, so share it only with staff.
- Server side, `server/src/index.js` only gained the `str/...` document keys. No new tables.
- Create the program once (suite app > Sync > Sign in > First-time setup, admin key), for example id `dc-strength`. The XLSX reader (SheetJS) loads from
cdnjs the first time an `.xlsx` file is opened; CSV works offline.

This repo is public. **Never commit student names, rosters, results or backup files.** `.gitignore` in this folder
blocks the common export formats as a safety net; do not work around it.

## Next
A "sport" setting on programs so signing in to the suite routes `dc-strength` to this tool.
