/* Regulations of Pokémon Champions VGC, oldest first. Dates are inclusive, in the calendar published by Victory Road
   (victoryroad.pro/champions-regulations). Used by the app and by tools/update-stats.js.
   limitless: the format id Limitless TCG gives its tournaments.
   collect: statistics are collected for it. Set it only when src/data.js covers the Pokémon and items of the regulation.
   lastEvent: the last official event played with it, when that is after its end (tools/official-events.json says which). */
var REGS=[
 {id:'M-A',from:'2026-04-08',to:'2026-06-16',limitless:'M-A',collect:false},
 {id:'M-B',from:'2026-06-17',to:'2026-09-08',limitless:'M-B',collect:false},
 {id:'M-C',from:'2026-09-09',to:'2026-12-01',limitless:'M-C',collect:true,lastEvent:'2026-12-06'},
 {id:'M-D',from:'2026-12-02',to:'2027-03-03',limitless:'M-D',collect:false}
];
/* each file in src/stats/ adds the statistics of one regulation */
var STATS_DATA=[];
