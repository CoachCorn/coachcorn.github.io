/* One place to bump on every deploy: SUITE_BUILD (the sw.js cache name follows it). Shown as V<SUITE_MAJOR>.<2-digit little number>.
   Big update: change SUITE_MAJOR (2.1 -> 2.2 or 3.0) and set SUITE_BASE to the build it starts at, so the little number starts again at 00. */
var SUITE_MAJOR='2.1',SUITE_BASE=300,SUITE_BUILD=324;
var SUITE_VER='V'+SUITE_MAJOR+'.'+String(SUITE_BUILD-SUITE_BASE).padStart(2,'0');
