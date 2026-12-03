/* One place to bump on every deploy: SUITE_BUILD (the sw.js cache name follows it).
   Big update: raise SUITE_MAJOR and set SUITE_BASE to the build it starts at, so the little number starts again at 001. */
var SUITE_MAJOR=2,SUITE_BASE=200,SUITE_BUILD=300;
var SUITE_VER='V'+SUITE_MAJOR+'.'+String(SUITE_BUILD-SUITE_BASE).padStart(3,'0');
