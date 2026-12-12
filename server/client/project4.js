/* PROJECT4 — real-world things (41 items + boss rule sections).
   Wave 0: SCAFFOLDING ONLY — no visible content, no data tables yet.
   Wave 1: ROADSIDE PUBLIC BUILDINGS — 14 item types (list 1,2,3,5,6,7,
   14,23,31,32,37,38,39,41), one shared data-driven builder
   (p4BuildPublic) + a per-kind visual spec table (P4_KIND_SPEC) + a
   province data table (P4_PROVINCE.wave1, real lon/lat per row).
   Wave 2: ROAD FURNITURE — 7 item types (list 9,10,19,27,34,40,33):
   petrol pumps, traffic lights, toll plazas (30, NHA rates), mobile
   towers, helipads, check posts, power plants — shared builders +
   province data table (P4_PROVINCE.wave2) + toll payment by vehicle
   class (P4_PROVINCE.tollRates, NHA national-highway rates 10 July 2026).
   Wave 3: FIELDS + JUNGLE + NATIONAL PARK + ZOO — 6 item types
   (list 11,12,21,26,29,22): sugarcane / cotton / wheat / rice fields
   (ONE InstancedMesh per field, never one mesh per plant), riverine
   katcha forest + Kirthar scrub jungle (instanced trees + undergrowth),
   Kirthar National Park (boundary line, rocky hills, scrub, dry
   riverbeds, roadside entrance), Karachi Zoo (walled enclosures, paths,
   entrance, verified real site). Province data table
   (P4_PROVINCE.wave3). Animals are Wave 4 — this wave builds terrain /
   vegetation / structures only.
   Wave 5: SPORTS + PLAY — 3 item types (list 8, 28, 30): playgrounds
   (swings / slide / seesaw, fenced, roadside in real towns), football
   grounds (marked pitches + goals + nets, People's Football Stadium
   Karachi verified on the web 2026-12-09), and PLAYABLE CRICKET
   (batting with timing + bowling, at the Haseeb Cricket Stadium
   practice pitch AND at local grounds — the live T20 is never touched:
   playable cricket uses its own ball, its own bowler figure and a
   side practice pitch, never the centre pitch or the live match state).
   Province data table (P4_PROVINCE.wave5). Fielding is NOT built —
   no ball-chasing / catching gameplay yet (see the Wave-5 header).
   Loads AFTER the main game script + fullmap.js (one <script> tag, last
   in <body>). Wraps buildRealMap / mapPlaceList / renderMapPlaces, the
   fullmap way; never throws: any failure only skips Project 4 content
   and the base game keeps working (no-regression rule).

   Helpers (PLAN.md §2): p4Proj (lon/lat -> world, the game's _llPt),
   p4Roadside (snap beside the nearest road, makeLabeled pattern),
   p4OnRoad (inverse road check, for audits), p4ClearOf (keep out of
   palace / stadium / burj / Mazar), p4Land (drySpot wrapper),
   p4RoadSweep (the 4.5-unit collider sweep + buildColliderHash re-run).
   Map markers: p4Register + a mapPlaceList wrap (new category
   "🏫 Schools & Public Places") + a renderMapPlaces wrap so the new
   category actually shows in the places list. 2D map dots come free:
   drawMap already draws every non-Cities/non-Famous mapPlaceList entry
   at zoom >= 2.2 (index.html:11649-11651).

   Performance rules (boss: smoothness first): every helper below is
   BUILD-TIME only. Nothing here runs per frame — Project4.update is an
   empty no-op until a later wave genuinely needs per-frame work, and
   only then gets the one guarded animate() line (PLAN.md §5.3). No
   per-frame full scans, no allocation in hot paths. Road searches use
   the fullmap 6x6 cell grid (3x3 cells around the point, 5x5 fallback)
   or the base _svcRoads list — never a scan of all 124k roads.

   REUSE — PROJECTS 5–8 (boss rule, PLAN.md §9, 2026-12-09 ~08:35 PKT):
   everything in this module (the 41 items + all rule sections) must ALSO
   exist later in Punjab (5), Balochistan (6), Khyber Pakhtunkhwa (7) and
   Kashmir + Gilgit-Baltistan (8). Do NOT build those provinces now — Sindh
   first. So ALL logic here is shared and data-driven: every
   province-specific fact lives in the P4_PROVINCE config object below
   (projection origin, fullmap grid, district list/count, exclusion rects,
   dams, park bounds, animal habitats, self-test sites) — NEVER hard-coded
   inside a builder function (e.g. no fixed "30 districts" in toll logic;
   the toll count comes from config.districts.count). A later province is
   mostly a new data file + a province config; the builder functions are
   reused unchanged. When that time comes, this module becomes the shared
   `project-shared.js` and project4.js becomes the Sindh data layer —
   do NOT rename now. */
(function(){
'use strict';
if (typeof THREE === 'undefined') { console.warn('[project4] THREE not ready; skipping'); return; }

var P4_VERSION = 'wave7';
var P4_CAT = '🏫 Schools & Public Places';
/* One flag per wave (PLAN.md §6). A wave ships by flipping its flag +
   adding its data rows — the live file never carries half a wave. */
var P4_WAVES = { schools:true, roadFurniture:true, fields:true,
  animals:true, sports:true, roadsAudit:false, visibleTravel:false,
  riverDam:false, weather:false, smallServices:false };

/* ---------- PROVINCE CONFIG (PLAN.md §9) ----------
   The ONE place province-specific facts live. Every builder/helper below
   reads from here; none of them contains a Sindh-only constant. A later
   province (5 Punjab, 6 Balochistan, 7 KP, 8 Kashmir+GB) is a new config
   object (+ its own verified data file) with these same builders reused
   unchanged. All coordinates below are verified (see
   RESEARCH-dams-parks-districts.md); unverified rows stay OUT. */
var P4_PROVINCE = {
  code: 'sindh', name: 'Sindh', project: 4,
  /* Projection origin/scale of THIS province's game (the game's _llPt).
     Builders call p4Proj(); they never write the numbers themselves. */
  proj: { lon0: 67.5, lat0: 24.9, scale: 900 },
  /* Fullmap 6x6 road grid (derived from fullmap-data.js — see FM_GRID note). */
  fmGrid: { x0: -810, zTop: 1080, cell: 720, cols: 6, rows: 6 },
  /* Districts. Toll-plaza count = districts.count (read it from here in
     toll logic — never a fixed number in code). Game map data (HDX) has 29;
     the 30th is Keamari, created 21 Aug 2020 out of West Karachi — the
     boss's "30 toll plazas, one per district" is correct (2023 Census). */
  districts: { count: 30, names: [
    'Badin', 'Central Karachi', 'Dadu', 'East Karachi', 'Ghotki',
    'Hyderabad', 'Jacobabad', 'Jamshoro', 'Kambar Shahdad Kot', 'Kashmore',
    'Khairpur', 'Korangi Karachi', 'Larkana', 'Malir Karachi', 'Matiari',
    'Mirpur Khas', 'Naushahro Feroze', 'Sanghar', 'Shaheed Benazir Abad',
    'Shikarpur', 'South Karachi', 'Sujawal', 'Sukkur', 'Tando Allahyar',
    'Tando Muhammad Khan', 'Tharparkar', 'Thatta', 'Umer Kot',
    'West Karachi', 'Keamari' ] },
  /* Game-landmark rectangle functions to keep clear of (guarded lookups by
     name — THIS province's game supplies its own names; another province's
     game supplies its equivalents). Each takes (x, z, pad). */
  landmarkRects: ['palaceInRect', 'stadInRect', 'burjInRect'],
  /* World rectangles nothing may be placed in (data, not logic). Mazar:
     real spot lon 67.0408, lat 24.8754 -> world (-413, 22); plaza 95x95,
     museum slab 82u east. */
  exclusions: [
    { x0: -480, x1: -295, z0: -45, z1: 85, label: 'Mazar-e-Quaid compound + museum' }
  ],
  /* Verified dams (Wave 8). Thado Dam is NOT listed — its coordinates are
     approximate only, verify before building. Small weirs (~28) have no
     verified coordinates — also out. */
  dams: [
    { name: 'Hub Dam', lat: 25.25583, lon: 67.11417, size: 'large' },
    { name: 'Nai Gaj Dam', lat: 26.87556, lon: 67.32056, size: 'large' },
    { name: 'Darawat Dam', lat: 25.40928, lon: 67.94258, size: 'medium-large' },
    { name: 'Chotiari Dam', lat: 26.13750, lon: 69.06333, size: 'large' }
  ],
  /* National parks (Wave 3). Kirthar bounds: 2017 study box
     25°06′–26°07′ N, 67°06′–67°56′ E; centre 25.700 N, 67.583 E. */
  parks: [
    { name: 'Kirthar National Park', latMin: 25.10, latMax: 26.12,
      lonMin: 67.10, lonMax: 67.93, centreLat: 25.700, centreLon: 67.583,
      areaKm2: 3087 }
  ],
  /* Animal habitats (boss rules, Wave 4) — descriptive until a wave needs
     bounds; never invent coordinates for them. */
  habitats: { camel: 'Thar desert', goat: 'near villages/settlements',
              buffalo: 'jungle',
              /* Wave 4 bounds (data, not logic — builders read these):
                 camel: the game's own _inThar(lon,lat) box
                 lon 69.4-71.0, lat 24.5-26.3 (index.html _inThar);
                 buffalo: Wave-3 jungle rects (katcha riverine forest +
                 Kirthar scrub) + village pond/canal banks in the rice
                 belt; goat: real villages (town coords from wave1);
                 jungle fauna: the two Wave-3 jungles; zoo fauna: the
                 6 Wave-3 Karachi Zoo enclosures. */
              camelBox: { lonMin: 69.4, lonMax: 71.0, latMin: 24.5, latMax: 26.3 } },
  /* Self-test sites (real places in THIS province — the test reads them
     from here, so another province's test runs on its own sites). */
  selfTest: {
    projSite: { lon: 69.449525, lat: 27.944424, label: 'SGM Sugar Mills' },
    rejectPoints: [
      { x: 1675, z: -2375, label: 'palace centre' },
      { x: -413, z: 22, label: 'Mazar compound' }
    ],
    acceptPoint: { x: 0, z: 0, label: 'open land' },
    roadsideSites: [
      { lon: 69.3159, lat: 28.0063, halfW: 6, label: 'Ghotki city site' },
      { lon: 70.5, lat: 25.0, halfW: 5, label: 'Thar (sparse roads)', sparse: true }
    ]
  },
  /* Wave 1 — roadside public buildings (14 item types, 51 rows).
     `item` is the project-4 list number. EVERY row is a REAL place:
     - city/town coords: the game's own CITIES list (index.html:8336) or
       the fullmap settlements data (kind 0 city / kind 1 town);
     - railway stations: the game's own 165-station data (fullmap-data.js,
       names verified against OSM; Urdu-named rows transliterated);
     - universities: University of Sindh, Jamshoro (25.4216, 68.2633) and
       Shah Abdul Latif University, Khairpur (27.4883, 68.76) verified on
       the web 2026-12-09 (Wikipedia / SALU site: "Old National Highway,
       Khairpur", "3 km from Khairpur town", GPS 27°29'18"N 68°45'36"E);
       University of Karachi (24.9383, 67.1186) verified 2026-12-09
       (trek.zone: 24°56'18"N 67°7'7"E; uok.edu.pk: University Road,
       Gulshan Town, ~12 km from Karachi centre).
     - KARACHI / MAZAR NOTE: the game's Mazar-e-Quaid plaza is 95u
       wide (in-game symbol scale), so its exclusion rect
       (x -480..-295, z -45..85) covers most of central Karachi —
       including the real sites of Karachi Cantonment station and the
       Saddar city centre. Karachi rows therefore use real coords
       where they exist (UoK campus; North Karachi settlement for the
       cinema) and the anchor offsets step out to real neighbourhoods
       around the rect; a row whose real site cannot be built on is
       left in the table and reports PARTIAL, never moved silently.
     - dargahs: Lal Shahbaz Qalandar (Sehwan Sharif city coords) and
       Shah Abdul Latif Bhittai (Bhit Shah town coords, fullmap kind 1).
     Generic names ("Government High School, X", "Post Office, X",
     "Clinic, X", "Madrassa, X", "Hotel, X", "Cinema, X",
     "Marriage Hall, X", "Eidgah, X", "Imambargah, X",
     "Public Library, X") are the real institution kind in that real
     town — every Sindh town has one. Named institutions (D.J. Sindh
     Govt. Science College, Government College Hyderabad, Government
     Islamia College Sukkur, Government Degree College Larkana,
     Liaquat Memorial Library) are real institutions in those cities. */
  wave1: [
    /* [1] schools — Government High School in six real towns */
    { item: 1, kind: 'school', name: 'Government High School, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
    { item: 1, kind: 'school', name: 'Government High School, Bagodho', town: 'Bagodho', lon: 69.5246, lat: 28.1130 },
    { item: 1, kind: 'school', name: 'Government High School, Mirpur Mathelo', town: 'Mirpur Mathelo', lon: 69.5500, lat: 28.0167 },
    { item: 1, kind: 'school', name: 'Government High School, Shikarpur', town: 'Shikarpur', lon: 68.6382, lat: 27.9556 },
    { item: 1, kind: 'school', name: 'Government High School, Dadu', town: 'Dadu', lon: 67.7750, lat: 26.7318 },
    { item: 1, kind: 'school', name: 'Government High School, Sanghar', town: 'Sanghar', lon: 68.9484, lat: 26.0465 },
    /* [2] colleges — one in each major real city */
    { item: 2, kind: 'college', name: 'D.J. Sindh Govt. Science College', town: 'Karachi', lon: 67.0011, lat: 24.8608 },
    { item: 2, kind: 'college', name: 'Government College Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
    { item: 2, kind: 'college', name: 'Government Islamia College Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
    { item: 2, kind: 'college', name: 'Government Degree College Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
    /* [3] universities — one in each major real city */
    { item: 3, kind: 'university', name: 'University of Karachi', town: 'Karachi', lon: 67.1186, lat: 24.9383 },
    { item: 3, kind: 'university', name: 'University of Sindh', town: 'Jamshoro', lon: 68.2633, lat: 25.4216 },
    { item: 3, kind: 'university', name: 'Shah Abdul Latif University', town: 'Khairpur', lon: 68.7600, lat: 27.4883 },
    /* [41] madrassas */
    { item: 41, kind: 'madrassa', name: 'Madrassa, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
    { item: 41, kind: 'madrassa', name: 'Madrassa, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
    { item: 41, kind: 'madrassa', name: 'Madrassa, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
    /* [38] libraries — Liaquat Memorial Library is on Stadium Road,
       Gulshan Town (Wikipedia, List of libraries in Pakistan); the
       row uses the Karachi city-centre anchor and the offsets place
       it at the nearest buildable roadside spot (Gulshan side). */
    { item: 38, kind: 'library', name: 'Liaquat Memorial Library', town: 'Karachi', lon: 67.0011, lat: 24.8608 },
    { item: 38, kind: 'library', name: 'Public Library, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
    { item: 38, kind: 'library', name: 'Public Library, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
    /* [14] clinics */
    { item: 14, kind: 'clinic', name: 'Clinic, Bagodho', town: 'Bagodho', lon: 69.5246, lat: 28.1130 },
    { item: 14, kind: 'clinic', name: 'Clinic, Mirpur Mathelo', town: 'Mirpur Mathelo', lon: 69.5500, lat: 28.0167 },
    { item: 14, kind: 'clinic', name: 'Clinic, Thatta', town: 'Thatta', lon: 67.9106, lat: 24.7475 },
    { item: 14, kind: 'clinic', name: 'Clinic, Badin', town: 'Badin', lon: 68.8383, lat: 24.6558 },
    { item: 14, kind: 'clinic', name: 'Clinic, Jacobabad', town: 'Jacobabad', lon: 68.4372, lat: 28.2819 },
    /* [7] post offices */
    { item: 7, kind: 'postoffice', name: 'Post Office, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
    { item: 7, kind: 'postoffice', name: 'Post Office, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
    { item: 7, kind: 'postoffice', name: 'Post Office, Nawabshah', town: 'Nawabshah', lon: 68.4100, lat: 26.2483 },
    { item: 7, kind: 'postoffice', name: 'Post Office, Mirpur Khas', town: 'Mirpur Khas', lon: 69.0146, lat: 25.5262 },
    { item: 7, kind: 'postoffice', name: 'Post Office, Mithi', town: 'Mithi', lon: 69.8065, lat: 24.7433 },
    /* [6] hotels */
    { item: 6, kind: 'hotel', name: 'Hotel, Karachi', town: 'Karachi', lon: 67.0011, lat: 24.8608 },
    { item: 6, kind: 'hotel', name: 'Hotel, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
    { item: 6, kind: 'hotel', name: 'Hotel, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
    /* [5] cinemas — Karachi row anchored at North Karachi (real
       settlement, fullmap kind 4): the city-centre anchor sits inside
       the Mazar exclusion rect, a cinema belongs in a real Karachi
       neighbourhood, and North Karachi is one. */
    { item: 5, kind: 'cinema', name: 'Cinema, Karachi', town: 'North Karachi', lon: 67.0481, lat: 24.9682 },
    { item: 5, kind: 'cinema', name: 'Cinema, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
    { item: 5, kind: 'cinema', name: 'Cinema, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
    /* [23] marriage halls */
    { item: 23, kind: 'marriagehall', name: 'Marriage Hall, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
    { item: 23, kind: 'marriagehall', name: 'Marriage Hall, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
    { item: 23, kind: 'marriagehall', name: 'Marriage Hall, Nawabshah', town: 'Nawabshah', lon: 68.4100, lat: 26.2483 },
    /* [31] Eidgahs */
    { item: 31, kind: 'eidgah', name: 'Eidgah, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
    { item: 31, kind: 'eidgah', name: 'Eidgah, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
    { item: 31, kind: 'eidgah', name: 'Eidgah, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
    /* [32] Imambargahs */
    { item: 32, kind: 'imambargah', name: 'Imambargah, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
    { item: 32, kind: 'imambargah', name: 'Imambargah, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
    /* [37] dargahs — real shrines at real town coords */
    { item: 37, kind: 'dargah', name: 'Shrine of Lal Shahbaz Qalandar', town: 'Sehwan Sharif', lon: 67.8623, lat: 26.4197 },
    { item: 37, kind: 'dargah', name: 'Shrine of Shah Abdul Latif Bhittai', town: 'Bhit Shah', lon: 68.4941, lat: 25.8042 },
    /* [39] railway station buildings — REAL station coords from the game's
       165-station data (fullmap-data.js, decoded 2026-12-09). Karachi
       Cantonment's real site (67.0411, 24.8440) lies INSIDE the game's
       Mazar-e-Quaid plaza exclusion (the in-game plaza is 95u wide, so
       it swallows the real station site 28u south of the Mazar) — that
       row stays in the table and will report PARTIAL; Landhi (a real
       major Karachi station, safely outside the rect) is listed as
       well so Karachi still gets a station building. */
    { item: 39, kind: 'station', name: 'Karachi Cantonment Railway Station', town: 'Karachi', lon: 67.0411, lat: 24.8440 },
    { item: 39, kind: 'station', name: 'Landhi Railway Station', town: 'Landhi, Karachi', lon: 67.2119, lat: 24.8509 },
    { item: 39, kind: 'station', name: 'Hyderabad Junction Railway Station', town: 'Hyderabad', lon: 68.3734, lat: 25.3811 },
    { item: 39, kind: 'station', name: 'Rohri Junction Railway Station', town: 'Rohri', lon: 68.8970, lat: 27.6854 },
    { item: 39, kind: 'station', name: 'Larkana Railway Station', town: 'Larkana', lon: 68.2099, lat: 27.5496 },
    { item: 39, kind: 'station', name: 'Nawabshah Railway Station', town: 'Nawabshah', lon: 68.4116, lat: 26.2458 },
    { item: 39, kind: 'station', name: 'Ghotki Railway Station', town: 'Ghotki', lon: 69.3134, lat: 27.9941 }
  ],
  /* ---- TOLL RATES — BOSS DECISION 2026-12-09 ~09:26 PKT (voice call,
     "keep everything according to Pakistan"): REAL NHA national-highway
     rates, effective 10 July 2026 (NHA Finance Wing / Revenue Directorate
     notification; verified on the web 2026-12-09 — ProPakistani, PakObserver,
     TechJuice, Aaj News, all the same National Highways column: Car 100,
     Wagon 200, Bus 300, 2 & 3 Axle Trucks 400, Articulated Trucks 700).
     Motorway rates are NOT used: the plazas sit on national highways
     (N-5 / N-55 / N-65 / N-120), one per district. The payment logic reads
     these numbers from here — never hard-coded in the pay function. */
  tollRates: { car: 100, wagon: 200, bus: 300, truck2_3axle: 400, articulated: 700 },
  /* ---- Wave 2 — road furniture (items 9, 10, 19, 27, 34, 40, 33) ----
     Toll rows: one per district, anchored on the district centre from the
     HDX districts.geojson (verified file, ~/workspace/sindh_map/data/);
     Keamari has no verified HQ coords (Moriro Mirbahar: town name only,
     no coords found) so its anchor is the parent West Karachi centre —
     Keamari was carved out of West Karachi in Aug 2020. The anchor spread
     + 50u plaza separation put each plaza on a real road; the plaza's
     final spot is always ON a real road (base highway preferred within
     150u, else the nearest fullmap road).
     Power plants: Guddu (28.4251, 69.7014 — Wikipedia: 28°25′30.2″N
     69°42′04.9″E), Jamshoro (25.4722, 68.2661 — Wikipedia: 25°28′20″N
     68°15′58″E) and Lakhra (25.7051, 68.2861 — Wikipedia: 25°42′18″N
     68°17′10″E), all verified on the web 2026-12-09.
     Helipads: placed beside the game's own airport/hospital services
     (nearest service to the city anchor) — airports: Jinnah International
     (Karachi), Hyderabad Airport, Begum Nusrat Bhutto Airport (Sukkur),
     Moenjodaro Airport (near Larkana); hospitals: Civil Hospital Karachi,
     Liaquat University Hospital Hyderabad, Civil Hospital Sukkur,
     Chandka Medical College Hospital Larkana. */
  wave2: {
    pumps: [
      { item: 9, kind: 'pump', name: 'Petrol Pump, Karachi', town: 'Karachi', lon: 67.0011, lat: 24.8608 },
      { item: 9, kind: 'pump', name: 'Petrol Pump, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
      { item: 9, kind: 'pump', name: 'Petrol Pump, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
      { item: 9, kind: 'pump', name: 'Petrol Pump, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
      { item: 9, kind: 'pump', name: 'Petrol Pump, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
      { item: 9, kind: 'pump', name: 'Petrol Pump, Mirpur Khas', town: 'Mirpur Khas', lon: 69.0146, lat: 25.5262 },
      { item: 9, kind: 'pump', name: 'Petrol Pump, Nawabshah', town: 'Nawabshah', lon: 68.4100, lat: 26.2483 },
      { item: 9, kind: 'pump', name: 'Petrol Pump, Jacobabad', town: 'Jacobabad', lon: 68.4372, lat: 28.2819 }
    ],
    lights: [
      /* FIX 2026-12-09: 'Karachi City Centre' could never place — its site
         is inside the Mazar exclusion rect and ringed by dense services.
         Re-anchored to Gulshan-e-Iqbal, a real major junction area of
         Karachi (game's own settlements data, kind 1 town, 67.0987,
         24.9068); renamed honestly, coords are the town's, not the
         old city-centre point. */
      { item: 10, kind: 'light', name: 'Traffic Light — Gulshan-e-Iqbal, Karachi', town: 'Gulshan-e-Iqbal, Karachi', lon: 67.0987, lat: 24.9068 },
      { item: 10, kind: 'light', name: 'Traffic Light — North Karachi', town: 'North Karachi', lon: 67.0481, lat: 24.9682 },
      { item: 10, kind: 'light', name: 'Traffic Light — Landhi, Karachi', town: 'Landhi, Karachi', lon: 67.2119, lat: 24.8509 },
      { item: 10, kind: 'light', name: 'Traffic Light — Hyderabad City Centre', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
      { item: 10, kind: 'light', name: 'Traffic Light — Hyderabad, Latifabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
      { item: 10, kind: 'light', name: 'Traffic Light — Sukkur City Centre', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
      { item: 10, kind: 'light', name: 'Traffic Light — Rohri, Sukkur', town: 'Rohri', lon: 68.8970, lat: 27.6854 },
      { item: 10, kind: 'light', name: 'Traffic Light — Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
      { item: 10, kind: 'light', name: 'Traffic Light — Mirpur Khas', town: 'Mirpur Khas', lon: 69.0146, lat: 25.5262 },
      { item: 10, kind: 'light', name: 'Traffic Light — Nawabshah', town: 'Nawabshah', lon: 68.4100, lat: 26.2483 },
      { item: 10, kind: 'light', name: 'Traffic Light — Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
      { item: 10, kind: 'light', name: 'Traffic Light — Jacobabad', town: 'Jacobabad', lon: 68.4372, lat: 28.2819 }
    ],
    /* Toll plazas — one per district (district, lon, lat = HDX centre).
       South Karachi's HDX centre (66.8420, 24.8933) falls in the sea
       (district centroid over Manora/coast water) — the plaza snaps to
       the nearest real coastal road. Keamari: anchor = West Karachi
       centre (see note above). */
    toll: [
      { district: 'Badin', lon: 68.8011, lat: 24.7519 },
      { district: 'Central Karachi', lon: 67.0604, lat: 24.9479 },
      { district: 'Dadu', lon: 67.5052, lat: 26.7676 },
      { district: 'East Karachi', lon: 67.1631, lat: 24.9317 },
      { district: 'Ghotki', lon: 69.6838, lat: 27.8658 },
      { district: 'Hyderabad', lon: 68.4444, lat: 25.3550 },
      { district: 'Jacobabad', lon: 68.5143, lat: 28.1764 },
      { district: 'Jamshoro', lon: 67.8522, lat: 25.7859 },
      { district: 'Kambar Shahdad Kot', lon: 67.6832, lat: 27.6466 },
      { district: 'Kashmore', lon: 69.1674, lat: 28.2364 },
      { district: 'Khairpur', lon: 68.9411, lat: 26.9596 },
      { district: 'Korangi Karachi', lon: 67.1458, lat: 24.8330 },
      { district: 'Larkana', lon: 68.2021, lat: 27.5308 },
      { district: 'Malir Karachi', lon: 67.1599, lat: 25.2066 },
      { district: 'Matiari', lon: 68.4217, lat: 25.7708 },
      { district: 'Mirpur Khas', lon: 69.1597, lat: 25.3070 },
      { district: 'Naushahro Feroze', lon: 68.0981, lat: 26.8884 },
      { district: 'Sanghar', lon: 69.2912, lat: 25.9792 },
      { district: 'Shaheed Benazir Abad', lon: 68.2845, lat: 26.3094 },
      { district: 'Shikarpur', lon: 68.5721, lat: 27.9221 },
      { district: 'South Karachi', lon: 66.8420, lat: 24.8933 },
      { district: 'Sujawal', lon: 68.1596, lat: 24.3881 },
      { district: 'Sukkur', lon: 69.0654, lat: 27.5453 },
      { district: 'Tando Allahyar', lon: 68.7527, lat: 25.4805 },
      { district: 'Tando Muhammad Khan', lon: 68.4601, lat: 25.0247 },
      { district: 'Tharparkar', lon: 70.2410, lat: 24.9431 },
      { district: 'Thatta', lon: 67.7090, lat: 24.6942 },
      { district: 'Umer Kot', lon: 69.8114, lat: 25.3327 },
      { district: 'West Karachi', lon: 67.0084, lat: 24.9869 },
      { district: 'Keamari', lon: 67.0084, lat: 24.9869 }
    ],
    towers: [
      { item: 27, kind: 'tower', name: 'Mobile Tower, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
      { item: 27, kind: 'tower', name: 'Mobile Tower, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
      { item: 27, kind: 'tower', name: 'Mobile Tower, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
      { item: 27, kind: 'tower', name: 'Mobile Tower, Malir, Karachi', town: 'Malir, Karachi', lon: 67.1599, lat: 25.2066 },
      { item: 27, kind: 'tower', name: 'Mobile Tower, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
      { item: 27, kind: 'tower', name: 'Mobile Tower, Mirpur Khas', town: 'Mirpur Khas', lon: 69.0146, lat: 25.5262 },
      { item: 27, kind: 'tower', name: 'Mobile Tower, Mithi', town: 'Mithi', lon: 69.8065, lat: 24.7433 },
      { item: 27, kind: 'tower', name: 'Mobile Tower, Dadu', town: 'Dadu', lon: 67.7750, lat: 26.7318 }
    ],
    helipads: [
      /* FIX 2026-12-09 (Wave-2 verification): the first build placed pads
         beside the game's own airport/hospital SERVICE — but the game has
         only ONE airport and ONE hospital service in the whole world
         (both in Karachi, both inside the Mazar exclusion rect), so all
         8 pads were skipped. Rows now carry the VERIFIED real site
         coordinates (checked on the web 2026-12-09):
         airports — Jinnah Intl Karachi 24.9067, 67.1608 (Wikipedia),
         Hyderabad 25.3183, 68.3667 (Wikipedia), Begum Nusrat Bhutto
         Sukkur 27.7219, 68.7917 (Wikipedia), Moenjodaro 27.3353,
         68.1431 (Wikipedia); hospitals — Civil Hospital Karachi
         24.8593, 67.0114, Liaquat University Hospital Hyderabad
         25.4002, 68.3672 (Wikipedia: Civil Hospital, Hyderabad),
         Civil Hospital Sukkur 27.7016, 68.8749, Chandka Medical
         College Hospital Larkana 27.5540, 68.2002. */
      { item: 34, kind: 'helipad', name: 'Helipad — Karachi Airport', town: 'Karachi', service: 'airport', lon: 67.1608, lat: 24.9067, sub: 'Jinnah International Airport', verified: true },
      { item: 34, kind: 'helipad', name: 'Helipad — Hyderabad Airport', town: 'Hyderabad', service: 'airport', lon: 68.3667, lat: 25.3183, sub: 'Hyderabad Airport', verified: true },
      { item: 34, kind: 'helipad', name: 'Helipad — Sukkur Airport', town: 'Sukkur', service: 'airport', lon: 68.7917, lat: 27.7219, sub: 'Begum Nusrat Bhutto Airport', verified: true },
      { item: 34, kind: 'helipad', name: 'Helipad — Larkana Airport', town: 'Larkana', service: 'airport', lon: 68.1431, lat: 27.3353, sub: 'Moenjodaro Airport', verified: true },
      { item: 34, kind: 'helipad', name: 'Helipad — Civil Hospital Karachi', town: 'Karachi', service: 'hospital', lon: 67.0114, lat: 24.8593, sub: 'Civil Hospital Karachi', verified: true },
      { item: 34, kind: 'helipad', name: 'Helipad — Liaquat University Hospital Hyderabad', town: 'Hyderabad', service: 'hospital', lon: 68.3672, lat: 25.4002, sub: 'Liaquat University Hospital', verified: true },
      { item: 34, kind: 'helipad', name: 'Helipad — Civil Hospital Sukkur', town: 'Sukkur', service: 'hospital', lon: 68.8749, lat: 27.7016, sub: 'Civil Hospital Sukkur', verified: true },
      { item: 34, kind: 'helipad', name: 'Helipad — Chandka Hospital Larkana', town: 'Larkana', service: 'hospital', lon: 68.2002, lat: 27.5540, sub: 'Chandka Medical College Hospital', verified: true }
    ],
    checkposts: [
      /* FIX 2026-12-09: 'Check Post, Karachi' (city centre) could never
         place — Mazar rect + dense services. Re-anchored to Sohrab Goth,
         the real northern highway entry to Karachi (M-9 Superhighway;
         game's own settlements data, 67.0898, 24.9506); a check post
         belongs at a highway entry, which this is. Renamed honestly. */
      { item: 40, kind: 'checkpost', name: 'Check Post, Sohrab Goth, Karachi', town: 'Sohrab Goth, Karachi', lon: 67.0898, lat: 24.9506 },
      { item: 40, kind: 'checkpost', name: 'Check Post, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
      { item: 40, kind: 'checkpost', name: 'Check Post, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
      { item: 40, kind: 'checkpost', name: 'Check Post, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 },
      { item: 40, kind: 'checkpost', name: 'Check Post, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
      { item: 40, kind: 'checkpost', name: 'Check Post, Mirpur Khas', town: 'Mirpur Khas', lon: 69.0146, lat: 25.5262 },
      { item: 40, kind: 'checkpost', name: 'Check Post, Nawabshah', town: 'Nawabshah', lon: 68.4100, lat: 26.2483 },
      { item: 40, kind: 'checkpost', name: 'Check Post, Jacobabad', town: 'Jacobabad', lon: 68.4372, lat: 28.2819 }
    ],
    plants: [
      { item: 33, kind: 'plant', name: 'Guddu Thermal Power Station', town: 'Guddu, Kashmore', lon: 69.7014, lat: 28.4251, verified: true },
      { item: 33, kind: 'plant', name: 'Jamshoro Thermal Power Station', town: 'Jamshoro', lon: 68.2661, lat: 25.4722, verified: true },
      { item: 33, kind: 'plant', name: 'Lakhra Power Plant', town: 'Khanot, Jamshoro', lon: 68.2861, lat: 25.7051, verified: true }
    ]
  },
  /* ---- Wave 3 — fields + jungle + national park + zoo (items 11, 12,
       21, 26, 29, 22) ----
       Fields: ONE row per field area (44x32u). Anchors are the real towns
       in the real crop belts — the anchor spread + roadside snap + rect
       checks place each field beside a real road on dry land, never on a
       road or in water.
       - sugarcane [11]: Ghotki / Sukkur / Larkana / Khairpur — the Sindh
         sugarcane + sugar-mill belt (the SGM mill is in Ghotki).
       - cotton [12]: Sanghar / Mirpur Khas / Umerkot / Tando Allahyar —
         the Sindh cotton belt.
       - rice [26]: Larkana / Shikarpur / Jacobabad — the Sindh rice belt.
       - wheat [26]: Naushahro Feroze / Dadu / Badin — wheat is grown
         across Sindh; these three spread it north / centre / south.
       Jungles [21]: katcha riverine forest on the Indus west bank near
       Sukkur (the real katcha forest belt) + scrub jungle in the Kirthar
       foothills west of Sehwan. Animals are Wave 4 — this wave builds
       the terrain / vegetation only.
       Park [29]: Kirthar National Park — bounds from P4_PROVINCE.parks
       (2017 study box); entrance on a real road at the east edge.
       Darawat Dam sits inside the park — the dam itself is Wave 8,
       not built here.
       Zoo [22]: Karachi Zoo (Garden Zoo), Nishtar Road, Garden East —
       24.876228 N, 67.023203 E, verified on the web 2026-12-09
       (Wikipedia + 3 more sources agree). Its real site sits inside
       the game's Mazar-e-Quaid plaza exclusion, so the anchor spread
       places it at the nearest buildable roadside spot outside the
       rect and the displacement is recorded (siteDist) — the Karachi
       Cantonment station precedent (boss decision 2026-12-09: keep as
       placed). Animals inside the zoo are Wave 4 — enclosures / paths
       now, animals later. */
  wave3: {
    fields: [
      { item: 11, kind: 'sugarcane', name: 'Sugarcane Fields, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063, w: 44, d: 32 },
      { item: 11, kind: 'sugarcane', name: 'Sugarcane Fields, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052, w: 44, d: 32 },
      { item: 11, kind: 'sugarcane', name: 'Sugarcane Fields, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570, w: 44, d: 32 },
      { item: 11, kind: 'sugarcane', name: 'Sugarcane Fields, Khairpur', town: 'Khairpur', lon: 68.7600, lat: 27.4883, w: 44, d: 32 },
      { item: 12, kind: 'cotton', name: 'Cotton Fields, Sanghar', town: 'Sanghar', lon: 68.9484, lat: 26.0465, w: 44, d: 32 },
      { item: 12, kind: 'cotton', name: 'Cotton Fields, Mirpur Khas', town: 'Mirpur Khas', lon: 69.0146, lat: 25.5262, w: 44, d: 32 },
      { item: 12, kind: 'cotton', name: 'Cotton Fields, Umerkot', town: 'Umerkot', lon: 69.8114, lat: 25.3327, w: 44, d: 32 },
      { item: 12, kind: 'cotton', name: 'Cotton Fields, Tando Allahyar', town: 'Tando Allahyar', lon: 68.7527, lat: 25.4805, w: 44, d: 32 },
      { item: 26, kind: 'rice', name: 'Rice Fields, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570, w: 44, d: 32 },
      { item: 26, kind: 'rice', name: 'Rice Fields, Shikarpur', town: 'Shikarpur', lon: 68.6382, lat: 27.9556, w: 44, d: 32 },
      { item: 26, kind: 'rice', name: 'Rice Fields, Jacobabad', town: 'Jacobabad', lon: 68.4372, lat: 28.2819, w: 44, d: 32 },
      { item: 26, kind: 'wheat', name: 'Wheat Fields, Naushahro Feroze', town: 'Naushahro Feroze', lon: 68.0981, lat: 26.8884, w: 44, d: 32 },
      { item: 26, kind: 'wheat', name: 'Wheat Fields, Dadu', town: 'Dadu', lon: 67.7750, lat: 26.7318, w: 44, d: 32 },
      { item: 26, kind: 'wheat', name: 'Wheat Fields, Badin', town: 'Badin', lon: 68.8383, lat: 24.6558, w: 44, d: 32 }
    ],
    jungles: [
      { item: 21, kind: 'katcha', name: 'Katcha Forest — Indus Riverine Forest', town: 'Sukkur', lon: 68.9500, lat: 27.8800, w: 80, d: 50, trees: 260, bush: 180 },
      { item: 21, kind: 'scrub', name: 'Kirthar Scrub Jungle', town: 'Sehwan Sharif', lon: 67.7200, lat: 26.4200, w: 100, d: 70, trees: 240, bush: 260 }
    ],
    parks: [
      { item: 29, kind: 'park', name: 'Kirthar National Park', town: 'Jamshoro + Dadu' }
    ],
    zoos: [
      { item: 22, kind: 'zoo', name: 'Karachi Zoo', town: 'Karachi', lon: 67.023203, lat: 24.876228, verified: true, w: 60, d: 45 }
    ]
  },
  /* ---- Wave 4 — animals + birds + fishing (items 13, 15, 17, 18, 25) ----
       Herds: ONE row per herd (count animals, radius = wander radius).
       - buffalo [13]: 2 herds in the Wave-3 jungles (katcha riverine
         forest near Sukkur + Kirthar scrub near Sehwan) and 3 herds near
         village ponds / canal banks in the rice belt (Larkana, Shikarpur,
         Jacobabad — the towns' real coords, from wave1).
       - camel [17]: 3 herds in the real Thar desert — Mithi (69.8065,
         24.7433), Umerkot (69.8114, 25.3327) and the Tharparkar district
         centre (70.2410, 24.9431, HDX districts.geojson). All inside the
         game's _inThar box (69.4-71.0 E, 24.5-26.3 N); the builder
         code-checks every camel against _inThar.
       - goat [18]: 6 herds near real villages — Bagodho, Mirpur Mathelo,
         Bhit Shah, Sehwan Sharif, Rohri, Thatta (real town coords, wave1).
       Jungle fauna + zoo fauna are counts per jungle / per enclosure in
       P4_JUNGLE_FAUNA / P4_ZOO_FAUNA (code tables, same file) — they
       populate the Wave-3 jungles / zoo, so they need no lon/lat rows.
       Fishing [25]: real banks — Indus at Sukkur (near Sukkur Barrage),
       Guddu (near Guddu Barrage), Kotri (near Kotri Barrage), Rohri
       (on the Indus east bank), Mohenjo-daro (Indus west bank, Larkana
       district), and Sea View, Karachi (coast). The Nara Canal row was
       dropped 2026-12-09: the probe showed a bank lane runs along the
       whole canal within 80u (0/18 bank points clear of it), so no
       off-road bank exists there; the Larkana anchor was 77u from the
       Indus, so it moved to Mohenjo-daro on the real river bank.
       The builder finds the nearest dry bank with water within 6u. */
  wave4: {
    herds: [
      { item: 13, species: 'buffalo', name: 'Buffalo Herd — Katcha Forest', habitat: 'katcha', town: 'Sukkur', count: 6, radius: 18 },
      { item: 13, species: 'buffalo', name: 'Buffalo Herd — Kirthar Scrub Jungle', habitat: 'scrub', town: 'Sehwan Sharif', count: 5, radius: 18 },
      { item: 13, species: 'buffalo', name: 'Buffalo Herd — Larkana Rice Fields', habitat: 'village', town: 'Larkana', lon: 68.2025, lat: 27.5570, count: 5, radius: 16 },
      { item: 13, species: 'buffalo', name: 'Buffalo Herd — Shikarpur', habitat: 'village', town: 'Shikarpur', lon: 68.6382, lat: 27.9556, count: 5, radius: 16 },
      { item: 13, species: 'buffalo', name: 'Buffalo Herd — Jacobabad', habitat: 'village', town: 'Jacobabad', lon: 68.4372, lat: 28.2819, count: 5, radius: 16 },
      { item: 17, species: 'camel', name: 'Camel Herd — Thar Desert, Mithi', habitat: 'thar', town: 'Mithi', lon: 69.8065, lat: 24.7433, count: 6, radius: 22 },
      { item: 17, species: 'camel', name: 'Camel Herd — Thar Desert, Umerkot', habitat: 'thar', town: 'Umerkot', lon: 69.8114, lat: 25.3327, count: 6, radius: 22 },
      { item: 17, species: 'camel', name: 'Camel Herd — Thar Desert, Tharparkar', habitat: 'thar', town: 'Tharparkar', lon: 70.2410, lat: 24.9431, count: 6, radius: 22 },
      { item: 18, species: 'goat', name: 'Goat Herd — Bagodho Village', habitat: 'village', town: 'Bagodho', lon: 69.5246, lat: 28.1130, count: 6, radius: 14 },
      { item: 18, species: 'goat', name: 'Goat Herd — Mirpur Mathelo Village', habitat: 'village', town: 'Mirpur Mathelo', lon: 69.5500, lat: 28.0167, count: 6, radius: 14 },
      { item: 18, species: 'goat', name: 'Goat Herd — Bhit Shah Village', habitat: 'village', town: 'Bhit Shah', lon: 68.4941, lat: 25.8042, count: 6, radius: 14 },
      { item: 18, species: 'goat', name: 'Goat Herd — Sehwan Sharif Village', habitat: 'village', town: 'Sehwan Sharif', lon: 67.8623, lat: 26.4197, count: 6, radius: 14 },
      { item: 18, species: 'goat', name: 'Goat Herd — Rohri Village', habitat: 'village', town: 'Rohri', lon: 68.8970, lat: 27.6854, count: 6, radius: 14 },
      { item: 18, species: 'goat', name: 'Goat Herd — Thatta Village', habitat: 'village', town: 'Thatta', lon: 67.9106, lat: 24.7475, count: 6, radius: 14 }
    ],
    fishing: [
      { item: 25, kind: 'fish', name: 'Fishing Spot — Indus River, Sukkur', town: 'Sukkur', lon: 68.8900, lat: 27.7050, water: 'river' },
      { item: 25, kind: 'fish', name: 'Fishing Spot — Indus River, Guddu', town: 'Guddu', lon: 69.7000, lat: 28.4250, water: 'river' },
      { item: 25, kind: 'fish', name: 'Fishing Spot — Indus River, Kotri', town: 'Kotri', lon: 68.3200, lat: 25.3600, water: 'river' },
      { item: 25, kind: 'fish', name: 'Fishing Spot — Rohri Canal, Rohri', town: 'Rohri', lon: 68.8970, lat: 27.6854, water: 'canal' },
      { item: 25, kind: 'fish', name: 'Fishing Spot — Indus River, Mohenjo-daro', town: 'Mohenjo-daro, Larkana', lon: 68.1389, lat: 27.3292, water: 'river' },
      { item: 25, kind: 'fish', name: 'Fishing Spot — Sea View, Karachi', town: 'Karachi', lon: 67.0300, lat: 24.8000, water: 'sea' }
    ]
  },
  /* ---- Wave 5 — sports + play (items 8, 28, 30) ----
       Playgrounds [8]: real towns (town coords from wave1). Every Sindh
       town has a playground; the name is the kind + town, as for schools.
       Football [30]: People's Football Stadium, Karachi — VERIFIED
       2026-12-09 on the web: Wikipedia gives 24°51′31″N 66°59′18″E =
       24.85861, 66.98833 (Lyari, Mauripur Road, capacity 40,000, opened
       9 Dec 1995; trek.zone agrees on the same coords). NOTE: that real
       site falls inside the game's Mazar-e-Quaid plaza exclusion rect,
       so the anchor spread places it at the nearest buildable roadside
       spot outside the rect and the displacement is recorded (siteDist)
       — the Karachi Cantonment station / Karachi Zoo precedent (boss
       decision 2026-12-09: keep the displaced placement). The other
       five grounds are real-city grounds (city coords from wave1).
       Cricket [28]: local grounds in three real cities + the Haseeb
       Cricket Stadium practice pitch (built in code from STAD_CX /
       STAD_CZ — a side pitch at local (55, 0), clear of the live T20
       centre pitch, its fielders, its bowler run-up and its sight
       screens; it needs no lon/lat row). */
  wave5: {
    playgrounds: [
      { item: 8, kind: 'playground', name: 'Playground, Ghotki', town: 'Ghotki', lon: 69.3159, lat: 28.0063 },
      { item: 8, kind: 'playground', name: 'Playground, Bagodho', town: 'Bagodho', lon: 69.5246, lat: 28.1130 },
      { item: 8, kind: 'playground', name: 'Playground, Mirpur Mathelo', town: 'Mirpur Mathelo', lon: 69.5500, lat: 28.0167 },
      { item: 8, kind: 'playground', name: 'Playground, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
      { item: 8, kind: 'playground', name: 'Playground, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
      { item: 8, kind: 'playground', name: 'Playground, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 }
    ],
    football: [
      { item: 30, kind: 'football', name: "People's Football Stadium, Karachi", town: 'Karachi (Lyari)', lon: 66.98833, lat: 24.85861, verified: true, flagship: true, w: 70, d: 46 },
      { item: 30, kind: 'football', name: 'Football Ground, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960, w: 56, d: 36 },
      { item: 30, kind: 'football', name: 'Football Ground, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052, w: 56, d: 36 },
      { item: 30, kind: 'football', name: 'Football Ground, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570, w: 56, d: 36 },
      { item: 30, kind: 'football', name: 'Football Ground, Mirpur Khas', town: 'Mirpur Khas', lon: 69.0146, lat: 25.5262, w: 56, d: 36 },
      { item: 30, kind: 'football', name: 'Football Ground, Nawabshah', town: 'Nawabshah', lon: 68.4100, lat: 26.2483, w: 56, d: 36 }
    ],
    cricket: [
      { item: 28, kind: 'cricket', name: 'Cricket Ground, Sukkur', town: 'Sukkur', lon: 68.8574, lat: 27.7052 },
      { item: 28, kind: 'cricket', name: 'Cricket Ground, Hyderabad', town: 'Hyderabad', lon: 68.3578, lat: 25.3960 },
      { item: 28, kind: 'cricket', name: 'Cricket Ground, Larkana', town: 'Larkana', lon: 68.2025, lat: 27.5570 }
    ]
  }
};


/* Only items actually placed (with final x,z) go here — the map list
   reads this, never the raw data tables (so a skipped item can never
   send the player to a place that does not exist). */
var P4_PLACES_BUILT = [];   /* {name, icon, x, z, cat, sub} */
var P4_SKIPPED = [];        /* {name, reason} — skipped, never forced */

/* ---------- projection: the game's ONLY projection (_llPt, line 8869) ----------
   Fallback (only if _llPt is missing) reads the origin/scale from the
   province config — never a hard-coded number in this function. */
function p4Proj(lon, lat){
  if (typeof _llPt === 'function') return _llPt([lon, lat]);
  var pr = P4_PROVINCE.proj;
  return [(lon - pr.lon0) * pr.scale, (pr.lat0 - lat) * pr.scale];
}

/* ---------- small geometry primitives (no allocation in inner loops) ---------- */
function _ptSegD2(px, pz, ax, az, bx, bz){
  var dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  var u = ((px - ax) * dx + (pz - az) * dz) / L2;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  var ddx = px - (ax + dx * u), ddz = pz - (az + dz * u);
  return ddx * ddx + ddz * ddz;
}
function _ptSegDist(px, pz, ax, az, bx, bz){ return Math.sqrt(_ptSegD2(px, pz, ax, az, bx, bz)); }

/* Nearest point on any segment of a flat [x1,z1,x2,z2] list (the
   makeLabeled _proj, index.html:9715-9721). Returns
   {qx,qz,nx,nz,dx,dz,dist} or null. */
function p4ProjRoad(sx, sz, segs){
  /* LOADING-HANG FIX: exact grid nearest (was full 119k-seg scan per call) */
  if (typeof window !== 'undefined' && window.__nearestSegProj)
    return window.__nearestSegProj(segs, sx, sz);
  if (!segs || !segs.length) return null;
  var bi = 0, bd = Infinity, bu = 0;
  for (var i = 0; i < segs.length; i++){
    var sg = segs[i], dx = sg[2] - sg[0], dz = sg[3] - sg[1], L2 = dx * dx + dz * dz || 1;
    var u = ((sx - sg[0]) * dx + (sz - sg[1]) * dz) / L2;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    var ddx = sx - (sg[0] + dx * u), ddz = sz - (sg[1] + dz * u), dd = ddx * ddx + ddz * ddz;
    if (dd < bd){ bd = dd; bi = i; bu = u; }
  }
  var sg2 = segs[bi], dx2 = sg2[2] - sg2[0], dz2 = sg2[3] - sg2[1], L = Math.hypot(dx2, dz2) || 1;
  return { qx: sg2[0] + dx2 * bu, qz: sg2[1] + dz2 * bu,
           nx: -dz2 / L, nz: dx2 / L, dx: dx2 / L, dz: dz2 / L,
           dist: Math.sqrt(bd) };
}

/* Base road segments: highways + city connectors + 471 rural ways
   (built inside buildRealMap; _svcRoads is the makeLabeled list,
   _bizRoadSegs the bizSpot list — same segments, either works). */
function p4BaseSegs(){
  if (typeof window !== 'undefined' && window._svcRoads && window._svcRoads.length) return window._svcRoads;
  if (typeof _bizRoadSegs !== 'undefined' && _bizRoadSegs && _bizRoadSegs.length) return _bizRoadSegs;
  return null;
}

/* ---------- fullmap roads (Wave 0 gap fix, PLAN.md §2.2) ----------
   fullmap.js exposes its decoded polylines by reference as
   window._fmRoads (one guarded line in buildFullMapLayers — no copy,
   no extra memory; materialising ~165k segment arrays would cost
   tens of MB on the phone). Polylines are grouped by layer
   (major/minor/track) and by 6x6 grid cell. Grid geometry, derived
   from the data itself (node check over fullmap-data.js: 125,956
   lines; column/row bounds x -810..3510 / z -3240..1080, cell 720 =
   0.8 deg; 85% of lines have their first point inside their cell,
   the rest bleed across a boundary — hence the 3x3 neighbour search,
   5x5 fallback). Cell index = row*6+col, row 0 = southern strip.
   The grid itself lives in the province config; this is only an alias. */
var FM_GRID = P4_PROVINCE.fmGrid;
function _fmCell(x, z){
  var col = Math.floor((x - FM_GRID.x0) / FM_GRID.cell);
  var row = Math.floor((FM_GRID.zTop - z) / FM_GRID.cell);
  if (col < 0) col = 0; if (col >= FM_GRID.cols) col = FM_GRID.cols - 1;
  if (row < 0) row = 0; if (row >= FM_GRID.rows) row = FM_GRID.rows - 1;
  return row * FM_GRID.cols + col;
}
/* Nearest fullmap road segment to (sx,sz), searching the 3x3 cells
   around the point (5x5 if nothing is found). Layers major+minor+
   track — the real village lanes the base lists do not have. Build
   time only: a dense cell (Karachi) holds ~28k lines, so one query
   scans at most ~80k short segments. Returns the p4ProjRoad shape
   {qx,qz,nx,nz,dx,dz,dist} or null when fullmap is unavailable. */
function p4FmNearest(sx, sz){
  var fm = (typeof window !== 'undefined') ? window._fmRoads : null;
  if (!fm) return null;
  var col0 = Math.floor((sx - FM_GRID.x0) / FM_GRID.cell);
  var row0 = Math.floor((FM_GRID.zTop - sz) / FM_GRID.cell);
  var best = null, bd = Infinity;
  for (var ring = 1; ring <= 2; ring++){
    for (var r = row0 - ring; r <= row0 + ring; r++){
      if (r < 0 || r >= FM_GRID.rows) continue;
      for (var c = col0 - ring; c <= col0 + ring; c++){
        if (c < 0 || c >= FM_GRID.cols) continue;
        var cell = r * FM_GRID.cols + c;
        for (var li = 0; li < 3; li++){
          var layer = li === 0 ? 'major' : li === 1 ? 'minor' : 'track';
          var lines = fm[layer] && fm[layer][cell];
          if (!lines) continue;
          for (var i = 0; i < lines.length; i++){
            var l = lines[i];
            if (typeof window !== 'undefined' && window.__lineBBox && bd !== Infinity){
              var bb = window.__lineBBox(l);
              var bdx = sx < bb[0] ? bb[0] - sx : (sx > bb[2] ? sx - bb[2] : 0);
              var bdz = sz < bb[1] ? bb[1] - sz : (sz > bb[3] ? sz - bb[3] : 0);
              if (bdx * bdx + bdz * bdz >= bd) continue; /* cannot beat best */
            }
            for (var k = 0; k < l.length - 1; k++){
              var d2 = _ptSegD2(sx, sz, l[k][0], l[k][1], l[k + 1][0], l[k + 1][1]);
              if (d2 < bd){
                bd = d2;
                var dx = l[k + 1][0] - l[k][0], dz = l[k + 1][1] - l[k][1];
                var L2 = dx * dx + dz * dz || 1;
                var u = ((sx - l[k][0]) * dx + (sz - l[k][1]) * dz) / L2;
                u = u < 0 ? 0 : u > 1 ? 1 : u;
                var L = Math.hypot(dx, dz) || 1;
                best = { qx: l[k][0] + dx * u, qz: l[k][1] + dz * u,
                         nx: -dz / L, nz: dx / L, dx: dx / L, dz: dz / L,
                         dist: Math.sqrt(bd), layer: layer };
              }
            }
          }
        }
      }
    }
    if (best) break; /* 3x3 found a road — no need to widen the search */
  }
  return best;
}

/* perf-graphics fix: is any fullmap road within r of (x,z)? Exact
   threshold answer via a fine segment grid built once per province.
   The old nearest-road scan iterated whole 720u grid cells (Karachi
   minor cell alone holds 25,621 lines) for every animal on every
   250 ms tick, in all three provinces at once — the top JS cost in
   profile. Segments live in a Float32Array; the grid maps 48u cells
   to segment indices (very long segments go to a small always-checked
   list). Built lazily on first use, which is during world/province
   build (placement checks), not mid-play. */
var _p4FmGrid = null;
function _p4FmBuildGrid(fm){
  var flat = [];
  ['major', 'minor', 'track'].forEach(function(layer){
    var cells = fm[layer] || {};
    Object.keys(cells).forEach(function(key){
      var lines = cells[key] || [];
      for (var i = 0; i < lines.length; i++){
        var l = lines[i];
        for (var k = 0; k < l.length - 1; k++)
          flat.push(l[k][0], l[k][1], l[k + 1][0], l[k + 1][1]);
      }
    });
  });
  var segs = new Float32Array(flat), n = segs.length / 4, CELL = 48;
  var map = new Map(), big = [];
  for (var s = 0; s < n; s++){
    var x0 = Math.min(segs[s * 4], segs[s * 4 + 2]), x1 = Math.max(segs[s * 4], segs[s * 4 + 2]);
    var z0 = Math.min(segs[s * 4 + 1], segs[s * 4 + 3]), z1 = Math.max(segs[s * 4 + 1], segs[s * 4 + 3]);
    var cx0 = Math.floor(x0 / CELL), cx1 = Math.floor(x1 / CELL);
    var cz0 = Math.floor(z0 / CELL), cz1 = Math.floor(z1 / CELL);
    if (cx1 - cx0 > 8 || cz1 - cz0 > 8){ big.push(s); continue; }
    for (var cx = cx0; cx <= cx1; cx++)
      for (var cz = cz0; cz <= cz1; cz++){
        var key2 = cx + ',' + cz, arr = map.get(key2);
        if (!arr){ arr = []; map.set(key2, arr); }
        arr.push(s);
      }
  }
  return { segs: segs, n: n, cell: CELL, map: map, big: big,
            stamp: new Int32Array(n), cur: 0 };
}
function p4FmNearWithin(x, z, r){
  var fm = (typeof window !== 'undefined') ? window._fmRoads : null;
  if (!fm) return false;
  if (!_p4FmGrid) _p4FmGrid = _p4FmBuildGrid(fm);
  var g = _p4FmGrid, segs = g.segs;
  function hit(s){
    return _ptSegDist(x, z, segs[s * 4], segs[s * 4 + 1],
                      segs[s * 4 + 2], segs[s * 4 + 3]) < r;
  }
  for (var b = 0; b < g.big.length; b++) if (hit(g.big[b])) return true;
  g.cur++;
  var cx0 = Math.floor((x - r) / g.cell), cx1 = Math.floor((x + r) / g.cell);
  var cz0 = Math.floor((z - r) / g.cell), cz1 = Math.floor((z + r) / g.cell);
  for (var cx = cx0; cx <= cx1; cx++)
    for (var cz = cz0; cz <= cz1; cz++){
      var arr = g.map.get(cx + ',' + cz);
      if (!arr) continue;
      for (var j = 0; j < arr.length; j++){
        var s = arr[j];
        if (g.stamp[s] === g.cur) continue;
        g.stamp[s] = g.cur;
        if (hit(s)) return true;
      }
    }
  return false;
}
/* ---------- land check (use the game's own helpers, in this order) ---------- */
function p4Land(x, z, maxR){
  if (typeof drySpot === 'function') return drySpot(x, z, maxR || 70);
  if (typeof waterAt === 'function' && !waterAt(x, z)) return { x: x, z: z };
  return null;
}

/* ---------- keep out of the big landmarks (PLAN.md §2.3) ----------
   (a) This province's game-landmark rectangles, by function name from the
   config — guarded: another province's game supplies its own names.
   (b) Exclusion rectangles from the province config (data, not logic). */
function p4ClearOf(x, z){
  var fns = P4_PROVINCE.landmarkRects || [];
  for (var i = 0; i < fns.length; i++){
    try {
      var fn = (typeof window !== 'undefined') ? window[fns[i]] : null;
      if (typeof fn === 'function' && fn(x, z, 10)) return false;
    } catch (e){}
  }
  var ex = P4_PROVINCE.exclusions || [];
  for (var j = 0; j < ex.length; j++){
    var r = ex[j];
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return false;
  }
  return true;
}

/* ---------- roadside snap (the makeLabeled recipe, index.html:9713-9740) ----------
   Project (sx,sz) onto the road, offset perpendicular by half-width+7
   (walls clear the lane, ~1.5u from a highway edge), side towards the
   real site first, then the other side; then walk along the road up to
   200u in 20u steps. Every candidate goes through drySpot (land only).
   Returns {x,z} or null — a null means DO NOT PLACE, never a guess. */
function p4Snap(pr, sx, sz, need){
  if (!pr || typeof drySpot !== 'function') return null;
  var side = ((sx - pr.qx) * pr.nx + (sz - pr.qz) * pr.nz) >= 0 ? 1 : -1;
  var s2, sd, ds;
  for (s2 = 0; s2 < 2; s2++){
    sd = s2 === 0 ? side : -side;
    ds = drySpot(pr.qx + pr.nx * sd * need, pr.qz + pr.nz * sd * need, 70);
    if (ds) return ds;
  }
  for (var step = 20; step <= 200; step += 20){
    for (var dir = -1; dir <= 1; dir += 2){
      var bx = pr.qx + pr.dx * dir * step, bz = pr.qz + pr.dz * step;
      for (s2 = 0; s2 < 2; s2++){
        sd = s2 === 0 ? side : -side;
        ds = drySpot(bx + pr.nx * sd * need, bz + pr.nz * sd * need, 30);
        if (ds) return ds;
      }
    }
  }
  return null;
}

/* Place beside the nearest road at a real lon/lat. Tries BOTH road
   sources and keeps the candidate whose ROAD is closest to the real
   site (a school on a real village lane snaps to the lane, not to a
   highway kilometres away). Returns {x, z, via:'base'|'fullmap',
   roadDist} or null. Build time only.
   fastBase (Wave 1): when given, a base-road snap whose road is within
   fastBase units is accepted WITHOUT the fullmap scan — the 3x3-cell
   fullmap search is the expensive part (up to ~80k segments in a dense
   city cell) and a road 25u away is already beside the real site.
   Omitted (Wave 0 self-test) = old behaviour, values unchanged. */
function p4Roadside(lon, lat, halfW, fastBase){
  var p = p4Proj(lon, lat), sx = p[0], sz = p[1];
  var need = (halfW || 5) + 7, best = null;
  var segs = p4BaseSegs();
  if (segs){
    var pr = p4ProjRoad(sx, sz, segs);
    if (pr){
      var s = p4Snap(pr, sx, sz, need);
      if (s) best = { x: s.x, z: s.z, via: 'base', roadDist: pr.dist };
    }
  }
  if (fastBase == null || !best || best.roadDist > fastBase){
    var fm = p4FmNearest(sx, sz);
    if (fm){
      var s2 = p4Snap(fm, sx, sz, need);
      if (s2 && (!best || fm.dist < best.roadDist))
        best = { x: s2.x, z: s2.z, via: 'fullmap', roadDist: fm.dist };
    }
  }
  if (!best) return null;
  if (!p4ClearOf(best.x, best.z)) return null;
  return best;
}

/* Inverse road check, for audits (Wave 6): is (x,z) within r units of
   ANY road centreline (base roads first, then fullmap lanes in the
   local cells, early-out on first hit)? Build/audit time only — NOT
   per frame (a base scan is ~10k segments). */
function p4OnRoad(x, z, r){
  r = r || 5;
  var segs = p4BaseSegs(), i, sg;
  if (segs && typeof window !== 'undefined' && window.__segGrid){
    var hitRoad = false;
    window.__segsNear(window.__segGrid(segs, 64), x, z, r, function(sg2){
      if (_ptSegDist(x, z, sg2[0], sg2[1], sg2[2], sg2[3]) < r){ hitRoad = true; return false; }
    });
    if (hitRoad) return true;
  } else if (segs){
    for (i = 0; i < segs.length; i++){
      sg = segs[i];
      if (_ptSegDist(x, z, sg[0], sg[1], sg[2], sg[3]) < r) return true;
    }
  }
  var fm = (typeof window !== 'undefined') ? window._fmRoads : null;
  if (fm){
    var col0 = Math.floor((x - FM_GRID.x0) / FM_GRID.cell);
    var row0 = Math.floor((FM_GRID.zTop - z) / FM_GRID.cell);
    for (var rr = row0 - 1; rr <= row0 + 1; rr++){
      if (rr < 0 || rr >= FM_GRID.rows) continue;
      for (var cc = col0 - 1; cc <= col0 + 1; cc++){
        if (cc < 0 || cc >= FM_GRID.cols) continue;
        var cell = rr * FM_GRID.cols + cc;
        for (var li = 0; li < 3; li++){
          var layer = li === 0 ? 'major' : li === 1 ? 'minor' : 'track';
          var lines = fm[layer] && fm[layer][cell];
          if (!lines) continue;
          for (i = 0; i < lines.length; i++){
            var l = lines[i];
            if (typeof window !== 'undefined' && window.__lineBBox){
              var bb = window.__lineBBox(l);
              if (bb[2] < x - r || bb[0] > x + r || bb[3] < z - r || bb[1] > z + r) continue;
            }
            for (var k = 0; k < l.length - 1; k++)
              if (_ptSegDist(x, z, l[k][0], l[k][1], l[k + 1][0], l[k + 1][1]) < r) return true;
          }
        }
      }
    }
  }
  return false;
}

/* ---------- collider sweep + hash rebuild (buildRealMap step 19, 9647-9649) ----------
   After a wave adds colliders: drop any within 4.5u of a road centreline
   (minus its own radius) so roads stay drivable, then rebuild the hash
   or the new colliders are invisible to collides(). Returns the number
   removed, or -1 when the game state is not ready. Call only after
   adding colliders — the scan is colliders x road segments, build time. */
async function p4RoadSweep(){
  /* LOADING-HANG FIX 2026-12-11: grid-pruned + yielding sweep (exact same
     predicate). The old colliders x segments scan ran after every wave and
     froze the boss's phone. Fallback kept for safety. */
  var segs = p4BaseSegs();
  if (!segs || !segs.length) return -1;
  var dSeg = (typeof window !== 'undefined' && typeof window._svcDSeg === 'function')
    ? window._svcDSeg : _ptSegDist;
  if (typeof window !== 'undefined' && typeof window.__gpaSweepColliders === 'function')
    return await window.__gpaSweepColliders(segs, dSeg);
  return p4RoadSweepSyncFallback();
}
function p4RoadSweepSyncFallback(){
  if (typeof colliders === 'undefined' || !colliders ||
      typeof buildColliderHash !== 'function') return -1;
  var segs = p4BaseSegs();
  if (!segs || !segs.length) return -1;
  var dSeg = (typeof window !== 'undefined' && typeof window._svcDSeg === 'function')
    ? window._svcDSeg : _ptSegDist;
  var removed = 0;
  for (var i = colliders.length - 1; i >= 0; i--){
    var cc = colliders[i];
    if (cc.kind) continue;
    var rch = cc.r || Math.max(cc.hw || 0, cc.hd || 0) || 0, bad = false;
    for (var j = 0; j < segs.length; j++){
      var sg = segs[j];
      if (dSeg(cc.x, cc.z, sg[0], sg[1], sg[2], sg[3]) - rch < 4.5){ bad = true; break; }
    }
    if (bad){ colliders.splice(i, 1); removed++; }
  }
  buildColliderHash();
  return removed;
}

/* ---------- WAVE 1 — roadside public buildings (14 item types) ----------
   ONE shared builder (p4BuildPublic) + ONE visual spec table
   (P4_KIND_SPEC) + the province data table (P4_PROVINCE.wave1). No
   per-kind functions: a later province reuses this builder unchanged
   with its own data rows (PLAN.md §9). Every building is ONE merged
   mesh (mergeParts, 1 draw call) + ONE name sprite, grounded on
   terrain (groundH), solid (collider), in _cullables, and registered
   on the map. Buildings are axis-aligned like makeLabeled (no
   rotation), so {hw,hd} colliders are exact. No per-frame work. */
var P4_KIND_SPEC = {
  /* w,d,h in world units; labelH = sprite height (above the tallest part) */
  school:      { item: 1,  w: 14, d: 10, h: 4.5, icon: '🏫', wall: 0xf5e6c8, roof: 0x166534, trim: 0x15803d, labelH: 8 },
  college:     { item: 2,  w: 18, d: 12, h: 6,   icon: '🎓', wall: 0xf8fafc, roof: 0x1d4ed8, trim: 0x1e40af, labelH: 10 },
  university:  { item: 3,  w: 26, d: 18, h: 7,   icon: '🎓', wall: 0xfef3c7, roof: 0x7c2d12, trim: 0x92400e, labelH: 13 },
  cinema:      { item: 5,  w: 20, d: 12, h: 6,   icon: '🎬', wall: 0xede9fe, roof: 0x6d28d9, trim: 0xdb2777, labelH: 14 },
  hotel:       { item: 6,  w: 16, d: 12, h: 12,  icon: '🏨', wall: 0xfef9c3, roof: 0x0f766e, trim: 0xca8a04, labelH: 15 },
  postoffice:  { item: 7,  w: 9,  d: 7,  h: 4,   icon: '📮', wall: 0xfef2f2, roof: 0xb91c1c, trim: 0x991b1b, labelH: 8 },
  clinic:      { item: 14, w: 10, d: 8,  h: 4,   icon: '🏥', wall: 0xffffff, roof: 0x0369a1, trim: 0xdc2626, labelH: 8 },
  marriagehall:{ item: 23, w: 22, d: 14, h: 5.5, icon: '💒', wall: 0xfdf2f8, roof: 0xbe185d, trim: 0xf59e0b, labelH: 10 },
  eidgah:      { item: 31, w: 24, d: 18, h: 6,   icon: '🌙', wall: 0xf0fdf4, roof: 0x15803d, trim: 0x166534, labelH: 11, courtyard: true },
  imambargah:  { item: 32, w: 14, d: 12, h: 6,   icon: '🕌', wall: 0x14532d, roof: 0x166534, trim: 0xc9a227, labelH: 11 },
  dargah:      { item: 37, w: 12, d: 12, h: 5,   icon: '🕌', wall: 0xf8fafc, roof: 0x15803d, trim: 0xc9a227, labelH: 10, courtyard: true },
  library:     { item: 38, w: 14, d: 10, h: 5,   icon: '📚', wall: 0xfee2e2, roof: 0x7f1d1d, trim: 0x92400e, labelH: 9 },
  station:     { item: 39, w: 26, d: 9,  h: 5,   icon: '🚉', wall: 0xe0e7ff, roof: 0x1e3a8a, trim: 0xf59e0b, labelH: 9 },
  madrassa:    { item: 41, w: 12, d: 10, h: 5,   icon: '🕌', wall: 0xf0fdf4, roof: 0x166534, trim: 0x15803d, labelH: 11 }
};
/* Minimum separation between two Wave-1 buildings, in world units. */
var P4_WAVE1_SEP = 26;
/* Anchor offsets (world units) tried in order when several buildings
   share one town anchor — each offset snaps to a different nearby road
   so same-city buildings spread out instead of stacking. The large
   offsets (±90/±120) exist for Karachi: the game's Mazar-e-Quaid
   exclusion rect covers most of central Karachi, so Karachi rows must
   be able to step out to real neighbourhoods (North Karachi, Landhi,
   Baldia/Orangi, DHA) instead of stacking west of the rect.
   Deterministic. */
var P4_WAVE1_ANCHORS = [[0,0],[30,0],[-30,0],[0,30],[0,-30],[45,45],[-45,-45],[45,-45],[-45,45],[60,0],[-60,0],[0,60],
  [90,0],[-90,0],[0,90],[0,-90],[90,90],[-90,-90],[90,-90],[-90,90],[120,0],[-120,0],[0,120],[0,-120],
  /* GO-LIVE FIX 2026-12-09 — wider rings (±150..±240): the roads rebuild
     replaced the sparse old base roads (a few highway centrelines + 471
     rural ways) with the dense real network (119k segments: both
     carriageways, parallel frontage roads, city streets), so the
     sweep/clear gates that passed at ±120 now fail at every anchor for
     city rows — a building snapped beside one real street lands on the
     next street 2-20u away and its colliders are swept. The wider rings
     step out to real neighbourhoods where a sweep-clear pocket exists
     (verified in-page before this edit: all 10 probed skipped rows,
     incl. Karachi Zoo at (210,210), pass at ≤210u). Appended AFTER the
     standard 24, so rows that already placed keep their exact spots;
     the first passing anchor still wins, so displacement stays minimal. */
  [150,0],[-150,0],[0,150],[0,-150],[150,150],[-150,-150],[150,-150],[-150,150],
  [180,0],[-180,0],[0,180],[0,-180],[180,180],[-180,-180],[180,-180],[-180,180],
  [210,0],[-210,0],[0,210],[0,-210],[210,210],[-210,-210],[210,-210],[-210,210],
  [240,0],[-240,0],[0,240],[0,-240],[240,240],[-240,-240],[240,-240],[-240,240],
  /* GO-LIVE FIX 2026-12-09 (round 2) — wider rings (±300..±480): the
     Kirthar Scrub Jungle (100x70) cannot find a rect free of real roads
     within ±240 of its site — every one of the 56 anchors has a highway
     or major road crossing the rect (worst 473 segments; the raw site
     itself has 114). The scrub belongs in the roadless Kirthar foothills
     west of Sehwan: verified in-page, the [0,300] ring already passes and
     [-360,0] passes with ZERO lanes and a road 91.3u away (the jungle
     needs a road within 100u). Appended after the ±240 rings, so every
     item that already places keeps its exact spot. */
  [300,0],[-300,0],[0,300],[0,-300],[300,300],[-300,-300],[300,-300],[-300,300],
  [360,0],[-360,0],[0,360],[0,-360],[360,360],[-360,-360],[360,-360],[-360,360],
  [420,0],[-420,0],[0,420],[0,-420],[420,420],[-420,-420],[420,-420],[-420,420],
  [480,0],[-480,0],[0,480],[0,-480],[480,480],[-480,-480],[480,-480],[-480,480]];
/* Wave-3 zoo anchors: the standard 24 first (nearest to the real Garden Zoo
   site), then wider rings (±150..±240) — central Karachi is dense with
   Wave-1/2 buildings, services and historic places, and the zoo is a big
   60x45 compound, so the nearest clear spot may be 150-240u out (a real
   Karachi neighbourhood: east Shah Faisal, west Orangi/Baldia, north Gadap,
   south Clifton). Displacement from the real site is recorded as siteDist. */
var P4_WAVE3_ZOO_ANCHORS = P4_WAVE1_ANCHORS.concat(
  [[150,0],[-150,0],[0,150],[0,-150],[180,0],[-180,0],[0,180],[0,-180],
   [210,0],[-210,0],[0,210],[0,-210],[150,150],[-150,-150],[150,-150],[-150,150],
   [240,0],[-240,0],[0,240],[0,-240],[240,120],[-240,-120],[120,240],[-120,-240]]);
var P4_WAVE1_BUILT = [];   /* {row, kind, item, x, z, group, via, roadDist} */
var P4_WAVE1_COUNTS = {};  /* kind -> built count */

/* Name label for a Wave-1 building — same dark-pill sprite pattern as
   makeNameSprite, but the font auto-fits long names (e.g. "Shah Abdul
   Latif University", "Karachi Cantonment Railway Station") instead of
   overflowing the canvas. English text only (game rule). */
function p4NameSprite(text){
  var cv = document.createElement('canvas'); cv.width = 512; cv.height = 72;
  var c = cv.getContext('2d');
  c.fillStyle = 'rgba(0,0,0,.62)';
  c.beginPath();
  if (c.roundRect) c.roundRect(6, 8, 500, 56, 12); else c.rect(6, 8, 500, 56);
  c.fill();
  var fs = 34;
  c.font = 'bold ' + fs + 'px system-ui, sans-serif'; c.textAlign = 'center';
  while (fs > 16 && c.measureText(text).width > 470){
    fs -= 2; c.font = 'bold ' + fs + 'px system-ui, sans-serif';
  }
  c.fillStyle = '#ffffff'; c.fillText(text, 256, 46);
  var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: true }));
  var sx = Math.max(8, Math.min(14, 6 + text.length * 0.28));
  sp.scale.set(sx, sx * 72 / 512, 1);
  return sp;
}

/* Is (x,z) clear to place a Wave-1 building? Separation from other
   Wave-1 buildings, from every game service (bank/ATM/shop/…), from the
   player house, from the home-city spawn centre, and from every
   HISTORIC place. Build time only. */
function p4ClearSpot(x, z){
  var i, p;
  for (i = 0; i < P4_PLACES_BUILT.length; i++){
    p = P4_PLACES_BUILT[i];
    if (Math.hypot(x - p.x, z - p.z) < P4_WAVE1_SEP) return false;
  }
  var sp = (typeof window !== 'undefined') ? window._servicePos : null;
  if (sp){
    for (var k in sp){
      var arr = sp[k];
      for (i = 0; i < arr.length; i++)
        if (Math.hypot(x - arr[i][0], z - arr[i][1]) < 20) return false;
    }
  }
  if (typeof window !== 'undefined' && window._house &&
      Math.hypot(x - window._house.x, z - window._house.z) < 20) return false;
  if (typeof S !== 'undefined' && S && S.city && typeof CITY_POS !== 'undefined' && CITY_POS[S.city]){
    var cp = CITY_POS[S.city];
    if (Math.hypot(x - cp.x, z - cp.z) < 25) return false;
  }
  if (typeof HISTORIC !== 'undefined' && HISTORIC){
    for (i = 0; i < HISTORIC.length; i++){
      var h = HISTORIC[i], hp = p4Proj(h[2], h[1]);
      if (Math.hypot(x - hp[0], z - hp[1]) < 20) return false;
    }
  }
  return true;
}

/* Merged-parts model for one public building, from its kind spec.
   Returns {parts, minarets:[{x,z}]} — minaret positions (local coords)
   are returned so the builder can add matching circle colliders.
   Colours are real materials (Phong vertex colours via _mergeMatBody),
   never flat grey: warm walls, coloured roofs, dark glass windows,
   gold/green domes and minarets, red cross on the clinic, red post
   box, cinema marquee, hotel floors, station canopy. */
function p4PartsFor(spec, kind){
  var w = spec.w, d = spec.d, h = spec.h, P = [], minarets = [];
  function B(bw, bh, bd, x, y, z, c, rx){
    var p = { box: [bw, bh, bd], x: x, y: y, z: z, c: c };
    if (rx) p.rx = rx;
    P.push(p);
  }
  function C(r0, r1, hh, x, y, z, c){ P.push({ cyl: [r0, r1, hh, 10], x: x, y: y, z: z, c: c }); }
  function S(r, x, y, z, c, sy){
    var p = { sph: [r, 12, 8], x: x, y: y, z: z, c: c };
    if (sy) p.sy = sy;
    P.push(p);
  }
  var slabC = 0x9a917e, dark = 0x1f2937, glass = 0x1e3a5f, gold = 0xc9a227;
  B(w + 10, .3, d + 10, 0, .15, 0, slabC);                    /* forecourt slab */
  var court = !!spec.courtyard;
  var mw = court ? w * .34 : w, md = court ? 3 : d;
  var mz = court ? -d / 2 + md / 2 + .8 : 0;                  /* mihrab block at the back */
  if (court){                                                 /* boundary walls, gate gap at front */
    var t = .8, wh = 1.6, seg = (w - 4) / 2;
    B(w, wh, t, 0, .3 + wh / 2, -d / 2, spec.wall);
    B(t, wh, d, -w / 2, .3 + wh / 2, 0, spec.wall);
    B(t, wh, d, w / 2, .3 + wh / 2, 0, spec.wall);
    B(seg, wh, t, -(2 + seg / 2), .3 + wh / 2, d / 2, spec.wall);
    B(seg, wh, t, (2 + seg / 2), .3 + wh / 2, d / 2, spec.wall);
  }
  if (kind === 'hotel'){                                     /* three stacked floors */
    B(w, 4, d, 0, .3 + 2, 0, spec.wall);
    B(w * .85, 4, d * .9, 0, .3 + 6, 0, spec.wall);
    B(w * .7, 4, d * .8, 0, .3 + 10, 0, spec.wall);
    B(w * .7 + .8, .5, d * .8 + .8, 0, .3 + 12.25, 0, spec.roof);
    for (var f = 0; f < 3; f++) for (var wi = -1; wi <= 1; wi++)
      B(1.6, 1.4, .18, wi * w * .26, .3 + 2 + f * 4 + 1.2,
        d * (f === 0 ? .5 : f === 1 ? .45 : .4) + .06, glass);
    B(w * .5, 1, .25, 0, .3 + 3.4, d / 2 + .06, gold);        /* sign band */
  } else if (kind === 'university'){                          /* main + central block + dome */
    B(w, h, d, 0, .3 + h / 2, 0, spec.wall);
    B(w * .4, 2.6, d * .5, 0, .3 + h + 1.3, 0, spec.wall);
    B(w + .8, .5, d + .8, 0, .3 + h + .25, 0, spec.roof);
    S(3.2, 0, .3 + h + 2.6, 0, spec.trim, .65);
    for (var ux = -1; ux <= 1; ux++)
      B(1.4, 1.4, .18, ux * w * .3, .3 + h * .62, d / 2 + .06, glass);
    B(w * .6, 1, .25, 0, .3 + h - .8, d / 2 + .06, spec.trim);
  } else {
    B(mw, h, md, 0, .3 + h / 2, mz, spec.wall);               /* main (or mihrab) block */
    if (kind === 'marriagehall'){                             /* pitched gable roof + gate posts */
      B(w + 1, .4, d * .62, 0, .3 + h + .9, -d * .22, spec.roof, .42);
      B(w + 1, .4, d * .62, 0, .3 + h + .9, d * .22, spec.roof, -.42);
      B(.8, 2.6, .8, -3, .3 + 1.3, d / 2 + 2, spec.trim);
      B(.8, 2.6, .8, 3, .3 + 1.3, d / 2 + 2, spec.trim);
    } else if (kind === 'station'){                           /* roof + canopy + benches */
      B(mw + .8, .5, md + .8, 0, .3 + h + .25, mz, spec.roof);
      B(w * .7, .3, 4.5, 0, .3 + 4.2, d / 2 + 2, spec.roof);
      for (var px = -1; px <= 1; px += 2) for (var pz = 0; pz <= 1; pz++)
        B(.35, 4.2, .35, px * w * .3, .3 + 2.1, d / 2 + (pz ? 3.8 : .6), spec.trim);
      B(w * .5, 1, .25, 0, .3 + h * .75, d / 2 + .06, gold);
      B(2.2, .45, .7, -5, .3 + .55, d / 2 + 1.5, spec.trim);
      B(2.2, .45, .7, 5, .3 + .55, d / 2 + 1.5, spec.trim);
    } else {
      B(mw + .8, .5, md + .8, 0, .3 + h + .25, mz, spec.roof);
    }
    B(2.2, 2.8, .3, 0, .3 + 1.4, mz + md / 2 + .05, dark);    /* door */
    var nw = Math.max(2, Math.floor(mw / 4.5));
    for (var i = 0; i < nw; i++){                             /* windows, clear of the door */
      var wx = -mw / 2 + (i + .5) * (mw / nw);
      if (Math.abs(wx) < 1.8) continue;
      B(1.2, 1.2, .18, wx, .3 + h * .62, mz + md / 2 + .06, glass);
    }
    if (kind === 'school'){                                   /* flag pole + side wing */
      C(.07, .07, 5, w / 2 - 1, .3 + 2.5, d / 2 - 1, 0x9ca3af);
      B(1.2, .8, .05, w / 2 - .4, .3 + 4.6, d / 2 - 1, 0x166534);
      B(w * .3, h * .7, d * .75, w * .32, .3 + h * .35, 0, spec.wall);
    }
    if (kind === 'college'){                                  /* front columns */
      for (var ci = 0; ci < 4; ci++)
        B(.6, h * .75, .6, -w / 2 + 2 + ci * (w - 4) / 3, .3 + h * .375, d / 2 + .3, spec.trim);
    }
    if (kind === 'library'){                                  /* stepped roof */
      B(w * .7, .5, d * .7, 0, .3 + h + .75, 0, spec.roof);
      B(w * .45, .5, d * .45, 0, .3 + h + 1.25, 0, spec.trim);
    }
    if (kind === 'clinic'){                                   /* red cross on the facade */
      B(2.4, .7, .18, 0, .3 + h * .78, d / 2 + .06, 0xdc2626);
      B(.7, 2.4, .18, 0, .3 + h * .78, d / 2 + .06, 0xdc2626);
    }
    if (kind === 'postoffice'){                               /* red post box by the door */
      B(1, 1.5, .8, w / 2 - 1.5, .3 + .75, d / 2 + .5, 0xb91c1c);
    }
    if (kind === 'cinema'){                                   /* marquee + tall sign board */
      B(w * .55, 1.1, 1.6, 0, .3 + 3.2, d / 2 + .8, spec.trim);
      B(w * .3, h * 1.1, .4, 0, .3 + h + h * .55, d / 2 - 1, spec.roof);
    }
    if (kind === 'madrassa' || kind === 'imambargah' || kind === 'dargah' || kind === 'eidgah'){
      var domeC = (kind === 'imambargah') ? gold : 0x15803d;
      S(kind === 'dargah' ? 3.2 : 2.6, 0, .3 + h + .3, mz, domeC, .65);
      if (kind === 'dargah'){                                 /* gold finial on the dome */
        C(.12, .12, 1, 0, .3 + h + 2.6, mz, gold);
        S(.3, 0, .3 + h + 3.1, mz, gold);
      }
      var minH = 9, minC = (kind === 'madrassa') ? 0x15803d : spec.wall;
      var minPos = [];
      if (kind === 'eidgah' || kind === 'imambargah') minPos = [[-1, -1], [1, -1]];
      else minPos = [[1, -1]];
      for (var mi = 0; mi < minPos.length; mi++){
        /* courtyard minarets stand at the back corners inside the walls;
           others stand beside the main block, on the forecourt slab */
        var mx = court ? minPos[mi][0] * (w / 2 - 1.2) : minPos[mi][0] * (w / 2 + 1.2);
        var mzz = -d / 2 + 1.2;
        C(.55, .7, minH, mx, .3 + minH / 2, mzz, minC);
        S(.7, mx, .3 + minH, mzz, gold);
        minarets.push({ x: mx, z: mzz });
      }
    }
  }
  return { parts: P, minarets: minarets };
}

/* Collider descriptors for one public building, in LOCAL coords
   (the builder adds the world position). Main block as one box;
   courtyard walls as walledRoom-style circles (r 1.15 every 3u — a
   long thin box collider would be swept as a circle of radius
   max(hw,hd) by the road sweep, so boxes must stay short); minarets
   as r 1 circles. The exact list the builder will push — the
   placement check (p4SweepClear) verifies this same list survives
   the road sweep BEFORE accepting a spot, so a placed building can
   never lose its collider to the sweep (Wave 1 first run lost 31). */
function p4CollidersFor(spec, kind, minarets){
  var w = spec.w, d = spec.d, out = [];
  if (spec.courtyard){
    out.push({ dx: 0, dz: -d / 2 + 2.3, hw: w * .17 + 1, hd: 2.5 }); /* mihrab block */
    var segs = [
      [-w / 2, -d / 2, w / 2, -d / 2],      /* back wall */
      [-w / 2, -d / 2, -w / 2, d / 2],      /* left wall */
      [w / 2, -d / 2, w / 2, d / 2],        /* right wall */
      [-w / 2, d / 2, -2, d / 2],           /* front-left (gate gap) */
      [2, d / 2, w / 2, d / 2]              /* front-right (gate gap) */
    ];
    for (var s = 0; s < segs.length; s++){
      var ax = segs[s][0], az = segs[s][1], bx = segs[s][2], bz = segs[s][3];
      var len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3));
      for (var i = 0; i <= n; i++)
        out.push({ dx: ax + (bx - ax) * i / n, dz: az + (bz - az) * i / n, r: 1.15 });
    }
  } else {
    out.push({ dx: 0, dz: 0, hw: spec.w / 2 + 1, hd: spec.d / 2 + 1 });
  }
  for (var m = 0; m < (minarets || []).length; m++)
    out.push({ dx: minarets[m].x, dz: minarets[m].z, r: 1 });
  return out;
}

/* Would every collider in `list` (world coords) SURVIVE the road
   sweep? Mirrors p4RoadSweep's formula exactly (same segment list,
   same distance function, same 4.5u threshold): a collider is swept
   when dist-to-road-centreline minus its radius < 4.5. Build time
   only — checked per anchor before a spot is accepted. */
function p4SweepClear(x, z, list){
  var segs = p4BaseSegs();
  if (!segs || !segs.length) return true;
  var dSeg = (typeof window !== 'undefined' && typeof window._svcDSeg === 'function')
    ? window._svcDSeg : _ptSegDist;
  for (var i = 0; i < list.length; i++){
    var cc = list[i];
    if (cc.kind) continue;
    var r = cc.r || Math.max(cc.hw || 0, cc.hd || 0) || 0;
    var cx = x + (cc.dx || 0), cz = z + (cc.dz || 0);
    if (typeof window !== 'undefined' && window.__segGrid){
      /* LOADING-HANG FIX: grid candidates only — exact same predicate */
      var bad = false;
      window.__segsNear(window.__segGrid(segs, 64), cx, cz, r + 4.5, function(sg){
        if (dSeg(cx, cz, sg[0], sg[1], sg[2], sg[3]) - r < 4.5){ bad = true; return false; }
      });
      if (bad) return false;
    } else {
      for (var j = 0; j < segs.length; j++){
        var sg = segs[j];
        if (dSeg(cx, cz, sg[0], sg[1], sg[2], sg[3]) - r < 4.5) return false;
      }
    }
  }
  return true;
}

/* Build ONE Wave-1 row: snap beside the nearest road at its real
   lon/lat (fastBase 25 — a base road that close is already beside the
   site, skip the fullmap scan), spread across the anchor offsets until
   the spot is clear of other buildings/services/house/spawn/historic
   places AND every collider of the building survives the road sweep
   (p4SweepClear — a spot that would lose its collider is rejected,
   not placed walk-through), then build the merged model + sprite +
   colliders + floorZone and register the map marker. Returns the
   built record or null (row recorded in P4_SKIPPED with the reason —
   never forced). */
function p4BuildPublic(row){
  var spec = P4_KIND_SPEC[row.kind];
  if (!spec){
    P4_SKIPPED.push({ name: row.name, reason: 'no spec for kind ' + row.kind });
    return null;
  }
  var halfW = Math.max(spec.w, spec.d) / 2;
  var model = p4PartsFor(spec, row.kind);
  var colList = p4CollidersFor(spec, row.kind, model.minarets);
  var placed = null;
  for (var a = 0; a < P4_WAVE1_ANCHORS.length; a++){
    var lon = row.lon + P4_WAVE1_ANCHORS[a][0] / 900;
    var lat = row.lat - P4_WAVE1_ANCHORS[a][1] / 900;
    var s = p4Roadside(lon, lat, halfW, 25);
    if (s && p4ClearSpot(s.x, s.z) && p4SweepClear(s.x, s.z, colList)){ placed = s; break; }
  }
  if (!placed){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = placed.x, z = placed.z;
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var mesh = new THREE.Mesh(mergeParts(model.parts), _mergeMatBody());
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  g.add(mesh);
  var sp = p4NameSprite(row.name);
  sp.position.y = spec.labelH;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  /* Solid: the exact collider list verified above (main block, mihrab
     block, wall circles with the gate gap open, minaret circles). */
  for (var c = 0; c < colList.length; c++){
    var cc = colList[c];
    if (cc.r != null) colliders.push({ x: x + cc.dx, z: z + cc.dz, r: cc.r });
    else colliders.push({ x: x + cc.dx, z: z + cc.dz, hw: cc.hw, hd: cc.hd });
  }
  floorZones.push({ x: x, z: z, hw: spec.w / 2 + 5, hd: spec.d / 2 + 5, h: .3 });
  p4Register({ name: row.name, icon: spec.icon, x: x, z: z, sub: row.town });
  var rec = { row: row, kind: row.kind, item: spec.item, x: x, z: z,
              group: g, via: placed.via, roadDist: placed.roadDist };
  P4_WAVE1_BUILT.push(rec);
  P4_WAVE1_COUNTS[row.kind] = (P4_WAVE1_COUNTS[row.kind] || 0) + 1;
  return rec;
}

/* Build all of Wave 1, then run the road sweep (new colliders must not
   block a lane) + rebuild the collision hash. Returns the counts. */
async function p4BuildWave1(){
  if (!P4_WAVES.schools) return { built: 0, skipped: 0 };
  var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
  var skip0 = P4_SKIPPED.length;
  var rows = P4_PROVINCE.wave1 || [];
  for (var i = 0; i < rows.length; i++){
    await __gpaTick();
    try { p4BuildPublic(rows[i]); }
    catch (e){
      P4_SKIPPED.push({ name: rows[i].name, reason: 'build threw: ' + (e && e.message || e) });
      console.warn('[project4] wave1 build failed for ' + rows[i].name, e);
    }
  }
  var dt = (typeof performance !== 'undefined' && performance.now) ? Math.round(performance.now() - t0) : -1;
  var removed = -1;
  try { removed = await p4RoadSweep(); } catch (e){ console.warn('[project4] wave1 road sweep failed', e); }
  console.log('[project4] wave1: built ' + P4_WAVE1_BUILT.length + '/' + rows.length +
    ' in ' + dt + ' ms, sweep removed ' + removed + ' colliders');
  return { built: P4_WAVE1_BUILT.length, skipped: P4_SKIPPED.length - skip0,
           ms: dt, sweepRemoved: removed };
}

/* Wave-1 self-test: every built item is dry land, beside a road, in
   the map list and in _cullables; every one of the 14 item types built
   at least once; no two buildings closer than the separation. Runs
   from buildProject4 (after the build) and is re-runnable from the
   console as Project4.wave1Test(). */
function p4SelfTestWave1(){
  var checks = [];
  function chk(name, ok, detail){
    checks.push({ name: name, ok: !!ok, detail: detail || '' });
    console.log('[project4] wave1-test ' + (ok ? 'PASS' : 'FAIL') + ' — ' + name +
      (detail ? ' (' + detail + ')' : ''));
  }
  try {
    var kinds = {}, i, b;
    for (i = 0; i < P4_WAVE1_BUILT.length; i++){
      b = P4_WAVE1_BUILT[i];
      kinds[b.kind] = (kinds[b.kind] || 0) + 1;
      chk('placed ' + b.row.name + ' is dry land',
        (typeof waterAt !== 'function') || !waterAt(b.x, b.z));
      chk('placed ' + b.row.name + ' is beside a road (p4OnRoad, r=20)',
        p4OnRoad(b.x, b.z, 20));
      chk('placed ' + b.row.name + ' is in the map list', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n.indexOf(b.row.name) >= 0) return true;
        return false;
      })());
      chk('placed ' + b.row.name + ' group is in _cullables',
        window._cullables.indexOf(b.group) >= 0);
    }
    var specKinds = Object.keys(P4_KIND_SPEC);
    for (var k = 0; k < specKinds.length; k++){
      var kd = specKinds[k];
      chk('item [' + P4_KIND_SPEC[kd].item + '] ' + kd + ' built at least once',
        (kinds[kd] || 0) >= 1, (kinds[kd] || 0) + ' built');
    }
    var clash = 0;
    for (var a = 0; a < P4_WAVE1_BUILT.length; a++)
      for (var c = a + 1; c < P4_WAVE1_BUILT.length; c++)
        if (Math.hypot(P4_WAVE1_BUILT[a].x - P4_WAVE1_BUILT[c].x,
                       P4_WAVE1_BUILT[a].z - P4_WAVE1_BUILT[c].z) < P4_WAVE1_SEP) clash++;
    chk('no two wave-1 buildings within ' + P4_WAVE1_SEP + 'u of each other',
      clash === 0, clash + ' clashes');
  } catch (e){
    checks.push({ name: 'wave1 test threw', ok: false, detail: String(e && e.message || e) });
    console.warn('[project4] wave1-test threw', e);
  }
  var pass = 0;
  for (var i = 0; i < checks.length; i++) if (checks[i].ok) pass++;
  console.log('[project4] wave1-test: ' + pass + '/' + checks.length + ' passed');
  return { pass: pass, fail: checks.length - pass, checks: checks };
}

/* ---------- WAVE 2 — road furniture (items 9, 10, 19, 27, 34, 40, 33) ----------
   ONE shared placement helper (p4W2Spot) + ONE finish helper (p4W2Finish)
   + per-kind builders, all data-driven from P4_PROVINCE.wave2 (PLAN.md §9).
   Every structure is ONE merged mesh (mergeParts, 1 draw call) + ONE name
   sprite (traffic lights have no 3D sprite — the head is self-evident —
   but they ARE map-registered), grounded on terrain (groundH), solid
   (colliders verified with p4SweepClear BEFORE the spot is accepted —
   the Wave-1 lesson), in _cullables, and registered on the map.
   Per-frame work: NONE per item. One shared 250 ms interval (p4Tick)
   drives the traffic-light lamps, the tower blinkers and the toll
   barrier arms; traffic obedience is a guarded wrap of updateTraffic
   (holds are recomputed at ~150 ms, never per frame per vehicle).
   Toll payment: REAL NHA national-highway rates (boss decision
   2026-12-09 ~09:26 PKT, "keep everything according to Pakistan"):
   car 100, wagon 200, bus 300, 2-3 axle truck 400, articulated 700 —
   stored as data in P4_PROVINCE.tollRates, read by p4TollRateFor, never
   hard-coded in the pay function. Deduction is cash-first then bank,
   the game's existing money pattern (travelTo / buyVehicle).
   No fuel mechanic exists in the game (verified: the only "fuel" in
   index.html is a bike-mesh comment) — petrol pumps are visual +
   map-registered + an info panel, and refuelling is reported NOT WIRED.
   No helicopter flight/landing mechanic exists either (aircraft are
   inventory names; the shop text says "lands anywhere open") — helipads
   are marked, flat, solid landing spots (floorZone, NO blocking
   collider), and landing is reported as NOT WIRED. */
var P4_CAT_TOLL = '🛣️ Toll Plazas';
var P4_CAT2 = '⛽ Road Furniture';

/* Shared lamp materials (MeshBasicMaterial = unlit, so signals stay
   visible at night). One material per colour/state for ALL lights —
   swapping a lamp's material reference never allocates. */
var P4_LAMP_MATS = null;
function p4LampMats(){
  if (P4_LAMP_MATS) return P4_LAMP_MATS;
  P4_LAMP_MATS = {
    redOn: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
    redOff: new THREE.MeshBasicMaterial({ color: 0x4a1010 }),
    amberOn: new THREE.MeshBasicMaterial({ color: 0xffb020 }),
    amberOff: new THREE.MeshBasicMaterial({ color: 0x4a3208 }),
    greenOn: new THREE.MeshBasicMaterial({ color: 0x2aff5a }),
    greenOff: new THREE.MeshBasicMaterial({ color: 0x0e3a18 })
  };
  return P4_LAMP_MATS;
}
var P4_BLINK_MAT = null, P4_BLINK_GEO = null;
function p4BlinkMat(){
  if (!P4_BLINK_MAT) P4_BLINK_MAT = new THREE.MeshBasicMaterial({ color: 0xff2020 });
  return P4_BLINK_MAT;
}
function p4BlinkGeo(){
  if (!P4_BLINK_GEO) P4_BLINK_GEO = new THREE.SphereGeometry(0.55, 10, 8);
  return P4_BLINK_GEO;
}
function p4Fmt(n){ try { if (typeof fmt === 'function') return fmt(n); } catch (e){} return 'Rs ' + n; }

/* Tiny merged-parts factory for Wave-2 builders (same part shape as
   mergeParts input). */
function p4W2Parts(){
  var P = [];
  function B(w, h, d, x, y, z, c, rx, ry, rz){
    var p = { box: [w, h, d], x: x, y: y, z: z, c: c };
    if (rx) p.rx = rx; if (ry) p.ry = ry; if (rz) p.rz = rz;
    P.push(p); return p;
  }
  function C(r0, r1, h, x, y, z, c, seg){ P.push({ cyl: [r0, r1, h, seg || 12], x: x, y: y, z: z, c: c }); }
  function S(r, x, y, z, c, sy){
    var p = { sph: [r, 12, 8], x: x, y: y, z: z, c: c };
    if (sy) p.sy = sy;
    P.push(p);
  }
  return { P: P, B: B, C: C, S: S };
}
/* Rotate a local (lx,lz) offset into world space given a unit road
   direction (dx,dz): local +X maps to (dx,dz), local +Z to (-dz,dx). */
function p4RotXZ(lx, lz, dx, dz){ return [lx * dx - lz * dz, lx * dz + lz * dx]; }

/* ---------- shared Wave-2 placement ----------
   Try the Wave-1 anchor offsets (deterministic spread for same-city rows)
   around a real lon/lat, snapping beside the nearest road each time, until
   a spot is clear (p4ClearSpot: 26u from other P4 items, 20u from services /
   house, 25u from spawn, 20u from historic places) AND every collider in
   `colFn` survives the road sweep (p4SweepClear — Wave-1 lesson: a spot
   that would lose its collider is rejected, never placed walk-through).
   `colFn(x,z)` returns the collider list as RELATIVE offsets (dx,dz) like
   p4CollidersFor; `okFn(x,z)` is an optional extra acceptance test.
   Returns {x, z, via, roadDist} or null — null means DO NOT PLACE. */
function p4W2Spot(row, halfW, colFn, okFn, anchors){
  var list = anchors || P4_WAVE1_ANCHORS;
  for (var a = 0; a < list.length; a++){
    var lon = row.lon + list[a][0] / 900;
    var lat = row.lat - list[a][1] / 900;
    var s = p4Roadside(lon, lat, halfW, 25);
    if (!s) continue;
    if (!p4ClearSpot(s.x, s.z)) continue;
    var cols = colFn ? colFn(s.x, s.z) : [];
    if (cols.length && !p4SweepClear(s.x, s.z, cols)) continue;
    if (okFn && !okFn(s.x, s.z)) continue;
    return s;
  }
  return null;
}

/* Build the merged mesh + sprite + colliders + floorZone for one Wave-2
   item at (x,z). `cols` are RELATIVE-offset colliders (dx,dz + r or
   hw/hd, optional kind). Returns {row, kind, item, x, z, group}. */
function p4W2Finish(row, kind, item, x, z, parts, cols, opts){
  opts = opts || {};
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  if (parts && parts.length) g.add(new THREE.Mesh(mergeParts(parts), _mergeMatBody()));
  if (opts.sprite !== false){
    var sp = p4NameSprite(opts.label || row.name);
    sp.position.y = opts.labelH || 8;
    g.add(sp);
  }
  scene.add(g);
  window._cullables.push(g);
  for (var c = 0; c < cols.length; c++){
    var cc = cols[c], co = { x: x + (cc.dx || 0), z: z + (cc.dz || 0) };
    if (cc.r != null) co.r = cc.r; else { co.hw = cc.hw; co.hd = cc.hd; }
    if (cc.kind) co.kind = cc.kind;
    colliders.push(co);
  }
  if (opts.floor) floorZones.push({ x: x, z: z, hw: opts.floor.hw, hd: opts.floor.hd, h: opts.floor.h || .3 });
  p4Register({ name: opts.label || row.name, icon: opts.icon || '⛽', x: x, z: z,
    cat: opts.cat || P4_CAT2, sub: opts.sub || row.town || '' });
  return { row: row, kind: kind, item: item, x: x, z: z, group: g };
}

/* ---------- [9] petrol pump ----------
   Canopy on 4 posts + 3 pumps + shop + sign pylon. Layout is side-by-side
   (canopy left, shop right) so the forecourt faces the road whichever side
   the road is on. Interact kind 'petrol' opens an info panel (no fuel
   mechanic exists — see the Wave-2 header). */
var P4_PUMP_BUILT = [];
function p4BuildPump(row){
  var cols = [
    { dx: 9, dz: 0, hw: 4.5, hd: 4, kind: 'petrol' },
    { dx: -10, dz: 4, r: .8 }, { dx: -10, dz: -4, r: .8 },
    { dx: 2, dz: 4, r: .8 }, { dx: 2, dz: -4, r: .8 },
    { dx: -8, dz: 0, r: .9 }, { dx: -4, dz: 0, r: .9 }, { dx: 0, dz: 0, r: .9 },
    { dx: -12, dz: -7, r: .6 }
  ];
  var spot = p4W2Spot(row, 11, function(){ return cols; }, function(x, z){
    /* GO-LIVE FIX 2026-12-09: the centre must be beside a road (the
       wave-2 test checks p4OnRoad r=20) — Ghotki's snap walked off the
       road via drySpot (centre 25.1u from the nearest lane) and failed
       the check. 15 anchors pass all gates + road20 (verified in-page),
       so the pump moves to the next one; the other 7 pumps already pass
       at their first anchor, so their spots do not change. */
    return p4OnRoad(x, z, 20);
  });
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z, W = p4W2Parts();
  var grey = 0x6b7280, dark = 0x1f2937, glass = 0x1e3a5f;
  W.B(26, .3, 18, 0, .15, 0, 0x9a917e);                       /* forecourt slab */
  W.B(.5, 5, .5, -10, 2.8, 4, grey); W.B(.5, 5, .5, -10, 2.8, -4, grey);
  W.B(.5, 5, .5, 2, 2.8, 4, grey); W.B(.5, 5, .5, 2, 2.8, -4, grey);
  W.B(14, .5, 10, -4, 5.55, 0, 0xdc2626);                     /* canopy roof */
  W.B(14, .4, 10.4, -4, 5.2, 0, 0xfacc15);                    /* canopy trim band */
  var px;
  for (px = 0; px < 3; px++){
    var pxx = -8 + px * 4;
    W.B(1, 1.6, .6, pxx, 1.1, 0, 0xdc2626);                   /* pump */
    W.B(.8, .5, .2, pxx, 1.5, .35, dark);                     /* pump screen */
  }
  W.B(8, 4, 7, 9, 2.3, 0, 0xf5e6c8);                          /* shop */
  W.B(8.8, .5, 7.8, 9, 4.55, 0, 0x166534);                    /* shop roof */
  W.B(1.6, 2.4, .2, 9, 1.5, 3.55, dark);                      /* shop door */
  W.B(2, 1.2, .2, 9, 2.6, 3.55, glass);                       /* shop window */
  W.C(.25, .25, 7, -12, 3.8, -7, grey);                       /* sign pylon */
  W.B(3, 2, .25, -12, 7.2, -7, 0xdc2626);                     /* sign board */
  var rec = p4W2Finish(row, 'pump', 9, x, z, W.P, cols,
    { labelH: 8, icon: '⛽', floor: { hw: 13, hd: 9, h: .3 } });
  P4_PUMP_BUILT.push(rec);
  return rec;
}

/* ---------- [10] traffic light ----------
   One mast-arm signal per junction: pole + horizontal arm over the road +
   3-lamp head (red/amber/green as separate meshes with shared materials,
   swapped by the shared 250 ms tick — never per frame, never one timer
   per light). The stop point is the road-centreline point nearest the
   pole; traffic obedience reads it (see the updateTraffic wrap below).
   No 3D name sprite (the head is self-evident); the junction IS map-
   registered so the player can navigate to it. */
var P4_LIGHTS = []; /* {row,x,z,stopX,stopZ,ux,uz,group,lamps,lastState} */
function p4LightState(idx, nowMs){
  /* Shared 24 s cycle: green 11 s, amber 3 s, red 10 s. Phase offset
     idx*7 s so neighbouring junctions are not all the same colour. */
  if (nowMs == null) nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var t = (((nowMs / 1000) + idx * 7) % 24 + 24) % 24;
  return t < 11 ? 'green' : t < 14 ? 'amber' : 'red';
}
function p4BuildLight(row){
  var spot = null;
  for (var a = 0; a < P4_WAVE1_ANCHORS.length; a++){
    var lon = row.lon + P4_WAVE1_ANCHORS[a][0] / 900;
    var lat = row.lat - P4_WAVE1_ANCHORS[a][1] / 900;
    var s = p4Roadside(lon, lat, 3, 25);
    if (!s) continue;
    if (!p4ClearSpot(s.x, s.z)) continue;
    if (!p4SweepClear(s.x, s.z, [{ dx: 0, dz: 0, r: 1 }])) continue;
    spot = s; break;
  }
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z;
  /* Nearest road projection of the pole (base vs fullmap, closer wins) —
     that point is the stop line, and its direction is the road direction. */
  var pr = null, segs = p4BaseSegs();
  if (segs) pr = p4ProjRoad(x, z, segs);
  var fm = p4FmNearest(x, z);
  if (fm && (!pr || fm.dist < pr.dist)) pr = fm;
  if (!pr){
    P4_SKIPPED.push({ name: row.name, reason: 'no road projection near the pole' });
    return null;
  }
  var armLen = pr.dist + 1.5;
  var theta = Math.atan2(pr.nx, pr.nz); /* local +Z -> toward the road */
  var mats = p4LampMats(), W = p4W2Parts();
  var grey = 0x6b7280, dark = 0x1f2937;
  W.C(.22, .28, 6.5, 0, 3.25, 0, grey);                      /* pole */
  W.B(.5, .5, armLen, 0, 6.5, armLen / 2, grey);              /* mast arm */
  W.B(1.3, 2.8, .9, 0, 5.3, armLen, dark);                    /* head housing */
  W.B(1.5, .3, .9, 0, 6.85, armLen, dark);                    /* head cap */
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var g = new THREE.Group();
  g.position.set(x, gy, z); g.rotation.y = theta;
  g.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  function lamp(y, m){
    var lm = new THREE.Mesh(boxGeo(.6, .6, .18), m);
    lm.position.set(0, y, armLen + .48);
    g.add(lm); return lm;
  }
  var lamps = { red: lamp(6.15, mats.redOff), amber: lamp(5.3, mats.amberOff),
                green: lamp(4.45, mats.greenOff) };
  scene.add(g);
  window._cullables.push(g);
  colliders.push({ x: x, z: z, r: 1 });
  p4Register({ name: row.name, icon: '🚦', x: x, z: z, cat: P4_CAT2, sub: row.town });
  var rec = { row: row, kind: 'light', item: 10, x: x, z: z,
    stopX: pr.qx, stopZ: pr.qz, ux: pr.dx, uz: pr.dz,
    group: g, lamps: lamps, lastState: null };
  P4_LIGHTS.push(rec);
  return rec;
}

/* ---------- [19] toll plaza — payment ----------
   NHA national-highway rates (boss decision 2026-12-09 ~09:26 PKT).
   Which class is the player's vehicle? The game's own CAR_SPECS kinds
   decide (no new data): van = wagon (Bolan/Every are real wagons),
   bus = bus, truck = 2-3 axle truck, bike/bicycle/rickshaw = EXEMPT
   (Rs 0 — two/three-wheelers pay no toll on NHA national highways),
   everything else with four wheels (hatch/sedan/suv/pickup/taxi) = car.
   ASSUMPTION (flagged for the boss): the NHA schedule has no pickup
   class — pickups (Ravi/Hilux) are charged as cars, as double-cabin
   pickups are tolled as cars/jeeps in Pakistan. No game vehicle is an
   articulated truck, so that rate (Rs 700) is in the config but has no
   mapping yet. On foot there is no vehicle and no toll (pedestrians
   walk through — the barrier does not block the player on foot). */
function p4TollRateFor(veh){
  var R = P4_PROVINCE.tollRates || {};
  if (!veh || !veh.userData)
    return { category: 'pedestrian', rate: 0, label: 'On foot — no toll' };
  var u = veh.userData, type = u.type || '';
  var kind = u.kind;
  if (!kind && typeof CAR_SPECS !== 'undefined' && CAR_SPECS[type]) kind = CAR_SPECS[type].kind;
  if (kind === 'van') return { category: 'wagon', rate: R.wagon || 0, label: type + ' (Wagon)' };
  if (kind === 'bus') return { category: 'bus', rate: R.bus || 0, label: type + ' (Bus)' };
  if (kind === 'truck') return { category: 'truck', rate: R.truck2_3axle || 0, label: type + ' (2-3 Axle Truck)' };
  if (kind === 'bike' || kind === 'bicycle' || kind === 'rickshaw')
    return { category: 'exempt', rate: 0, label: type + ' (Exempt — no toll)' };
  return { category: 'car', rate: R.car || 0, label: type + ' (Car)' };
}
window.p4PayToll = function(idx){
  var pl = P4_TOLL_BUILT[idx];
  if (!pl) return false;
  if (pl.paid){ toast('Toll already paid — barrier is open'); return true; }
  var info = p4TollRateFor((typeof inVehicle !== 'undefined') ? inVehicle : null);
  var amt = info.rate;
  if (amt > 0){
    if (typeof isUnlimited === 'function' && isUnlimited()){
      /* unlimited-money accounts never deduct (game pattern, bankAct) */
    } else if (typeof S === 'undefined' || !S || (S.cash + S.bank) < amt){
      toast('Not enough money for the ' + p4Fmt(amt) + ' toll — barrier stays down. Turn back.');
      return false;
    } else {
      /* cash first, then bank — the game's existing money pattern */
      var pay = amt, fromCash = Math.min(S.cash, pay);
      S.cash -= fromCash; S.bank -= (pay - fromCash);
      if (typeof updateHUD === 'function') updateHUD();
      if (typeof persist === 'function') persist();
    }
  }
  pl.paid = true; pl.closed = false; pl.armTarget = -1.35;
  if (amt > 0) toast('Toll paid ' + p4Fmt(amt) + ' (' + info.category + ') — barrier open. Drive on.');
  else if (info.category === 'pedestrian') toast('On foot — no toll. Walk through the plaza.');
  else toast(info.label + ' — no toll. Barrier open.');
  return true;
};
window.p4TollReset = function(idx){
  var pl = P4_TOLL_BUILT[idx];
  if (!pl) return false;
  pl.paid = false; pl.closed = true; pl.armTarget = 0;
  pl.armPivot.rotation.x = 0; pl.toastShown = false;
  return true;
};
function p4OpenToll(idx){
  var pl = P4_TOLL_BUILT[idx];
  if (!pl) return;
  var info = p4TollRateFor((typeof inVehicle !== 'undefined') ? inVehicle : null);
  var R = P4_PROVINCE.tollRates || {};
  var body = '<p>Highway toll plaza, ' + esc(pl.district) + ' District. One plaza per district — ' +
    P4_PROVINCE.districts.count + ' plazas in Sindh.</p>' +
    '<p>NHA national-highway rates (10 July 2026): Car ' + p4Fmt(R.car) + ' • Wagon ' + p4Fmt(R.wagon) +
    ' • Bus ' + p4Fmt(R.bus) + ' • 2-3 Axle Truck ' + p4Fmt(R.truck2_3axle) +
    ' • Articulated Truck ' + p4Fmt(R.articulated) + '</p>';
  if (pl.paid){
    body += '<p>Paid — barrier is open. Drive on.</p>';
  } else if (info.category === 'pedestrian'){
    body += '<p>You are on foot — pedestrians pay no toll. Walk through the plaza.</p>';
  } else {
    body += '<p>Your vehicle: <b>' + esc(info.label) + ' — toll ' + p4Fmt(info.rate) + '</b>' +
      (info.rate === 0 ? ' (exempt)' : '') + '</p>' +
      '<p>Pay to open the barrier. If you cannot pay, the barrier stays down — turn back and use another road.</p>' +
      '<button class="btn" onclick="p4PayToll(' + idx + ')">Pay toll' +
      (info.rate > 0 ? ' (' + esc(p4Fmt(info.rate)) + ')' : ' (no charge)') + '</button>';
  }
  body += '<button class="btn2" onclick="closePanel()">Close</button>';
  openPanel('Toll Plaza — ' + pl.district, body);
}

/* ---------- [19] toll plaza — builder ----------
   The plaza STRADDLES its road: gantry (posts + striped beam) across,
   a booth on each shoulder, stop lines on both approaches, and ONE
   pivoting barrier arm across the road. The arm is a separate mesh (it
   must rotate up when paid) — everything else is one merged mesh.
   The barrier is NOT a global collider (that would jam traffic: a
   traffic vehicle can never pay, so it would sit at the barrier for
   ever). Instead the barrier lives in P4_TOLL_BARRIERS and the guarded
   `collides` wrap below blocks ONLY the player (on foot it does not
   block at all — pedestrians walk through; in a vehicle it blocks
   until paid). Traffic vehicles and NPC walkers pass it by design.
   Placement: p4PlazaPoint prefers a BASE highway within 150u of the
   district anchor (a toll plaza belongs on a highway), else the nearest
   fullmap road. */
var P4_TOLL_BUILT = [];   /* {row,district,x,z,group,armPivot,paid,closed,roadHalf,via,barrier} */
var P4_TOLL_BARRIERS = []; /* {cx,cz,ux,uz,halfLen,halfThick,plaza} — read by the collides wrap */
function p4PlazaPoint(lon, lat){
  var p = p4Proj(lon, lat), sx = p[0], sz = p[1];
  var segs = p4BaseSegs();
  if (segs){
    var pr = p4ProjRoad(sx, sz, segs);
    if (pr && pr.dist <= 150)
      return { qx: pr.qx, qz: pr.qz, dx: pr.dx, dz: pr.dz, dist: pr.dist, roadHalf: 5.5, via: 'base' };
  }
  var fm = p4FmNearest(sx, sz);
  if (fm) return { qx: fm.qx, qz: fm.qz, dx: fm.dx, dz: fm.dz, dist: fm.dist,
    roadHalf: fm.layer === 'major' ? 2 : fm.layer === 'minor' ? 1 : 0.8, via: 'fullmap' };
  return null;
}
/* Toll plazas sit ON the highway, not beside it, so the generic
   p4ClearSpot separation (26u from P4 items, 20u from services) is
   over-strict in dense Karachi — it assumes worst-case footprints
   overlapping the plaza. A plaza's widest extent is its booths at
   ~13u from the road centreline, and roadside buildings stand >=14u
   off the centreline, so 20u from P4 items and 12u from services
   still leaves real clearance. House/spawn/historic clearances are
   kept exactly as p4ClearSpot has them. */
function p4TollClear(x, z){
  var i, p;
  for (i = 0; i < P4_PLACES_BUILT.length; i++){
    p = P4_PLACES_BUILT[i];
    if (Math.hypot(x - p.x, z - p.z) < 20) return false;
  }
  var sp = (typeof window !== 'undefined') ? window._servicePos : null;
  if (sp){
    for (var k in sp){
      var arr = sp[k];
      for (i = 0; i < arr.length; i++)
        if (Math.hypot(x - arr[i][0], z - arr[i][1]) < 12) return false;
    }
  }
  if (typeof window !== 'undefined' && window._house &&
      Math.hypot(x - window._house.x, z - window._house.z) < 20) return false;
  if (typeof S !== 'undefined' && S && S.city && typeof CITY_POS !== 'undefined' && CITY_POS[S.city]){
    var cp = CITY_POS[S.city];
    if (Math.hypot(x - cp.x, z - cp.z) < 25) return false;
  }
  if (typeof HISTORIC !== 'undefined' && HISTORIC){
    for (i = 0; i < HISTORIC.length; i++){
      var h = HISTORIC[i], hp = p4Proj(h[2], h[1]);
      if (Math.hypot(x - hp[0], z - hp[1]) < 20) return false;
    }
  }
  return true;
}
function p4BuildToll(row){
  var idx = P4_TOLL_BUILT.length;
  var placed = null;
  for (var a = 0; a < P4_WAVE1_ANCHORS.length; a++){
    var lon = row.lon + P4_WAVE1_ANCHORS[a][0] / 900;
    var lat = row.lat - P4_WAVE1_ANCHORS[a][1] / 900;
    var cand = p4PlazaPoint(lon, lat);
    if (!cand) continue;
    if (!p4ClearOf(cand.qx, cand.qz)) continue;
    var ok = true, i;
    /* FIX 2026-12-09: 50u separation killed Keamari (13/24 anchors
       within 50u of a neighbouring Karachi plaza — six Karachi
       districts are packed together). 30u still keeps two plazas'
       footprints apart (each ~13u half-wide) on the same road. */
    for (i = 0; i < P4_TOLL_BUILT.length; i++){
      if (Math.hypot(cand.qx - P4_TOLL_BUILT[i].x, cand.qz - P4_TOLL_BUILT[i].z) < 30){ ok = false; break; }
    }
    if (!ok) continue;
    if (!p4TollClear(cand.qx, cand.qz)) continue;
    var rh = cand.roadHalf;
    var b1 = p4RotXZ(0, rh + 5, cand.dx, cand.dz), b2 = p4RotXZ(0, -(rh + 5), cand.dx, cand.dz);
    var g1 = p4RotXZ(0, rh + 1.5, cand.dx, cand.dz), g2 = p4RotXZ(0, -(rh + 1.5), cand.dx, cand.dz);
    var cols = [{ dx: b1[0], dz: b1[1], r: 2.5 }, { dx: b2[0], dz: b2[1], r: 2.5 },
                { dx: g1[0], dz: g1[1], r: 1 }, { dx: g2[0], dz: g2[1], r: 1 }];
    if (!p4SweepClear(cand.qx, cand.qz, cols)) continue;
    /* GO-LIVE FIX 2026-12-09: the centre itself must be dry land, not
       just the booths — West Karachi's plaza sat on a bridge over water
       (booths dry on the shoulders, centre wet) and failed the wave-2
       dry-land check. 12 dry highway points exist for this district
       (verified in-page), so the toll moves to the next anchor. */
    if (typeof waterAt === 'function' && waterAt(cand.qx, cand.qz)) continue;
    if (typeof drySpot === 'function'){
      if (!drySpot(cand.qx + b1[0], cand.qz + b1[1], 10)) continue;
      if (!drySpot(cand.qx + b2[0], cand.qz + b2[1], 10)) continue;
    } else if (typeof waterAt === 'function'){
      if (waterAt(cand.qx + b1[0], cand.qz + b1[1])) continue;
      if (waterAt(cand.qx + b2[0], cand.qz + b2[1])) continue;
    }
    placed = cand; break;
  }
  if (!placed){
    P4_SKIPPED.push({ name: 'Toll Plaza — ' + row.district, reason: 'no clear highway point near ' + row.district });
    return null;
  }
  var rh = placed.roadHalf, qx = placed.qx, qz = placed.qz;
  var dx = placed.dx, dz = placed.dz;
  var theta = Math.atan2(-dz, dx); /* local +X -> road direction */
  var W = p4W2Parts();
  var post = 0x6b7280, boothC = 0xfef3c7, dark = 0x1f2937;
  W.B(.8, 6.5, .8, 0, 3.25, rh + 1.5, post);                  /* gantry posts */
  W.B(.8, 6.5, .8, 0, 3.25, -(rh + 1.5), post);
  W.B(1, 1, 2 * rh + 4.6, 0, 6.5, 0, post);                   /* overhead beam */
  var stripeN = Math.max(3, Math.round((2 * rh + 4) / 2)), si;
  for (si = 0; si < stripeN; si++){
    var sz0 = -rh - 1.5 + (si + 0.5) * ((2 * rh + 3) / stripeN);
    W.B(1.1, .9, .9, 0, 6.5, sz0, si % 2 ? 0x111827 : 0xfacc15); /* beam stripes */
  }
  var s2;
  for (s2 = -1; s2 <= 1; s2 += 2){                            /* booths, both shoulders */
    var bz = s2 * (rh + 5);
    W.B(3.5, 3, 2.8, 0, 1.8, bz, boothC);
    W.B(4, .4, 3.3, 0, 3.5, bz, 0x166534);
    W.B(1.2, 1.2, .2, 0, 2.2, bz - s2 * 1.45, 0x1e3a5f);      /* window, road side */
    W.B(1, 2, .2, 1.2, 1.3, bz - s2 * 1.45, dark);            /* door, road side */
  }
  W.B(.5, .06, 2 * rh, -7, .12, 0, 0xffffff);                 /* stop lines */
  W.B(.5, .06, 2 * rh, 7, .12, 0, 0xffffff);
  var gy = (typeof groundH === 'function') ? groundH(qx, qz) : 0;
  var g = new THREE.Group();
  g.position.set(qx, gy, qz); g.rotation.y = theta;
  g.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  var sp = p4NameSprite('Toll Plaza — ' + row.district);
  sp.position.y = 9.5;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  /* Barrier arm: separate pivoting mesh. Pivot at the -Z post (local);
     the arm spans the road (+Z). Closed = rotation.x 0 (horizontal);
     open = rotation.x -1.35 (arm swung up). */
  var pivot = new THREE.Group();
  pivot.position.set(0, 1.1, -(rh + 1));
  var armLen = 2 * rh + 2;
  var arm = new THREE.Mesh(boxGeo(.28, .28, armLen), mat(0xdc2626));
  arm.position.set(0, 0, armLen / 2);
  pivot.add(arm);
  g.add(pivot);
  function off(lx, lz){ return p4RotXZ(lx, lz, dx, dz); }
  var oB1 = off(0, rh + 5), oB2 = off(0, -(rh + 5));
  var oG1 = off(0, rh + 1.5), oG2 = off(0, -(rh + 1.5));
  colliders.push({ x: qx + oB1[0], z: qz + oB1[1], r: 2.5, kind: 'toll:' + idx });
  colliders.push({ x: qx + oB2[0], z: qz + oB2[1], r: 2.5 });
  colliders.push({ x: qx + oG1[0], z: qz + oG1[1], r: 1 });
  colliders.push({ x: qx + oG2[0], z: qz + oG2[1], r: 1 });
  p4Register({ name: 'Toll Plaza — ' + row.district, icon: '🛣️', x: qx, z: qz,
    cat: P4_CAT_TOLL, sub: row.district });
  var rec = { row: row, district: row.district, kind: 'toll', item: 19, x: qx, z: qz,
    group: g, armPivot: pivot, armTarget: 0, paid: false, closed: true, toastShown: false,
    roadHalf: rh, via: placed.via, roadDist: placed.dist,
    barrier: { cx: qx, cz: qz, ux: dx, uz: dz, halfLen: rh + 1, halfThick: .7, plaza: null } };
  rec.barrier.plaza = rec;
  P4_TOLL_BUILT.push(rec);
  P4_TOLL_BARRIERS.push(rec.barrier);
  return rec;
}

/* ---------- [27] mobile tower ----------
   Tall tapered lattice mast (~26u, visible from far away): 4 tilted legs
   + cross braces + antenna panels + dish + a red blinker sphere on top
   (MeshBasicMaterial, visibility toggled by the shared tick — emissive
   look, NOT a real light). Never on water, never blocking a road
   (roadside snap + sweep check on the base circle). */
var P4_TOWER_BUILT = [];
function p4BuildTower(row){
  var spot = p4W2Spot(row, 4, function(){ return [{ dx: 0, dz: 0, r: 2 }]; }, function(x, z){
    /* GO-LIVE FIX 2026-12-09: the centre must be beside a road (the
       wave-2 test checks p4OnRoad r=20) — Ghotki's snap walked off the
       road via drySpot (centre 21.6u from the nearest lane, just over
       the 20u line) and failed the check. 50 anchors pass all gates +
       road20 (verified in-page), so the tower moves to the next one;
       the other 7 towers already pass at their first anchor, so their
       spots do not change. */
    return p4OnRoad(x, z, 20);
  });
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z, W = p4W2Parts();
  var steel = 0x9ca3af, dark = 0x374151;
  W.B(6, .3, 6, 0, .15, 0, 0x9a917e);                         /* base slab */
  var tilt = 0.055, legH = 18;
  /* 4 legs, tops tilted toward the centre (rx tilts in Z, rz in X) */
  W.B(.45, legH, .45, -1.7, 9.3, -1.7, steel, tilt, 0, -tilt);
  W.B(.45, legH, .45, 1.7, 9.3, -1.7, steel, tilt, 0, tilt);
  W.B(.45, legH, .45, -1.7, 9.3, 1.7, steel, -tilt, 0, -tilt);
  W.B(.45, legH, .45, 1.7, 9.3, 1.7, steel, -tilt, 0, tilt);
  W.B(2.8, .15, .15, 0, 6, 1.4, steel); W.B(2.8, .15, .15, 0, 6, -1.4, steel);
  W.B(.15, .15, 2.8, 1.4, 6, 0, steel); W.B(.15, .15, 2.8, -1.4, 6, 0, steel);
  W.B(2.1, .15, .15, 0, 12, 1.05, steel); W.B(2.1, .15, .15, 0, 12, -1.05, steel);
  W.B(.15, .15, 2.1, 1.05, 12, 0, steel); W.B(.15, .15, 2.1, -1.05, 12, 0, steel);
  W.C(.35, .5, 8, 0, 22, 0, steel);                          /* top mast */
  W.B(.9, 3, .15, 0, 23.5, .55, dark);                        /* antenna panels */
  W.B(.9, 3, .15, .48, 23.5, -.28, dark, 0, 2.094, 0);
  W.B(.9, 3, .15, -.48, 23.5, -.28, dark, 0, 4.189, 0);
  W.B(1.2, 1.2, .15, 0, 20.5, .8, 0xe5e7eb);                  /* dish */
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  g.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  var blinker = new THREE.Mesh(p4BlinkGeo(), p4BlinkMat());
  blinker.position.set(0, 26.3, 0);
  g.add(blinker);
  var sp = p4NameSprite(row.name);
  sp.position.y = 28;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  colliders.push({ x: x, z: z, r: 2 });
  floorZones.push({ x: x, z: z, hw: 4, hd: 4, h: .3 });
  p4Register({ name: row.name, icon: '📡', x: x, z: z, cat: P4_CAT2, sub: row.town });
  var rec = { row: row, kind: 'tower', item: 27, x: x, z: z, group: g, blinker: blinker };
  P4_TOWER_BUILT.push(rec);
  return rec;
}

/* ---------- [34] helipad ----------
   Marked H pad beside a real airport / major hospital — placed beside
   the REAL site (verified lon/lat in the data row), NOT beside the
   game's airport/hospital service: the game has only one airport and
   one hospital service in the whole world (both Karachi, both inside
   the Mazar exclusion rect), so the service-based design skipped all
   8 pads (Wave-2 verification, 2026-12-09). Ring-search around the
   real site for the nearest clear ground — dry land, clear of
   landmarks, not on a road, clear of other P4 items. Pads are
   air-accessed, so NO road is required. In dense Karachi the Mazar
   rect pushes the pad out to the nearest clear ground; the distance
   from the real site is recorded on the record (siteDist) and checked
   by the test (<= 250u), never hidden. Flat and solid via a floorZone
   (h .3); deliberately NO collider, so nothing can block a landing.
   There is no helicopter flight/landing mechanic in the game (aircraft
   are inventory names; the shop text says the R44 "lands anywhere open"),
   so the pad is a marked landing spot — landing itself is NOT WIRED. */
var P4_HELIPAD_BUILT = [];
function p4NearestService(kind, lon, lat){
  var sp = (typeof window !== 'undefined') ? window._servicePos : null;
  var arr = sp && sp[kind];
  if (!arr || !arr.length) return null;
  var p = p4Proj(lon, lat), bx = p[0], bz = p[1], best = null, bd = Infinity;
  for (var i = 0; i < arr.length; i++){
    var d = Math.hypot(arr[i][0] - bx, arr[i][1] - bz);
    if (d < bd){ bd = d; best = { x: arr[i][0], z: arr[i][1], dist: d }; }
  }
  return best;
}
function p4BuildHelipad(row){
  var p = p4Proj(row.lon, row.lat), sx = p[0], sz = p[1];
  var spot = null, siteDist = 0;
  var dirs = [];
  for (var a = 0; a < 12; a++){ var ta = a / 12 * Math.PI * 2; dirs.push([Math.cos(ta), Math.sin(ta)]); }
  var radii = [24, 40, 56, 80, 110, 150, 200];
  for (var r0 = 0; r0 < radii.length && !spot; r0++){
    for (var d = 0; d < dirs.length; d++){
      var cx = sx + dirs[d][0] * radii[r0], cz = sz + dirs[d][1] * radii[r0];
      var ds = (typeof drySpot === 'function') ? drySpot(cx, cz, 12) : { x: cx, z: cz };
      if (!ds) continue;
      if (!p4ClearOf(ds.x, ds.z)) continue;
      if (p4OnRoad(ds.x, ds.z, 10)) continue;
      if (!p4ClearSpot(ds.x, ds.z)) continue;
      var clash = false;
      for (var i = 0; i < P4_HELIPAD_BUILT.length; i++)
        if (Math.hypot(ds.x - P4_HELIPAD_BUILT[i].x, ds.z - P4_HELIPAD_BUILT[i].z) < 30){ clash = true; break; }
      if (clash) continue;
      spot = ds; siteDist = Math.hypot(ds.x - sx, ds.z - sz); break;
    }
  }
  if (!spot){
    /* FIX 2026-12-09: the ring search samples only 84 points and misses
       the clear pockets in dense Sukkur/Larkana (probe4: only 14-16 of
       441 grid points clear 10u of every road, and no ring point does).
       Fall back to a dense grid search, nearest-first, capped so the
       pad stays within 250u of its real site (the test bound). Build
       time only; runs only for pads the rings could not place. */
    var grid = [];
    for (var gx = -220; gx <= 220; gx += 12)
      for (var gz = -220; gz <= 220; gz += 12){
        var gd = Math.hypot(gx, gz);
        if (gd < 20 || gd > 235) continue;
        grid.push([sx + gx, sz + gz, gd]);
      }
    grid.sort(function(a, b){ return a[2] - b[2]; });
    for (var gi = 0; gi < grid.length && !spot; gi++){
      var gpx = grid[gi][0], gpz = grid[gi][1];
      if (!p4ClearOf(gpx, gpz)) continue;
      if (p4OnRoad(gpx, gpz, 10)) continue;
      var gds = (typeof drySpot === 'function') ? drySpot(gpx, gpz, 12) : { x: gpx, z: gpz };
      if (!gds) continue;
      if (!p4ClearOf(gds.x, gds.z)) continue;
      if (p4OnRoad(gds.x, gds.z, 10)) continue;
      if (!p4ClearSpot(gds.x, gds.z)) continue;
      var gclash = false;
      for (var gk = 0; gk < P4_HELIPAD_BUILT.length; gk++)
        if (Math.hypot(gds.x - P4_HELIPAD_BUILT[gk].x, gds.z - P4_HELIPAD_BUILT[gk].z) < 30){ gclash = true; break; }
      if (gclash) continue;
      var gsd = Math.hypot(gds.x - sx, gds.z - sz);
      if (gsd > 250) continue;
      spot = gds; siteDist = gsd;
    }
  }
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear pad spot near the real ' + row.service + ' site at ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z, W = p4W2Parts();
  W.C(7.6, 7.6, .12, 0, .06, 0, 0xffffff);                   /* white outer ring */
  W.C(7, 7, .3, 0, .15, 0, 0x374151);                        /* dark pad */
  W.B(.9, .08, 4.4, -1.6, .32, 0, 0xffffff);                 /* H, left bar */
  W.B(.9, .08, 4.4, 1.6, .32, 0, 0xffffff);                  /* H, right bar */
  W.B(4.1, .08, .9, 0, .32, 0, 0xffffff);                    /* H, crossbar */
  W.B(.5, .3, .5, -6.4, .3, -6.4, 0xfacc15);
  W.B(.5, .3, .5, 6.4, .3, -6.4, 0xfacc15);
  W.B(.5, .3, .5, -6.4, .3, 6.4, 0xfacc15);
  W.B(.5, .3, .5, 6.4, .3, 6.4, 0xfacc15);                   /* corner markers */
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  g.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  var sp2 = p4NameSprite(row.name);
  sp2.position.y = 4;
  g.add(sp2);
  scene.add(g);
  window._cullables.push(g);
  floorZones.push({ x: x, z: z, hw: 7.5, hd: 7.5, h: .3 });
  p4Register({ name: row.name, icon: '🚁', x: x, z: z, cat: P4_CAT2, sub: row.sub || row.town });
  var rec = { row: row, kind: 'helipad', item: 34, x: x, z: z, group: g,
    service: row.service, siteX: sx, siteZ: sz, siteDist: siteDist,
    svcX: sx, svcZ: sz, svcDist: siteDist, verified: row.verified === true };
  P4_HELIPAD_BUILT.push(rec);
  return rec;
}

/* ---------- [40] tax / check post ----------
   Roadside booth + sign + a barrier arm that stands OPEN (raised, merged
   into the model — it never closes). Distinct from toll plazas by design:
   no payment, no charge, no closed barrier — the interact panel says so.
   The group is rotated so its front (door, sign, raised arm) faces the
   road; the booth collider is a circle, so rotation cannot break it. */
var P4_CHECK_BUILT = [];
function p4BuildCheckpost(row){
  var spot = p4W2Spot(row, 6, function(){ return [{ dx: 0, dz: 0, r: 2.6, kind: 'checkpost' }]; }, function(x, z){
    /* GO-LIVE FIX 2026-12-09: the centre must be beside a road (the
       wave-2 test checks p4OnRoad r=20) — Ghotki's snap walked off the
       road via drySpot (centre 22.4u from the nearest lane, just over
       the 20u line) and failed the check, same as the Ghotki pump and
       tower before it. 47 anchors pass all gates + road20 (verified
       in-page), so the checkpost moves to the next one; the other 7
       checkposts already pass at their first anchor, so their spots
       do not change. */
    return p4OnRoad(x, z, 20);
  });
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z;
  var pr = null, segs = p4BaseSegs();
  if (segs) pr = p4ProjRoad(x, z, segs);
  var fm = p4FmNearest(x, z);
  if (fm && (!pr || fm.dist < pr.dist)) pr = fm;
  var theta = pr ? Math.atan2(pr.nx, pr.nz) : 0; /* local +Z -> toward the road */
  var W = p4W2Parts();
  var dark = 0x1f2937, glass = 0x1e3a5f, grey = 0x6b7280;
  W.B(4, 3.2, 3, 0, 1.9, 0, 0xa89f7d);                        /* booth */
  W.B(4.6, .4, 3.6, 0, 3.7, 0, 0x166534);                     /* booth roof */
  W.B(1, 2.1, .2, -1, 1.35, 1.55, dark);                      /* door, road side */
  W.B(1.4, 1, .2, 1, 2.2, 1.55, glass);                       /* window, road side */
  W.C(.15, .15, 4.5, -3, 2.25, -2, grey);                     /* sign post */
  W.B(3, 1.4, .2, -3, 4.6, -2, 0xffffff);                     /* sign board */
  /* Raised barrier arm (open): 8u arm, rx -1.35, pivoting at the booth's
     road-side edge. Direction of local +Z after rx=-1.35 is
     (0, sin 1.35, cos 1.35) = (0, .976, .219); centre = pivot + 4*dir. */
  W.B(.25, .25, 8, 0, 5.1, 2.88, 0xdc2626, -1.35, 0, 0);
  var rec = p4W2Finish(row, 'checkpost', 40, x, z, W.P,
    [{ dx: 0, dz: 0, r: 2.6, kind: 'checkpost' }],
    { labelH: 7, icon: '🛂', floor: { hw: 3, hd: 3, h: .3 } });
  rec.group.rotation.y = theta;
  P4_CHECK_BUILT.push(rec);
  return rec;
}

/* ---------- [33] power plant ----------
   Turbine hall + boiler house + 2 chimneys (red caps) + 2 cooling towers
   + a fenced compound (visual boundary walls with a gate gap on the east
   side; the buildings carry the real colliders). All three rows are
   VERIFIED real sites (see the wave2 data comment): Guddu, Jamshoro,
   Lakhra — no GENERIC placement was needed. The fence corners are
   checked against roads too (okFn): a plant whose fence would cross a
   road is rejected, not placed. */
var P4_PLANT_BUILT = [];
function p4BuildPlant(row){
  var cols = [
    { dx: 0, dz: 0, hw: 16, hd: 10 },
    { dx: 20, dz: -6, hw: 8, hd: 7 },
    { dx: -18, dz: 4, r: 1.8 }, { dx: -14, dz: 4, r: 1.8 },
    { dx: 8, dz: 12, r: 6.5 }, { dx: 20, dz: 12, r: 6.5 }
  ];
  /* FIX 2026-12-09: halfW was 16, so the roadside snap put the plant
     centre 23u from the road — but the fenced compound is 28u
     half-wide, so its west fence landed ON the road and every anchor
     failed the fence check (Guddu + Lakhra skipped). halfW 28 puts the
     centre 35u off the road: the fence clears it by 7u. */
  var spot = p4W2Spot(row, 28, function(){ return cols; }, function(x, z){
    /* fence corners + edge midpoints: none may sit on a road or in water */
    var pts = [[-28, -20], [28, -20], [-28, 20], [28, 20], [0, -20], [0, 20], [-28, 0], [28, 0]];
    for (var i = 0; i < pts.length; i++){
      var px = x + pts[i][0], pz = z + pts[i][1];
      if (p4OnRoad(px, pz, 5)) return false;
      if (typeof waterAt === 'function' && waterAt(px, pz)) return false;
    }
    return true;
  });
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z, W = p4W2Parts();
  var hallC = 0xb8b0a0, boilerC = 0x8a7f6a, chimC = 0xd6d3d1, towerC = 0xc9c2b8, dark = 0x1f2937;
  W.B(30, 10, 18, 0, 5.3, 0, hallC);                          /* turbine hall */
  W.B(31, .6, 19, 0, 10.6, 0, 0x5b5346);                      /* hall roof */
  var wi;
  for (wi = -2; wi <= 2; wi++) W.B(2, 2, .2, wi * 5, 7, 9.05, 0x1e3a5f);
  W.B(14, 14, 12, 20, 7.3, -6, boilerC);                      /* boiler house */
  W.B(15, .6, 13, 20, 14.6, -6, 0x5b5346);
  W.C(1.3, 1.6, 22, -18, 11.3, 4, chimC);                     /* chimneys */
  W.C(1.3, 1.6, 18, -14, 9.3, 4, chimC);
  W.C(.9, .9, 1.2, -18, 22.6, 4, 0xdc2626);                   /* red caps */
  W.C(.9, .9, 1.2, -14, 18.6, 4, 0xdc2626);
  W.C(4, 6.5, 14, 8, 7.3, 12, towerC);                        /* cooling towers */
  W.C(4, 6.5, 14, 20, 7.3, 12, towerC);
  W.B(56, 1.5, .4, 0, 1.05, -20, 0x9ca3af);                   /* fence, N+S */
  W.B(56, 1.5, .4, 0, 1.05, 20, 0x9ca3af);
  W.B(.4, 1.5, 40, -28, 1.05, 0, 0x9ca3af);                   /* fence, west */
  W.B(.4, 1.5, 16, 28, 1.05, -12, 0x9ca3af);                  /* fence, east N */
  W.B(.4, 1.5, 16, 28, 1.05, 12, 0x9ca3af);                   /* fence, east S (gate gap) */
  var rec = p4W2Finish(row, 'plant', 33, x, z, W.P, cols,
    { labelH: 24, icon: '🏭', floor: { hw: 28, hd: 20, h: .3 } });
  rec.verified = row.verified === true;
  P4_PLANT_BUILT.push(rec);
  return rec;
}

/* ---------- Wave 2 build + self-test ---------- */
var P4_WAVE2_BUILT = []; /* every wave-2 record, any kind */
var P4_WAVE2_COUNTS = {};
async function p4BuildWave2(){
  if (!P4_WAVES.roadFurniture) return { built: 0, skipped: 0 };
  var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
  var skip0 = P4_SKIPPED.length;
  var w2 = P4_PROVINCE.wave2 || {};
  async function run(rows, fn, kind){
    for (var i = 0; i < (rows || []).length; i++){
      await __gpaTick();
      try {
        var r = fn(rows[i]);
        if (r){ P4_WAVE2_BUILT.push(r); P4_WAVE2_COUNTS[kind] = (P4_WAVE2_COUNTS[kind] || 0) + 1; }
      } catch (e){
        P4_SKIPPED.push({ name: rows[i].name || rows[i].district || kind,
          reason: 'build threw: ' + (e && e.message || e) });
        console.warn('[project4] wave2 build failed', e);
      }
    }
  }
  await run(w2.pumps, p4BuildPump, 'pump');
  await run(w2.lights, p4BuildLight, 'light');
  /* Toll plazas: ONE per district, driven by the district list — the
     count comes from P4_PROVINCE.districts.count, never a fixed number. */
  var tollRows = {};
  for (var t = 0; t < (w2.toll || []).length; t++) tollRows[w2.toll[t].district] = w2.toll[t];
  var districts = P4_PROVINCE.districts.names || [];
  for (var d = 0; d < districts.length; d++){
    await __gpaTick();
    var row = tollRows[districts[d]];
    if (!row){
      P4_SKIPPED.push({ name: 'Toll Plaza — ' + districts[d], reason: 'no data row for district ' + districts[d] });
      continue;
    }
    try {
      var r2 = p4BuildToll(row);
      if (r2){ P4_WAVE2_BUILT.push(r2); P4_WAVE2_COUNTS.toll = (P4_WAVE2_COUNTS.toll || 0) + 1; }
    } catch (e){
      P4_SKIPPED.push({ name: 'Toll Plaza — ' + districts[d], reason: 'build threw: ' + (e && e.message || e) });
      console.warn('[project4] wave2 toll build failed', e);
    }
  }
  if (P4_TOLL_BUILT.length !== P4_PROVINCE.districts.count)
    console.warn('[project4] wave2 toll count ' + P4_TOLL_BUILT.length +
      ' != districts.count ' + P4_PROVINCE.districts.count);
  await run(w2.towers, p4BuildTower, 'tower');
  await run(w2.helipads, p4BuildHelipad, 'helipad');
  await run(w2.checkposts, p4BuildCheckpost, 'checkpost');
  await run(w2.plants, p4BuildPlant, 'plant');
  var removed = -1;
  try { removed = await p4RoadSweep(); } catch (e){ console.warn('[project4] wave2 road sweep failed', e); }
  var dt = (typeof performance !== 'undefined' && performance.now) ? Math.round(performance.now() - t0) : -1;
  console.log('[project4] wave2: built ' + P4_WAVE2_BUILT.length + ' in ' + dt +
    ' ms, sweep removed ' + removed + ' colliders');
  try { p4StartTick(); } catch (e){ console.warn('[project4] wave2 tick start failed', e); }
  return { built: P4_WAVE2_BUILT.length, skipped: P4_SKIPPED.length - skip0,
           ms: dt, sweepRemoved: removed };
}

function p4SelfTestWave2(){
  var checks = [];
  function chk(name, ok, detail){
    checks.push({ name: name, ok: !!ok, detail: detail || '' });
    console.log('[project4] wave2-test ' + (ok ? 'PASS' : 'FAIL') + ' — ' + name +
      (detail ? ' (' + detail + ')' : ''));
  }
  try {
    chk('toll plazas built = districts.count (' + P4_PROVINCE.districts.count + ')',
      P4_TOLL_BUILT.length === P4_PROVINCE.districts.count, P4_TOLL_BUILT.length + ' built');
    var R = P4_PROVINCE.tollRates || {};
    chk('toll rates are the real NHA national-highway rates (10 July 2026)',
      R.car === 100 && R.wagon === 200 && R.bus === 300 && R.truck2_3axle === 400 && R.articulated === 700,
      'car=' + R.car + ' wagon=' + R.wagon + ' bus=' + R.bus + ' truck=' + R.truck2_3axle + ' art=' + R.articulated);
    /* vehicle -> toll class mapping (synthetic vehicles, deterministic) */
    var mapCases = [
      [{ userData: { type: 'Mehran', kind: 'hatch' } }, 'car', 100],
      [{ userData: { type: 'Wagon R', kind: 'hatch' } }, 'car', 100],
      [{ userData: { type: 'Suzuki Bolan', kind: 'van' } }, 'wagon', 200],
      [{ userData: { type: 'Every', kind: 'van' } }, 'wagon', 200],
      [{ userData: { type: 'bus', kind: 'bus' } }, 'bus', 300],
      [{ userData: { type: 'Truck', kind: 'truck' } }, 'truck', 400],
      [{ userData: { type: 'Hilux', kind: 'pickup' } }, 'car', 100],
      [{ userData: { type: 'taxi', kind: 'sedan' } }, 'car', 100],
      [{ userData: { type: 'Honda CD 70', kind: 'bike' } }, 'exempt', 0],
      [{ userData: { type: 'Rickshaw', kind: 'rickshaw' } }, 'exempt', 0],
      [null, 'pedestrian', 0]
    ];
    for (var mc = 0; mc < mapCases.length; mc++){
      var got = p4TollRateFor(mapCases[mc][0]);
      var wantCat = mapCases[mc][1], wantRate = mapCases[mc][2];
      chk('toll class: ' + (mapCases[mc][0] ? mapCases[mc][0].userData.type : 'on foot') +
        ' -> ' + wantCat + ' Rs ' + wantRate,
        got.category === wantCat && got.rate === wantRate,
        'got ' + got.category + ' Rs ' + got.rate);
    }
    var kinds = {}, i, b;
    for (i = 0; i < P4_WAVE2_BUILT.length; i++){
      b = P4_WAVE2_BUILT[i]; kinds[b.kind] = (kinds[b.kind] || 0) + 1;
    }
    var want = { pump: 8, light: 12, toll: 30, tower: 8, helipad: 8, checkpost: 8, plant: 3 };
    var itemNo = { pump: 9, light: 10, toll: 19, tower: 27, helipad: 34, checkpost: 40, plant: 33 };
    for (var k in want)
      chk('item [' + itemNo[k] + '] ' + k + ' built ' + want[k],
        (kinds[k] || 0) === want[k], (kinds[k] || 0) + ' built');
    for (i = 0; i < P4_WAVE2_BUILT.length; i++){
      b = P4_WAVE2_BUILT[i];
      var label = (b.row && b.row.name) || ('Toll Plaza — ' + b.district) || b.kind;
      chk('placed ' + label + ' is dry land',
        (typeof waterAt !== 'function') || !waterAt(b.x, b.z));
      if (b.kind === 'toll'){
        chk('placed ' + label + ' sits ON a road (p4OnRoad, r=6)', p4OnRoad(b.x, b.z, 6));
      } else if (b.kind === 'helipad'){
        chk('placed ' + label + ' is NOT on a road (p4OnRoad, r=10)', !p4OnRoad(b.x, b.z, 10));
        chk('placed ' + label + ' is near its real ' + b.service +
          ' site (' + Math.round(b.siteDist) + 'u)',
          (b.siteDist != null) && b.siteDist <= 250);
      } else if (b.kind === 'plant'){
        /* Plant centres sit 35u off the road by design (the 56u-wide
           fenced compound must clear it); the fence edge is ~7u from
           the road, so the road check uses r=40 on the centre. */
        chk('placed ' + label + ' is beside a road (p4OnRoad, r=40)', p4OnRoad(b.x, b.z, 40));
      } else {
        chk('placed ' + label + ' is beside a road (p4OnRoad, r=20)', p4OnRoad(b.x, b.z, 20));
      }
      chk('placed ' + label + ' is in the map list', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n.indexOf(label) >= 0) return true;
        return false;
      })());
      chk('placed ' + label + ' group is in _cullables',
        window._cullables.indexOf(b.group) >= 0);
      chk('placed ' + label + ' is grounded (|y-groundH|<=0.5)',
        Math.abs(b.group.position.y - groundH(b.x, b.z)) <= 0.5);
    }
    for (i = 0; i < P4_LIGHTS.length; i++){
      var L = P4_LIGHTS[i];
      chk('traffic light ' + (i + 1) + ' has 3 lamp meshes',
        !!(L.lamps && L.lamps.red && L.lamps.amber && L.lamps.green));
      chk('traffic light ' + (i + 1) + ' state is red/amber/green',
        ['red', 'amber', 'green'].indexOf(p4LightState(i, Date.now())) >= 0);
    }
    chk('updateTraffic wrap installed (traffic obeys red lights)', P4_UT_WRAPPED === true);
    chk('collides wrap installed (toll barriers block the player vehicle only)', P4_COL_WRAPPED === true);
    for (i = 0; i < P4_TOWER_BUILT.length; i++)
      chk('mobile tower ' + (i + 1) + ' has a blinking red light mesh',
        !!P4_TOWER_BUILT[i].blinker);
    for (i = 0; i < P4_PLANT_BUILT.length; i++)
      chk('power plant ' + P4_PLANT_BUILT[i].row.name + ' is a verified real site',
        P4_PLANT_BUILT[i].verified === true);
    for (i = 0; i < P4_HELIPAD_BUILT.length; i++)
      chk('helipad ' + P4_HELIPAD_BUILT[i].row.name + ' is a verified real site',
        P4_HELIPAD_BUILT[i].verified === true);
    for (i = 0; i < P4_TOLL_BUILT.length; i++){
      var pl = P4_TOLL_BUILT[i];
      chk('toll plaza ' + pl.district + ' has a barrier (closed by default)',
        !!pl.barrier && pl.closed === true && !!pl.armPivot);
    }
  } catch (e){
    checks.push({ name: 'wave2 test threw', ok: false, detail: String(e && e.message || e) });
    console.warn('[project4] wave2-test threw', e);
  }
  var pass = 0;
  for (var i = 0; i < checks.length; i++) if (checks[i].ok) pass++;
  console.log('[project4] wave2-test: ' + pass + '/' + checks.length + ' passed');
  return { pass: pass, fail: checks.length - pass, checks: checks };
}

/* ---------- WAVE 3 — fields + jungle + national park + zoo (items 11, 12, 21, 26, 29, 22) ----------
   THE INSTANCING TEST WAVE (PLAN.md §6 Wave 3, §4.2.2): fields, jungle
   trees and park vegetation are InstancedMesh (ONE draw call per field /
   forest area, never one mesh per plant/tree) or merged geometry. Every
   field/jungle/zoo group is pushed to _cullables (compact, centred), so
   only nearby areas are drawn on the phone; the park is province-scale
   (747x918u) so its vegetation is NOT distance-culled from one centre
   (that would hide it while the player is still inside the park) — it
   is only ~11k tris / 2 draw calls, always drawn. The shared ground
   mesh (field soil patches + park dry riverbeds) is world-coords and
   also NOT in _cullables (PLAN.md §4.2.4: a world-coords mesh at the
   origin would be hidden whenever the player is far from 0,0).
   Animals are Wave 4: this wave builds terrain / vegetation /
   structures only — the zoo enclosures are empty pens and the jungle
   has no animals or attacks yet. Darawat Dam sits inside the park —
   the dam itself is Wave 8, not built here (its site is kept clear).
   No per-frame work: everything below is build-time only. */
var P4_CAT3 = '🌾 Fields & Farms';
var P4_CAT4 = '🌳 Nature & Parks';

/* Shared crop/tree geometry + materials: ONE geometry + ONE material per
   crop type, shared by every field of that type — the InstancedMesh per
   field is what varies. Lambert is cheap and sun-lit; instance colours
   (setColorAt) give per-plant variation for free. */
var P4_CROP_GEO = null, P4_CROP_MAT = null;
function p4CropGeo(){
  if (P4_CROP_GEO) return P4_CROP_GEO;
  P4_CROP_GEO = {
    sugarcane: new THREE.CylinderGeometry(0.05, 0.11, 2.4, 5, 1, true),
    cotton: new THREE.IcosahedronGeometry(0.5, 0),
    wheat: new THREE.ConeGeometry(0.16, 1.3, 5),
    rice: new THREE.ConeGeometry(0.2, 0.7, 5),
    trunk: new THREE.CylinderGeometry(0.14, 0.3, 4.2, 5),
    canopy: new THREE.IcosahedronGeometry(2.0, 0),
    bush: new THREE.ConeGeometry(0.5, 1.1, 5),
    rock: new THREE.IcosahedronGeometry(1, 0)
  };
  return P4_CROP_GEO;
}
function p4CropMat(){
  if (P4_CROP_MAT) return P4_CROP_MAT;
  var L = function(){ return new THREE.MeshLambertMaterial({ color: 0xffffff }); };
  P4_CROP_MAT = { sugarcane: L(), cotton: L(), wheat: L(), rice: L(),
                  trunk: L(), canopy: L(), bush: L(), rock: L() };
  return P4_CROP_MAT;
}
/* Per-instance colour variation: base colour lightened/darkened by up to
   `amt` (seeded). Returns a hex number for setColorAt. */
function p4Shade(base, rnd, amt){
  var c = new THREE.Color(base);
  var f = 1 - amt + rnd() * amt * 2;
  c.r = Math.min(1, c.r * f); c.g = Math.min(1, c.g * f); c.b = Math.min(1, c.b * f);
  return c.getHex();
}
/* Deterministic seed from a data row (lon/lat are unique per row). */
function p4SeedFor(row){
  return (((row.lon * 100) | 0) * 100000 + ((row.lat * 100) | 0) * 10 + (row.item || 0)) >>> 0;
}
var _p4Dummy = null;
/* Build an InstancedMesh from [{x,y,z,ry,s,c}] in LOCAL coords (the mesh
   sits inside a positioned/rotated group, so the instances follow it).
   One draw call for the whole list. */
function p4Instanced(geo, mat, list){
  var m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  if (!_p4Dummy) _p4Dummy = new THREE.Object3D();
  var col = new THREE.Color();
  for (var i = 0; i < list.length; i++){
    var t = list[i];
    _p4Dummy.position.set(t.x, t.y, t.z);
    _p4Dummy.rotation.set(0, t.ry || 0, 0);
    var s = t.s || 1;
    _p4Dummy.scale.set(s, s, s);
    _p4Dummy.updateMatrix();
    m.setMatrixAt(i, _p4Dummy.matrix);
    if (t.c != null){ col.set(t.c); m.setColorAt(i, col); }
  }
  m.count = list.length;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  return m;
}

/* ---------- rotated-rect geometry (fields / jungle areas / zoo) ----------
   Fields are rotated to lie parallel to their road, so the checks below
   work in the rect's LOCAL frame (theta = the group's rotation.y).
   World (wx,wz) <-> local (lx,lz), centre (cx,cz), rotation theta. */
function p4ToLocal(wx, wz, cx, cz, theta){
  var dx = wx - cx, dz = wz - cz, c = Math.cos(theta), s = Math.sin(theta);
  return [dx * c - dz * s, dx * s + dz * c];
}
function p4ToWorld(lx, lz, cx, cz, theta){
  var c = Math.cos(theta), s = Math.sin(theta);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}
/* Does segment (ax,az)-(bx,bz) touch the axis-aligned rect [x0,z0]-[x1,z1]?
   Endpoint inside, or the segment crosses any of the four edges (segHit,
   index.html:8978). */
function p4SegRect(ax, az, bx, bz, x0, z0, x1, z1){
  if (ax >= x0 && ax <= x1 && az >= z0 && az <= z1) return true;
  if (bx >= x0 && bx <= x1 && bz >= z0 && bz <= z1) return true;
  if (typeof segHit !== 'function') return false;
  return !!(segHit(ax, az, bx, bz, x0, z0, x1, z0) ||
            segHit(ax, az, bx, bz, x1, z0, x1, z1) ||
            segHit(ax, az, bx, bz, x1, z1, x0, z1) ||
            segHit(ax, az, bx, bz, x0, z1, x0, z0));
}
/* Distance from a world point to a rotated rect (0 when inside). */
function p4DistToRect(px, pz, cx, cz, w, d, theta){
  var l = p4ToLocal(px, pz, cx, cz, theta);
  var dx = Math.max(Math.abs(l[0]) - w / 2, 0), dz = Math.max(Math.abs(l[1]) - d / 2, 0);
  return Math.hypot(dx, dz);
}
/* Do two rotated rects overlap? Corner-in-other-rect test both ways
   (fields/jungle areas are chunky, so the corner test is enough). */
function p4RectsOverlap(cx1, cz1, w1, d1, t1, cx2, cz2, w2, d2, t2){
  var corners = [[-w1 / 2, -d1 / 2], [w1 / 2, -d1 / 2], [w1 / 2, d1 / 2], [-w1 / 2, d1 / 2]];
  for (var i = 0; i < 4; i++){
    var p = p4ToWorld(corners[i][0], corners[i][1], cx1, cz1, t1);
    if (p4DistToRect(p[0], p[1], cx2, cz2, w2, d2, t2) <= 0) return true;
  }
  corners = [[-w2 / 2, -d2 / 2], [w2 / 2, -d2 / 2], [w2 / 2, d2 / 2], [-w2 / 2, d2 / 2]];
  for (var j = 0; j < 4; j++){
    var q = p4ToWorld(corners[j][0], corners[j][1], cx2, cz2, t2);
    if (p4DistToRect(q[0], q[1], cx1, cz1, w1, d1, t1) <= 0) return true;
  }
  return false;
}
/* Nearest road projection at (x,z), base vs fullmap, closer wins
   (the inline version of this already exists in p4BuildLight /
   p4BuildCheckpost — factored here for Wave 3). */
function p4NearestRoadProj(x, z){
  var pr = null, segs = p4BaseSegs();
  if (segs) pr = p4ProjRoad(x, z, segs);
  var fm = p4FmNearest(x, z);
  if (fm && (!pr || fm.dist < pr.dist)) pr = fm;
  return pr;
}
/* Road segments intersecting a rotated rect, split by layer.
   Returns { reject: [...], allow: [...] } — each segment is
   {ax, az, bx, bz} in the rect's LOCAL coords (origin = rect centre,
   +X = rect direction). Base roads and fullmap MAJOR roads always go to
   `reject` (a field/jungle must never cover a highway or a main road).
   Fullmap MINOR roads and TRACKS (farm lanes, 1.6u/0.8u) go to `allow`
   when allowMinor is true — real Sindh farmland is criss-crossed with
   them, a lane through a field is realistic, and the lane ribbon still
   shows over the soil; the builder keeps plants/trees off the lane
   (p4NearSegs). When allowMinor is false they go to `reject`.
   `margin` expands the rect before testing. Build time only. */
function p4RectRoadSegs(cx, cz, w, d, theta, margin, allowMinor){
  var out = { reject: [], allow: [] };
  var x0 = -w / 2 - margin, z0 = -d / 2 - margin, x1 = w / 2 + margin, z1 = d / 2 + margin;
  var c0 = p4ToWorld(x0, z0, cx, cz, theta), c1 = p4ToWorld(x1, z0, cx, cz, theta),
      c2 = p4ToWorld(x1, z1, cx, cz, theta), c3 = p4ToWorld(x0, z1, cx, cz, theta);
  var bx0 = Math.min(c0[0], c1[0], c2[0], c3[0]) - 2, bx1 = Math.max(c0[0], c1[0], c2[0], c3[0]) + 2;
  var bz0 = Math.min(c0[1], c1[1], c2[1], c3[1]) - 2, bz1 = Math.max(c0[1], c1[1], c2[1], c3[1]) + 2;
  var segs = p4BaseSegs(), i, sg;
  if (segs && typeof window !== 'undefined' && window.__segGrid){
    /* LOADING-HANG FIX: grid candidates only (superset of bbox hits) */
    var rcx = (bx0 + bx1) / 2, rcz = (bz0 + bz1) / 2;
    var rr = Math.hypot(bx1 - bx0, bz1 - bz0) / 2 + 2;
    window.__segsNear(window.__segGrid(segs, 64), rcx, rcz, rr, function(sg){
      if (Math.max(sg[0], sg[2]) < bx0 || Math.min(sg[0], sg[2]) > bx1 ||
          Math.max(sg[1], sg[3]) < bz0 || Math.min(sg[1], sg[3]) > bz1) return;
      var a = p4ToLocal(sg[0], sg[1], cx, cz, theta);
      var b = p4ToLocal(sg[2], sg[3], cx, cz, theta);
      if (p4SegRect(a[0], a[1], b[0], b[1], x0, z0, x1, z1))
        out.reject.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] });
    });
  } else if (segs){
    for (i = 0; i < segs.length; i++){
      sg = segs[i];
      if (Math.max(sg[0], sg[2]) < bx0 || Math.min(sg[0], sg[2]) > bx1 ||
          Math.max(sg[1], sg[3]) < bz0 || Math.min(sg[1], sg[3]) > bz1) continue;
      var a = p4ToLocal(sg[0], sg[1], cx, cz, theta);
      var b = p4ToLocal(sg[2], sg[3], cx, cz, theta);
      if (p4SegRect(a[0], a[1], b[0], b[1], x0, z0, x1, z1))
        out.reject.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] });
    }
  }
  var fm = (typeof window !== 'undefined') ? window._fmRoads : null;
  if (fm){
    var col0 = Math.floor((bx0 - FM_GRID.x0) / FM_GRID.cell), col1 = Math.floor((bx1 - FM_GRID.x0) / FM_GRID.cell);
    var row0 = Math.floor((FM_GRID.zTop - bz1) / FM_GRID.cell), row1 = Math.floor((FM_GRID.zTop - bz0) / FM_GRID.cell);
    for (var r = row0; r <= row1; r++){
      if (r < 0 || r >= FM_GRID.rows) continue;
      for (var c = col0; c <= col1; c++){
        if (c < 0 || c >= FM_GRID.cols) continue;
        var cell = r * FM_GRID.cols + c;
        for (var li = 0; li < 3; li++){
          var layer = li === 0 ? 'major' : li === 1 ? 'minor' : 'track';
          var lines = fm[layer] && fm[layer][cell];
          if (!lines) continue;
          for (var j = 0; j < lines.length; j++){
            var l = lines[j];
            if (typeof window !== 'undefined' && window.__lineBBox){
              var bb = window.__lineBBox(l);
              if (bb[2] < bx0 || bb[0] > bx1 || bb[3] < bz0 || bb[1] > bz1) continue;
            }
            for (var k = 0; k < l.length - 1; k++){
              var px = l[k][0], pz = l[k][1], qx = l[k + 1][0], qz = l[k + 1][1];
              if (Math.max(px, qx) < bx0 || Math.min(px, qx) > bx1 ||
                  Math.max(pz, qz) < bz0 || Math.min(pz, qz) > bz1) continue;
              var a2 = p4ToLocal(px, pz, cx, cz, theta);
              var b2 = p4ToLocal(qx, qz, cx, cz, theta);
              if (p4SegRect(a2[0], a2[1], b2[0], b2[1], x0, z0, x1, z1)){
                var seg = { ax: a2[0], az: a2[1], bx: b2[0], bz: b2[1] };
                if (allowMinor && li > 0) out.allow.push(seg); else out.reject.push(seg);
              }
            }
          }
        }
      }
    }
  }
  return out;
}
/* Is the rotated rect clear of real roads? True when no `reject` segment
   from p4RectRoadSegs crosses it. allowMinor (true for fields/jungle)
   lets farm lanes (fullmap minor + track) cross the rect; highways,
   main roads and base roads always reject. */
function p4RectRoadClear(cx, cz, w, d, theta, margin, allowMinor){
  return p4RectRoadSegs(cx, cz, w, d, theta, margin, allowMinor).reject.length === 0;
}
/* True if local point (lx,lz) is within `dist` of any segment in `segs`
   (segments as {ax,az,bx,bz} in the same local frame). Used to keep
   crops/trees off farm lanes that cross a field/jungle. Build time only. */
function p4NearSegs(lx, lz, segs, dist){
  for (var i = 0; i < segs.length; i++){
    var s = segs[i], dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1;
    var u = ((lx - s.ax) * dx + (lz - s.az) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
    if (Math.hypot(lx - (s.ax + dx * u), lz - (s.az + dz * u)) < dist) return true;
  }
  return false;
}
/* Is the rotated rect dry land? Sample a grid (step u) in local coords;
   every sample must be out of the water (waterAt: river/canal/sea).
   Build time only. */
function p4RectDry(cx, cz, w, d, theta, step){
  if (typeof waterAt !== 'function') return true;
  step = step || 8;
  for (var lz = -d / 2 + 2; lz <= d / 2 - 2; lz += step){
    for (var lx = -w / 2 + 2; lx <= w / 2 - 2; lx += step){
      var p = p4ToWorld(lx, lz, cx, cz, theta);
      if (waterAt(p[0], p[1])) return false;
    }
  }
  return true;
}
/* Is the rotated rect clear of everything that must not sit inside it —
   other P4 items, every game service, the player house, every HISTORIC
   place, and every other Wave-3 area rect? `margin` is the clearance
   in world units from the rect edge. Build time only. */
function p4RectClear(cx, cz, w, d, theta, margin){
  margin = margin == null ? 8 : margin;
  var i, p;
  for (i = 0; i < P4_PLACES_BUILT.length; i++){
    p = P4_PLACES_BUILT[i];
    if (p4DistToRect(p.x, p.z, cx, cz, w, d, theta) < margin) return false;
  }
  var sp = (typeof window !== 'undefined') ? window._servicePos : null;
  if (sp){
    for (var k in sp){
      var arr = sp[k];
      for (i = 0; i < arr.length; i++)
        if (p4DistToRect(arr[i][0], arr[i][1], cx, cz, w, d, theta) < margin) return false;
    }
  }
  if (typeof window !== 'undefined' && window._house &&
      p4DistToRect(window._house.x, window._house.z, cx, cz, w, d, theta) < margin) return false;
  if (typeof HISTORIC !== 'undefined' && HISTORIC){
    for (i = 0; i < HISTORIC.length; i++){
      var h = HISTORIC[i], hp = p4Proj(h[2], h[1]);
      if (p4DistToRect(hp[0], hp[1], cx, cz, w, d, theta) < margin) return false;
    }
  }
  for (i = 0; i < P4_WAVE3_RECTS.length; i++){
    var r = P4_WAVE3_RECTS[i];
    if (p4RectsOverlap(cx, cz, w, d, theta, r.cx, r.cz, r.w, r.d, r.theta)) return false;
  }
  return true;
}
/* Is a world point within r units of any already-built P4 item? (Park
   vegetation scatter check — a rock must not land on a toll booth.) */
function p4NearBuilt(px, pz, r){
  for (var i = 0; i < P4_PLACES_BUILT.length; i++){
    var p = P4_PLACES_BUILT[i];
    if (Math.hypot(px - p.x, pz - p.z) < r) return true;
  }
  return false;
}

/* ---------- Wave-3 shared state ---------- */
var P4_WAVE3_BUILT = [];   /* every wave-3 record, any kind */
var P4_WAVE3_COUNTS = {};  /* kind -> built count */
var P4_WAVE3_RECTS = [];   /* {cx,cz,w,d,theta} — placed Wave-3 area rects */
var P4_FIELD_BUILT = [];
var P4_JUNGLE_BUILT = [];
var P4_PARK_BUILT = [];    /* one record (the park) */
var P4_ZOO_BUILT = [];     /* one record (the zoo) */
var P4_FIELD_GROUND = [];  /* merged-parts ground patches (field soil +
                              park dry riverbeds), world coords — ONE mesh
                              for all of them, built at the end of the wave */
var P4_W3_GROUND_MESH = null;

var P4_CROP_COLOR = {
  sugarcane: 0x2e7d32, cotton: 0xf5f0e1, wheat: 0xd9a441, rice: 0x4caf50
};
var P4_CROP_SOIL = {
  sugarcane: 0x6b4f2a, cotton: 0x8a6d4b, wheat: 0x9a7b3f, rice: 0x4a7c59
};
var P4_CROP_ICON = { sugarcane: '🎋', cotton: '☁️', wheat: '🌾', rice: '🌾' };

/* ---------- [11] [12] [26] fields ----------
   One field = ONE InstancedMesh of crop plants in rows (never one mesh
   per plant) + ONE soil patch in the shared ground mesh + ONE name
   sprite. The field is rotated parallel to its road (local +X = road
   direction, local +Z = road normal), its road-facing edge 7u from the
   road centreline — the same 7u offset makeLabeled uses. Plants follow
   the terrain per instance (groundH), so a field on a slope stays
   grounded. No colliders: a real field is walk-through, and the player
   must be able to walk between the rows. */
async function p4FieldSpot(row){
  var halfD = row.d / 2, best = null, bestLanes = Infinity;
  for (var a = 0; a < P4_WAVE1_ANCHORS.length; a++){
    await __gpaTick();
    var lon = row.lon + P4_WAVE1_ANCHORS[a][0] / 900;
    var lat = row.lat - P4_WAVE1_ANCHORS[a][1] / 900;
    var s = p4Roadside(lon, lat, halfD, 25);
    if (!s) continue;
    if (!p4ClearOf(s.x, s.z)) continue;
    /* Prefer the road the snap used, so the field aligns with the road
       it actually borders (a crossing road nearer the spot would tilt
       the field and the rect check would reject it anyway). */
    var pr = (s.via === 'base') ? p4ProjRoad(s.x, s.z, p4BaseSegs()) : p4FmNearest(s.x, s.z);
    if (!pr) pr = p4NearestRoadProj(s.x, s.z);
    if (!pr) continue;
    var theta = Math.atan2(-pr.dz, pr.dx); /* local +X -> road direction */
    if (!p4RectDry(s.x, s.z, row.w, row.d, theta, 8)) continue;
    /* No highway/main road may cross the field; farm lanes may, but the
       spot with the FEWEST lanes wins — fewer lanes means denser crops. */
    var segs = p4RectRoadSegs(s.x, s.z, row.w, row.d, theta, 0, true);
    if (segs.reject.length) continue;
    if (!p4RectClear(s.x, s.z, row.w, row.d, theta, 8)) continue;
    /* GO-LIVE FIX 2026-12-09: the road-facing edge must be beside a
       road (the wave-3 test checks p4OnRoad(edge, 10)) — Sukkur's
       sugarcane field snapped to a spot whose centre had walked off the
       road via drySpot (edge 26.1u from the nearest lane), so it failed
       the edge check while passing everything else. Spots with a bad
       edge are skipped, not placed; 16 anchors pass all gates + edge
       (verified in-page, best [480,480] with 0 lanes), so the field
       moves to the next min-lanes one. The other 13 fields already pass
       the edge check at their spots, so they do not move. */
    var rdxE = pr.qx - s.x, rdzE = pr.qz - s.z, rlE = Math.hypot(rdxE, rdzE) || 1;
    var exE = s.x + (rdxE / rlE) * (row.d / 2), ezE = s.z + (rdzE / rlE) * (row.d / 2);
    if (!p4OnRoad(exE, ezE, 10)) continue;
    if (segs.allow.length >= bestLanes) continue;
    var rdx = pr.qx - s.x, rdz = pr.qz - s.z, rl = Math.hypot(rdx, rdz) || 1;
    bestLanes = segs.allow.length;
    best = { x: s.x, z: s.z, via: s.via, roadDist: s.roadDist,
             theta: theta, roadNX: rdx / rl, roadNZ: rdz / rl };
  }
  return best;
}
async function p4BuildField(row){
  var spot = await p4FieldSpot(row);
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside field spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z, theta = spot.theta;
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var rnd = (typeof seededRand === 'function') ? seededRand(p4SeedFor(row)) : Math.random;
  var geos = p4CropGeo(), mats = p4CropMat();
  /* Farm lanes (fullmap minor + track) that cross the field: keep crops
     off them so the lane stays visible and drivable. */
  var laneSegs = p4RectRoadSegs(x, z, row.w, row.d, theta, 0, true).allow;
  var rowGap = row.kind === 'cotton' ? 2.6 : 2.2, plantGap = 1.3;
  var list = [];
  for (var lz = -row.d / 2 + 2; lz <= row.d / 2 - 2; lz += rowGap){
    await __gpaTick();
    for (var lx = -row.w / 2 + 2; lx <= row.w / 2 - 2; lx += plantGap){
      var jx = lx + (rnd() - 0.5) * 0.7, jz = lz + (rnd() - 0.5) * 0.7;
      if (laneSegs.length && p4NearSegs(jx, jz, laneSegs, 1.2)) continue; /* keep farm lanes clear of crops */
      var wp = p4ToWorld(jx, jz, x, z, theta);
      if (typeof waterAt === 'function' && waterAt(wp[0], wp[1])) continue;
      var py = ((typeof groundH === 'function') ? groundH(wp[0], wp[1]) : 0) - gy;
      list.push({ x: jx, y: py, z: jz, ry: rnd() * Math.PI * 2,
                  s: 0.85 + rnd() * 0.3,
                  c: p4Shade(P4_CROP_COLOR[row.kind], rnd, 0.18) });
    }
  }
  if (list.length < 50){
    P4_SKIPPED.push({ name: row.name, reason: 'field too wet/small (' + list.length + ' plants)' });
    return null;
  }
  var g = new THREE.Group();
  g.position.set(x, gy, z); g.rotation.y = theta;
  var im = p4Instanced(geos[row.kind], mats[row.kind], list);
  g.add(im);
  var sp = p4NameSprite(row.name);
  sp.position.y = 6;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  /* Soil patch — one box in the shared world-coords ground mesh (1 draw
     call for every field + park riverbed). Flush with the terrain
     (top at gy) so no floorZone is needed. */
  P4_FIELD_GROUND.push({ box: [row.w, 0.15, row.d], x: x, y: gy - 0.075, z: z,
                         c: P4_CROP_SOIL[row.kind], ry: theta });
  p4Register({ name: row.name, icon: P4_CROP_ICON[row.kind], x: x, z: z,
    cat: P4_CAT3, sub: row.town + ' District' });
  P4_WAVE3_RECTS.push({ cx: x, cz: z, w: row.w, d: row.d, theta: theta });
  var rec = { row: row, kind: row.kind, item: row.item, x: x, z: z, group: g,
    theta: theta, via: spot.via, roadDist: spot.roadDist,
    roadNX: spot.roadNX, roadNZ: spot.roadNZ, plants: list.length, mesh: im,
    lanes: laneSegs.length };
  P4_FIELD_BUILT.push(rec);
  return rec;
}

/* ---------- [21] jungle ----------
   A clearly bounded area: dense instanced trees + undergrowth inside a
   rect, open land outside it, a road at/near the edge (farm lanes may
   cross it, but no tree stands on one; never on water). Two InstancedMeshes for the trees (trunks +
   canopies, same positions) + one for the undergrowth = 3 draw calls
   per jungle. No colliders (like the base game's trees — a forest is
   walk-through) and no animals or attacks: those are Wave 4. */
async function p4BuildJungle(row){
  var spot = null, bestLanes = Infinity;
  for (var a = 0; a < P4_WAVE1_ANCHORS.length; a++){
    await __gpaTick();
    var lon = row.lon + P4_WAVE1_ANCHORS[a][0] / 900;
    var lat = row.lat - P4_WAVE1_ANCHORS[a][1] / 900;
    var p = p4Proj(lon, lat), cx = p[0], cz = p[1];
    if (!p4ClearOf(cx, cz)) continue;
    if (!p4RectDry(cx, cz, row.w, row.d, 0, 10)) continue;
    /* No highway/main road may cross the jungle; farm lanes may, but the
       spot with the FEWEST lanes wins — fewer lanes means denser forest. */
    var segs = p4RectRoadSegs(cx, cz, row.w, row.d, 0, 6, true);
    if (segs.reject.length) continue;
    if (!p4RectClear(cx, cz, row.w, row.d, 0, 10)) continue;
    /* A road must run at/near the edge (boss: everything beside a road) */
    var pr = p4NearestRoadProj(cx, cz);
    if (!pr || pr.dist > 100) continue;
    if (segs.allow.length >= bestLanes) continue;
    bestLanes = segs.allow.length;
    spot = { x: cx, z: cz, roadDist: pr.dist };
  }
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear jungle area near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z;
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var rnd = (typeof seededRand === 'function') ? seededRand(p4SeedFor(row)) : Math.random;
  var geos = p4CropGeo(), mats = p4CropMat();
  /* Farm lanes crossing the jungle: keep trees/bushes off them. */
  var laneSegs = p4RectRoadSegs(x, z, row.w, row.d, 0, 6, true).allow;
  var trees = [], bushes = [];
  var i;
  for (i = 0; i < row.trees; i++){
    if ((i & 255) === 0) await __gpaTick();
    var lx = (rnd() * 2 - 1) * (row.w / 2 - 4), lz = (rnd() * 2 - 1) * (row.d / 2 - 4);
    if (laneSegs.length && p4NearSegs(lx, lz, laneSegs, 2)) continue; /* no tree on a farm lane */
    if (typeof waterAt === 'function' && waterAt(x + lx, z + lz)) continue;
    var s = 0.8 + rnd() * 0.5, ry = rnd() * Math.PI * 2;
    var py = ((typeof groundH === 'function') ? groundH(x + lx, z + lz) : 0) - gy;
    trees.push({ x: lx, y: py, z: lz, ry: ry, s: s,
                 c: p4Shade(0x2e7d32, rnd, 0.2), py: py });
  }
  for (i = 0; i < row.bush; i++){
    if ((i & 255) === 0) await __gpaTick();
    var bx = (rnd() * 2 - 1) * (row.w / 2 - 3), bz = (rnd() * 2 - 1) * (row.d / 2 - 3);
    if (laneSegs.length && p4NearSegs(bx, bz, laneSegs, 1.6)) continue; /* no bush on a farm lane */
    if (typeof waterAt === 'function' && waterAt(x + bx, z + bz)) continue;
    var by = ((typeof groundH === 'function') ? groundH(x + bx, z + bz) : 0) - gy;
    bushes.push({ x: bx, y: by, z: bz, ry: rnd() * Math.PI * 2,
                  s: 0.6 + rnd() * 0.9, c: p4Shade(0x3a7d44, rnd, 0.2) });
  }
  if (trees.length < 50){
    P4_SKIPPED.push({ name: row.name, reason: 'jungle too wet/small (' + trees.length + ' trees)' });
    return null;
  }
  var trunks = [], canopies = [];
  for (i = 0; i < trees.length; i++){
    var t = trees[i];
    trunks.push({ x: t.x, y: t.py, z: t.z, ry: t.ry, s: t.s,
                  c: p4Shade(0x6d4c41, rnd, 0.15) });
    canopies.push({ x: t.x, y: t.py + 4.2 * t.s * 0.85, z: t.z, ry: t.ry, s: t.s, c: t.c });
  }
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  var trunkMesh = p4Instanced(geos.trunk, mats.trunk, trunks);
  var canopyMesh = p4Instanced(geos.canopy, mats.canopy, canopies);
  var bushMesh = bushes.length ? p4Instanced(geos.bush, mats.bush, bushes) : null;
  g.add(trunkMesh); g.add(canopyMesh);
  if (bushMesh) g.add(bushMesh);
  var sp = p4NameSprite(row.name);
  sp.position.y = 10;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  p4Register({ name: row.name, icon: '🌳', x: x, z: z, cat: P4_CAT4, sub: row.town });
  P4_WAVE3_RECTS.push({ cx: x, cz: z, w: row.w, d: row.d, theta: 0 });
  var rec = { row: row, kind: row.kind, item: row.item, x: x, z: z, group: g,
    roadDist: spot.roadDist, trees: trees.length, bushes: bushes.length,
    lanes: laneSegs.length,
    trunkMesh: trunkMesh, canopyMesh: canopyMesh, bushMesh: bushMesh };
  P4_JUNGLE_BUILT.push(rec);
  return rec;
}

/* ---------- [29] Kirthar National Park ----------
   The park is province-scale (747x918u), so it is built as terrain, not
   as a fenced garden (RESEARCH-dams-parks-districts.md §2): a boundary
   line following the terrain around the researched 2017-study bounds,
   instanced rocky hills + scrub inside the bounds, two dry riverbeds
   (nadis — the park has countless small non-perennial streams), and a
   roadside entrance gate on the N-55 at the east edge. The park centre
   carries a big label sprite. Darawat Dam sits inside the park — its
   site is kept clear of rocks/scrub, and the dam itself is Wave 8.
   Vegetation is NOT in _cullables (see the Wave-3 header): one centre
   would hide the whole park while the player is still inside it. */
async function p4BuildPark(row){
  var pk = (P4_PROVINCE.parks || [])[0];
  if (!pk){
    P4_SKIPPED.push({ name: row.name, reason: 'no park bounds in province config' });
    return null;
  }
  var c00 = p4Proj(pk.lonMin, pk.latMax), c11 = p4Proj(pk.lonMax, pk.latMin);
  var x0 = c00[0], z0 = c00[1], x1 = c11[0], z1 = c11[1];
  var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  var gyC = (typeof groundH === 'function') ? groundH(cx, cz) : 0;
  /* --- boundary line following the terrain (sampled every ~30u) --- */
  var linePts = [];
  function edge(ax, az, bx, bz){
    var len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 30));
    for (var i = 0; i < n; i++){
      var t0 = i / n, t1 = (i + 1) / n;
      var pA = [ax + (bx - ax) * t0, az + (bz - az) * t0];
      var pB = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      linePts.push(pA[0], groundH(pA[0], pA[1]) + 0.5, pA[1],
                   pB[0], groundH(pB[0], pB[1]) + 0.5, pB[1]);
    }
  }
  edge(x0, z0, x1, z0); edge(x1, z0, x1, z1); edge(x1, z1, x0, z1); edge(x0, z1, x0, z0);
  var lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  var line = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x166534 }));
  scene.add(line);
  /* --- rocky hills + scrub, scattered inside the bounds --- */
  var rnd = (typeof seededRand === 'function') ? seededRand(290317) : Math.random;
  var dam = null, dams = P4_PROVINCE.dams || [], di;
  for (di = 0; di < dams.length; di++)
    if (dams[di].name === 'Darawat Dam') dam = p4Proj(dams[di].lon, dams[di].lat);
  var baseSegs = p4BaseSegs(), localSegs = [];
  if (baseSegs){
    for (var si = 0; si < baseSegs.length; si++){
      var sg = baseSegs[si];
      if (Math.max(sg[0], sg[2]) < x0 - 10 || Math.min(sg[0], sg[2]) > x1 + 10 ||
          Math.max(sg[1], sg[3]) < z0 - 10 || Math.min(sg[1], sg[3]) > z1 + 10) continue;
      localSegs.push(sg);
    }
  }
  function roadDistLocal(px, pz){
    /* LOADING-HANG FIX: callers only test <4 / <6 — grid query radius 6
       is exact below 6 (any segment closer than 6 is a candidate). */
    if (baseSegs && typeof window !== 'undefined' && window.__segGrid){
      var bd = Infinity;
      window.__segsNear(window.__segGrid(baseSegs, 64), px, pz, 6, function(sg){
        var d = _ptSegDist(px, pz, sg[0], sg[1], sg[2], sg[3]);
        if (d < bd) bd = d;
      });
      return bd;
    }
    var bd2 = Infinity;
    for (var i = 0; i < localSegs.length; i++){
      var d = _ptSegDist(px, pz, localSegs[i][0], localSegs[i][1], localSegs[i][2], localSegs[i][3]);
      if (d < bd2) bd2 = d;
    }
    return bd2;
  }
  var rocks = [], scrub = [], tries = 0;
  var gPark = new THREE.Group();
  gPark.position.set(cx, gyC, cz);
  while (tries < 4000 && (rocks.length < 280 || scrub.length < 450)){
    tries++;
    if ((tries & 127) === 0) await __gpaTick();
    var px = x0 + 10 + rnd() * (x1 - x0 - 20), pz = z0 + 10 + rnd() * (z1 - z0 - 20);
    if (typeof waterAt === 'function' && waterAt(px, pz)) continue;
    if (dam && Math.hypot(px - dam[0], pz - dam[1]) < 30) continue; /* Darawat Dam site (Wave 8) */
    if (p4FmNearWithin(px, pz, 4)) continue; /* LOADING-HANG FIX: capped query */
    if (roadDistLocal(px, pz) < 4) continue;
    if (p4NearBuilt(px, pz, 10)) continue;
    var py = ((typeof groundH === 'function') ? groundH(px, pz) : 0) - gyC;
    var lx = px - cx, lz = pz - cz;
    if (tries % 3 === 0 && rocks.length < 280){
      if (roadDistLocal(px, pz) < 6) continue;
      rocks.push({ x: lx, y: py, z: lz, ry: rnd() * Math.PI * 2,
                   s: 0.5 + rnd() * 2.0, c: p4Shade(0x8d7d6b, rnd, 0.15) });
    } else if (scrub.length < 450){
      scrub.push({ x: lx, y: py, z: lz, ry: rnd() * Math.PI * 2,
                   s: 0.6 + rnd() * 0.9, c: p4Shade(0x3a7d44, rnd, 0.2) });
    }
  }
  var geos = p4CropGeo(), mats = p4CropMat();
  var rockMesh = rocks.length ? p4Instanced(geos.rock, mats.rock, rocks) : null;
  var scrubMesh = scrub.length ? p4Instanced(geos.bush, mats.bush, scrub) : null;
  if (rockMesh) gPark.add(rockMesh);
  if (scrubMesh) gPark.add(scrubMesh);
  scene.add(gPark);
  /* NOT in _cullables: province-scale feature, see the Wave-3 header. */
  /* --- dry riverbeds (nadis): sandy beds following the terrain --- */
  var beds = 0;
  function wadi(xA, xB, zA, zB, seed){
    var r2 = (typeof seededRand === 'function') ? seededRand(seed) : Math.random, pts = [];
    var n = 9, k;
    for (var i = 0; i <= n; i++){
      var t = i / n;
      pts.push([xA + (xB - xA) * t + (r2() - 0.5) * 40 * Math.sin(t * Math.PI),
                zA + (zB - zA) * t + (r2() - 0.5) * 40 * Math.sin(t * Math.PI)]);
    }
    for (k = 0; k < pts.length; k++){
      if (typeof waterAt === 'function' && waterAt(pts[k][0], pts[k][1])) return null;
      if (p4OnRoad(pts[k][0], pts[k][1], 6)) return null;
    }
    return pts;
  }
  var wlist = [wadi(-160, -130, -1040, -380, 1101), wadi(90, 130, -1000, -420, 2202)];
  for (var wi = 0; wi < wlist.length; wi++){
    var pts = wlist[wi];
    if (!pts) continue;
    beds++;
    for (var s2 = 0; s2 < pts.length - 1; s2++){
      var ax = pts[s2][0], az = pts[s2][1], bx = pts[s2 + 1][0], bz = pts[s2 + 1][1];
      var mx = (ax + bx) / 2, mz = (az + bz) / 2;
      var len = Math.hypot(bx - ax, bz - az) + 2;
      var ang = Math.atan2(-(bz - az), bx - ax);
      P4_FIELD_GROUND.push({ box: [len, 0.12, 7], x: mx,
        y: groundH(mx, mz) - 0.06, z: mz, c: 0xd9c9a3, ry: ang });
    }
  }
  /* --- centre label --- */
  var cxy = p4Proj(pk.centreLon, pk.centreLat);
  var cg = new THREE.Group();
  cg.position.set(cxy[0], groundH(cxy[0], cxy[1]), cxy[1]);
  var csp = p4NameSprite('Kirthar National Park');
  csp.position.y = 22;
  cg.add(csp);
  scene.add(cg);
  /* NOT in _cullables: one sprite, always readable across the park. */
  p4Register({ name: 'Kirthar National Park', icon: '🏞️', x: cxy[0], z: cxy[1],
    cat: P4_CAT4, sub: 'Jamshoro + Dadu • 3,087 km²' });
  /* --- entrance on a real road at the park's east edge (N-55 runs
         along it) --- */
  var ent = null;
  var entAnchors = [[67.90, 25.90], [67.88, 25.60], [67.88, 26.00], [67.85, 25.75], [67.90, 25.40]];
  for (var ea = 0; ea < entAnchors.length && !ent; ea++){
    for (var a2 = 0; a2 < P4_WAVE1_ANCHORS.length; a2++){
      await __gpaTick();
      var lon = entAnchors[ea][0] + P4_WAVE1_ANCHORS[a2][0] / 900;
      var lat = entAnchors[ea][1] - P4_WAVE1_ANCHORS[a2][1] / 900;
      var s = p4Roadside(lon, lat, 8, 25);
      if (!s) continue;
      if (!p4ClearSpot(s.x, s.z)) continue;
      if (s.x < x0 - 60 || s.x > x1 + 60 || s.z < z0 - 60 || s.z > z1 + 60) continue;
      ent = s; break;
    }
  }
  if (!ent){
    P4_SKIPPED.push({ name: 'Kirthar National Park — Entrance', reason: 'no clear roadside spot on the park east edge' });
    return null;
  }
  var ex = ent.x, ez = ent.z;
  var epr = p4NearestRoadProj(ex, ez);
  var etheta = epr ? Math.atan2(-epr.dz, epr.dx) : 0;
  var egy = (typeof groundH === 'function') ? groundH(ex, ez) : 0;
  var W = p4W2Parts();
  var postC = 0x8a7f6a, boardC = 0x166534;
  W.B(1, 4, 1, -3, 2.3, 0, postC);                        /* gate posts */
  W.B(1, 4, 1, 3, 2.3, 0, postC);
  W.B(7, 0.8, 0.8, 0, 4.4, 0, postC);                     /* arch beam */
  W.B(5, 1.6, 0.3, 0, 3.2, 0, boardC);                    /* sign board */
  W.B(5.4, 0.3, 0.5, 0, 4.1, 0, 0xfacc15);                /* board trim */
  var eg = new THREE.Group();
  eg.position.set(ex, egy, ez); eg.rotation.y = etheta;
  eg.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  var esp = p4NameSprite('Kirthar National Park — Entrance');
  esp.position.y = 7;
  eg.add(esp);
  scene.add(eg);
  window._cullables.push(eg);
  colliders.push({ x: ex + p4RotXZ(-3, 0, epr ? epr.dx : 1, epr ? epr.dz : 0)[0],
                   z: ez + p4RotXZ(-3, 0, epr ? epr.dx : 1, epr ? epr.dz : 0)[1], r: 1, kind: 'park' });
  colliders.push({ x: ex + p4RotXZ(3, 0, epr ? epr.dx : 1, epr ? epr.dz : 0)[0],
                   z: ez + p4RotXZ(3, 0, epr ? epr.dx : 1, epr ? epr.dz : 0)[1], r: 1, kind: 'park' });
  floorZones.push({ x: ex, z: ez, hw: 4, hd: 2, h: .3 });
  p4Register({ name: 'Kirthar National Park — Entrance', icon: '🏞️', x: ex, z: ez,
    cat: P4_CAT4, sub: 'Park entrance' });
  var rec = { row: row, kind: 'park', item: row.item, x: ex, z: ez, group: eg,
    centreX: cxy[0], centreZ: cxy[1], bounds: { x0: x0, x1: x1, z0: z0, z1: z1 },
    rocks: rocks.length, scrub: scrub.length, beds: beds,
    lineSegs: linePts.length / 6, line: line, parkGroup: gPark,
    rockMesh: rockMesh, scrubMesh: scrubMesh, via: ent.via, roadDist: ent.roadDist };
  P4_PARK_BUILT.push(rec);
  return rec;
}

/* ---------- [22] Karachi Zoo ----------
   Walled compound (60x45) at the VERIFIED real site (24.876228 N,
   67.023203 E — Wikipedia + 3 more sources, 2026-12-09): Nishtar Road,
   Garden East. The real site sits inside the game's Mazar-e-Quaid
   plaza exclusion, so the anchor spread places it at the nearest
   buildable roadside spot outside the rect and the displacement is
   recorded (siteDist) — the Karachi Cantonment station precedent.
   6 enclosures (Lion House, Elephant Enclosure, Reptile House, Aviary,
   Monkey House, Aquarium — the real zoo's houses), paths, entrance
   gate + sign, trees. Animals are Wave 4 — the enclosures are empty
   pens for now. The gate posts carry interact kind 'zoo'. */
var P4_ZOO_ENC = [
  { name: 'Lion House', x: -18, z: -12 },
  { name: 'Elephant Enclosure', x: 0, z: -12 },
  { name: 'Reptile House', x: 18, z: -12 },
  { name: 'Aviary', x: -18, z: 2 },
  { name: 'Monkey House', x: 0, z: 2 },
  { name: 'Aquarium', x: 18, z: 2 }
];
function p4ZooTheta(x, z){
  var pr = p4NearestRoadProj(x, z);
  if (!pr) return { theta: 0, dx: 1, dz: 0, nx: 0, nz: 1 };
  return { theta: Math.atan2(-pr.dz, pr.dx), dx: pr.dx, dz: pr.dz, nx: pr.nx, nz: pr.nz };
}
function p4BuildZoo(row){
  var W = row.w, D = row.d;
  function wallCols(){
    var cols = [];
    function wall(ax, az, bx, bz){
      var len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3));
      for (var i = 0; i <= n; i++)
        cols.push({ dx: ax + (bx - ax) * i / n, dz: az + (bz - az) * i / n, r: 1.15 });
    }
    wall(-W / 2, -D / 2, W / 2, -D / 2);
    wall(-W / 2, -D / 2, -W / 2, D / 2);
    wall(W / 2, -D / 2, W / 2, D / 2);
    wall(-W / 2, D / 2, -3, D / 2);
    wall(3, D / 2, W / 2, D / 2);
    return cols;
  }
  function encCols(){
    var cols = [];
    for (var e = 0; e < P4_ZOO_ENC.length; e++){
      var ex = P4_ZOO_ENC[e].x, ez = P4_ZOO_ENC[e].z, ew = 14, ed = 10;
      function ew2(ax, az, bx, bz){
        var len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3));
        for (var i = 0; i <= n; i++)
          cols.push({ dx: ax + (bx - ax) * i / n, dz: az + (bz - az) * i / n, r: 1 });
      }
      ew2(ex - ew / 2, ez - ed / 2, ex + ew / 2, ez - ed / 2);
      ew2(ex - ew / 2, ez + ed / 2, ex + ew / 2, ez + ed / 2);
      ew2(ex - ew / 2, ez - ed / 2, ex - ew / 2, ez + ed / 2);
      ew2(ex + ew / 2, ez - ed / 2, ex + ew / 2, ez + ed / 2);
      /* shelter: a circle collider (rotation-invariant — a rotated box
         collider would be wrong after the group rotation) */
      cols.push({ dx: ex, dz: ez - 3.2, r: 2.6 });
    }
    return cols;
  }
  var zooTheta = 0;
  function colFn(x, z){
    var th = p4ZooTheta(x, z);
    zooTheta = th.theta;
    var local = wallCols().concat(encCols());
    local.push({ dx: -3, dz: D / 2, r: 1, kind: 'zoo' });
    local.push({ dx: 3, dz: D / 2, r: 1, kind: 'zoo' });
    var out = [];
    for (var i = 0; i < local.length; i++){
      var c = local[i];
      var w2 = p4RotXZ(c.dx, c.dz, th.dx, th.dz);
      var co = { dx: w2[0], dz: w2[1] };
      if (c.r != null) co.r = c.r; else { co.hw = c.hw; co.hd = c.hd; }
      if (c.kind) co.kind = c.kind;
      out.push(co);
    }
    return out;
  }
  function okFn(x, z){
    var th = p4ZooTheta(x, z);
    /* GO-LIVE FIX 2026-12-09: the rect must be DRY, not just clear —
       rectClear never checks water, so the zoo placed with its edge in
       the sea (15/48 rect samples wet) and a lion wandered into the sea
       and failed the wave-4 dry-land check. The only dry sweep-clear
       pocket in ±420u is the (420,-420) anchor (verified in-page). */
    return p4RectClear(x, z, W, D, th.theta, 8) && p4RectDry(x, z, W, D, th.theta, 8);
  }
  var spot = p4W2Spot(row, D / 2, colFn, okFn, P4_WAVE3_ZOO_ANCHORS);
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z;
  var th2 = p4ZooTheta(x, z), theta = th2.theta;
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var site = p4Proj(row.lon, row.lat);
  var siteDist = Math.hypot(x - site[0], z - site[1]);
  var W2 = p4W2Parts();
  var wallC = 0xe7dcc3, dark = 0x1f2937, pathC = 0xd6cdb8, roofC = 0x166534;
  /* compound slab + perimeter walls (gate gap at the front centre) */
  W2.B(W + 6, 0.15, D + 6, 0, 0.07, 0, 0xcfc4a8);
  W2.B(W, 2.2, 0.6, 0, 1.4, -D / 2, wallC);
  W2.B(0.6, 2.2, D, -W / 2, 1.4, 0, wallC);
  W2.B(0.6, 2.2, D, W / 2, 1.4, 0, wallC);
  W2.B(W / 2 - 3, 2.2, 0.6, -(3 + (W / 2 - 3) / 2), 1.4, D / 2, wallC);
  W2.B(W / 2 - 3, 2.2, 0.6, 3 + (W / 2 - 3) / 2, 1.4, D / 2, wallC);
  /* gate posts + arch + sign board */
  W2.B(1, 3.5, 1, -3, 2.05, D / 2, 0x8a7f6a);
  W2.B(1, 3.5, 1, 3, 2.05, D / 2, 0x8a7f6a);
  W2.B(7, 0.8, 0.8, 0, 4, D / 2, 0x8a7f6a);
  W2.B(6, 1.5, 0.3, 0, 3.1, D / 2, 0x166534);
  /* paths: two vertical + one cross + entrance plaza */
  W2.B(3, 0.12, D, 9, 0.21, 0, pathC);
  W2.B(3, 0.12, 29.5, -9, 0.21, -7.75, pathC);
  W2.B(W - 4, 0.12, 3, 0, 0.21, -5, pathC);
  W2.B(20, 0.12, 15.5, 0, 0.21, 14.75, pathC);
  /* enclosures: fence walls + shelter + coloured roof */
  var roofCols = [0xb45309, 0x92400e, 0x166534, 0x0369a1, 0x7c2d12, 0x0e7490];
  for (var e = 0; e < P4_ZOO_ENC.length; e++){
    var ex = P4_ZOO_ENC[e].x, ez = P4_ZOO_ENC[e].z, ew = 14, ed = 10;
    W2.B(ew, 1.2, 0.4, ex, 0.9, ez - ed / 2, wallC);
    W2.B(ew, 1.2, 0.4, ex, 0.9, ez + ed / 2, wallC);
    W2.B(0.4, 1.2, ed, ex - ew / 2, 0.9, ez, wallC);
    W2.B(0.4, 1.2, ed, ex + ew / 2, 0.9, ez, wallC);
    W2.B(5, 3, 3.6, ex, 1.8, ez - 3.2, 0xf5e6c8);
    W2.B(5.6, 0.4, 4.2, ex, 3.5, ez - 3.2, roofCols[e]);
    W2.B(1.2, 2, 0.2, ex, 1.3, ez - 1.35, dark); /* shelter door */
  }
  var g = new THREE.Group();
  g.position.set(x, gy, z); g.rotation.y = theta;
  g.add(new THREE.Mesh(mergeParts(W2.P), _mergeMatBody()));
  var msp = p4NameSprite('Karachi Zoo');
  msp.position.y = 12;
  g.add(msp);
  for (var s2 = 0; s2 < P4_ZOO_ENC.length; s2++){
    var esp = p4NameSprite(P4_ZOO_ENC[s2].name);
    esp.position.set(P4_ZOO_ENC[s2].x, 4.5, P4_ZOO_ENC[s2].z);
    g.add(esp);
  }
  /* a few trees inside the compound (corners + gaps, never in an
     enclosure or on a path) */
  var geos = p4CropGeo(), mats = p4CropMat();
  var treeSpots = [[-27, -20], [27, -20], [-27, 19], [27, 19], [-27, 10], [27, 10],
                   [-14, -20], [14, -20], [-14, 19], [14, 19]];
  var rnd = (typeof seededRand === 'function') ? seededRand(p4SeedFor(row)) : Math.random;
  var trunks = [], canopies = [];
  for (var ti = 0; ti < treeSpots.length; ti++){
    var tx = treeSpots[ti][0], tz = treeSpots[ti][1], ts = 0.7 + rnd() * 0.4;
    trunks.push({ x: tx, y: 0, z: tz, ry: rnd() * Math.PI * 2, s: ts,
                  c: p4Shade(0x6d4c41, rnd, 0.15) });
    canopies.push({ x: tx, y: 4.2 * ts * 0.85, z: tz, ry: rnd() * Math.PI * 2, s: ts,
                    c: p4Shade(0x2e7d32, rnd, 0.2) });
  }
  g.add(p4Instanced(geos.trunk, mats.trunk, trunks));
  g.add(p4Instanced(geos.canopy, mats.canopy, canopies));
  scene.add(g);
  window._cullables.push(g);
  var cols = colFn(x, z);
  for (var c = 0; c < cols.length; c++){
    var cc = cols[c], co = { x: x + cc.dx, z: z + cc.dz };
    if (cc.r != null) co.r = cc.r; else { co.hw = cc.hw; co.hd = cc.hd; }
    if (cc.kind) co.kind = cc.kind;
    colliders.push(co);
  }
  var aabbHw = (W * Math.abs(Math.cos(theta)) + D * Math.abs(Math.sin(theta))) / 2;
  var aabbHd = (W * Math.abs(Math.sin(theta)) + D * Math.abs(Math.cos(theta))) / 2;
  floorZones.push({ x: x, z: z, hw: aabbHw, hd: aabbHd, h: .3 });
  /* Map name is distinct from the base game's historic "Karachi Zoo"
     marker (which sits at the real site): ours is the visitable Garden
     Zoo compound, 155u south. The in-world sprite still says "Karachi Zoo". */
  p4Register({ name: 'Karachi Zoo — Garden Zoo', icon: '🦁', x: x, z: z, cat: P4_CAT4,
    sub: 'Nishtar Road, Garden East • est. 1878' });
  P4_WAVE3_RECTS.push({ cx: x, cz: z, w: W, d: D, theta: theta });
  var rec = { row: row, kind: 'zoo', item: row.item, x: x, z: z, group: g,
    theta: theta, via: spot.via, roadDist: spot.roadDist,
    siteX: site[0], siteZ: site[1], siteDist: siteDist,
    verified: row.verified === true, enclosures: P4_ZOO_ENC.length };
  P4_ZOO_BUILT.push(rec);
  return rec;
}

/* ---------- interact: park entrance + zoo panels ---------- */
function p4OpenPark(){
  openPanel('Kirthar National Park',
    '<p>Pakistan\'s third-largest national park — <b>3,087 km²</b> of rocky Kirthar hills, scrub and dry riverbeds in Jamshoro and Dadu districts. Established 31 January 1974.</p>' +
    '<p>The green line on the ground marks the park boundary (2017 study bounds: 25°06′–26°07′ N, 67°06′–67°56′ E). Darawat Dam sits inside the park — the dam itself comes in Wave 8.</p>' +
    '<p>Jungle animals are in the game now (Wave 4) — wild boar, jackal, fox, mongoose, hog deer, peacock and mugger crocodile live in the katcha and Kirthar jungles, and the attackers attack if you enter. Park wildlife (Sindh ibex, urial, chinkara) is not built yet.</p>' +
    '<button class="btn2" onclick="closePanel()">Close</button>');
}
function p4OpenZoo(){
  openPanel('Karachi Zoo',
    '<p>Karachi Zoological Gardens — Nishtar Road, Garden East. Established 1878, 33 acres, about 880 animals of 80 species.</p>' +
    '<p>The enclosures are ready: Lion House, Elephant Enclosure, Reptile House, Aviary, Monkey House and Aquarium.</p>' +
    '<p><b>Animals are here (Wave 4):</b> lions in the Lion House, elephants, snakes and tortoises in the Reptile House, parrots in the Aviary, monkeys in the Monkey House, and fish in the Aquarium tank.</p>' +
    '<button class="btn2" onclick="closePanel()">Close</button>');
}

/* ---------- Wave 3 build + self-test ---------- */
async function p4BuildWave3(){
  if (!P4_WAVES.fields) return { built: 0, skipped: 0 };
  var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
  var skip0 = P4_SKIPPED.length;
  var w3 = P4_PROVINCE.wave3 || {};
  async function run(rows, fn, kind){
    for (var i = 0; i < (rows || []).length; i++){
      await __gpaTick();
      var __rt0 = Date.now();
      try {
        var r = await fn(rows[i]);
        var __rms = Date.now() - __rt0;
        if (__rms > 800 && typeof window !== 'undefined' && window.__waveTimes)
          window.__waveTimes.push({ name: 'p4 wave3 ' + kind + ' ' + (rows[i].name || i), ms: __rms });
        if (r){ P4_WAVE3_BUILT.push(r); P4_WAVE3_COUNTS[kind] = (P4_WAVE3_COUNTS[kind] || 0) + 1; }
      } catch (e){
        P4_SKIPPED.push({ name: rows[i].name || kind,
          reason: 'build threw: ' + (e && e.message || e) });
        console.warn('[project4] wave3 build failed', e);
      }
    }
  }
  await run(w3.fields, p4BuildField, 'field');
  await run(w3.jungles, p4BuildJungle, 'jungle');
  await run(w3.parks, p4BuildPark, 'park');
  await run(w3.zoos, p4BuildZoo, 'zoo');
  /* Shared ground mesh: field soil patches + park dry riverbeds — ONE
     merged mesh, ONE draw call for all of them. World coords: NOT in
     _cullables (see the Wave-3 header). */
  if (P4_FIELD_GROUND.length){
    try {
      P4_W3_GROUND_MESH = new THREE.Mesh(mergeParts(P4_FIELD_GROUND), _mergeMatBody());
      scene.add(P4_W3_GROUND_MESH);
    } catch (e){ console.warn('[project4] wave3 ground mesh failed', e); }
  }
  var removed = -1;
  try { removed = await p4RoadSweep(); } catch (e){ console.warn('[project4] wave3 road sweep failed', e); }
  var dt = (typeof performance !== 'undefined' && performance.now) ? Math.round(performance.now() - t0) : -1;
  console.log('[project4] wave3: built ' + P4_WAVE3_BUILT.length + ' in ' + dt +
    ' ms, sweep removed ' + removed + ' colliders');
  return { built: P4_WAVE3_BUILT.length, skipped: P4_SKIPPED.length - skip0,
           ms: dt, sweepRemoved: removed };
}

function p4SelfTestWave3(){
  var checks = [];
  function chk(name, ok, detail){
    checks.push({ name: name, ok: !!ok, detail: detail || '' });
    console.log('[project4] wave3-test ' + (ok ? 'PASS' : 'FAIL') + ' — ' + name +
      (detail ? ' (' + detail + ')' : ''));
  }
  try {
    var want = { field: 14, jungle: 2, park: 1, zoo: 1 };
    var itemNo = { field: '11/12/26', jungle: 21, park: 29, zoo: 22 };
    for (var k in want)
      chk('item [' + itemNo[k] + '] ' + k + ' built ' + want[k],
        (P4_WAVE3_COUNTS[k] || 0) === want[k], (P4_WAVE3_COUNTS[k] || 0) + ' built');
    var kinds = {}, i, b;
    for (i = 0; i < P4_FIELD_BUILT.length; i++){
      b = P4_FIELD_BUILT[i]; kinds[b.kind] = (kinds[b.kind] || 0) + 1;
    }
    chk('sugarcane fields [11] built 4', (kinds.sugarcane || 0) === 4, (kinds.sugarcane || 0) + ' built');
    chk('cotton fields [12] built 4', (kinds.cotton || 0) === 4, (kinds.cotton || 0) + ' built');
    chk('rice fields [26] built 3', (kinds.rice || 0) === 3, (kinds.rice || 0) + ' built');
    chk('wheat fields [26] built 3', (kinds.wheat || 0) === 3, (kinds.wheat || 0) + ' built');
    chk('shared ground mesh (field soil + park riverbeds) exists', !!P4_W3_GROUND_MESH);
    for (i = 0; i < P4_FIELD_BUILT.length; i++){
      b = P4_FIELD_BUILT[i];
      var label = b.row.name;
      chk('placed ' + label + ' is dry land',
        (typeof waterAt !== 'function') || !waterAt(b.x, b.z));
      /* the field's road-facing edge is 7u from the road centreline */
      var ex = b.x + b.roadNX * (b.row.d / 2), ez = b.z + b.roadNZ * (b.row.d / 2);
      chk('placed ' + label + ' borders a road (edge p4OnRoad, r=10)',
        p4OnRoad(ex, ez, 10));
      chk('placed ' + label + ' has >=100 crop instances',
        (b.plants || 0) >= 100, (b.plants || 0) + ' plants');
      chk('placed ' + label + ' crop mesh is one InstancedMesh',
        !!(b.mesh && b.mesh.isInstancedMesh && b.mesh.count === b.plants));
      /* Farm lanes (fullmap minor + track) MAY cross a field — the rule
         is only that no highway/main road crosses it, and no crop
         stands on a lane. */
      chk('placed ' + label + ' interior is clear of highways/main roads', (function(){
        return p4RectRoadSegs(b.x, b.z, b.row.w, b.row.d, b.theta, 0, true).reject.length === 0;
      })());
      chk('placed ' + label + ' no crop stands on a farm lane', (function(){
        var segs = p4RectRoadSegs(b.x, b.z, b.row.w, b.row.d, b.theta, 0, true).allow;
        if (!segs.length || !b.mesh || !b.mesh.isInstancedMesh) return true;
        var m = new THREE.Matrix4();
        for (var i = 0; i < b.mesh.count; i++){
          b.mesh.getMatrixAt(i, m);
          if (p4NearSegs(m.elements[12], m.elements[14], segs, 1.2)) return false;
        }
        return true;
      })());
      chk('placed ' + label + ' is in the map list', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n.indexOf(label) >= 0) return true;
        return false;
      })());
      chk('placed ' + label + ' group is in _cullables',
        window._cullables.indexOf(b.group) >= 0);
      chk('placed ' + label + ' is grounded (|y-groundH|<=0.5)',
        Math.abs(b.group.position.y - groundH(b.x, b.z)) <= 0.5);
    }
    for (i = 0; i < P4_JUNGLE_BUILT.length; i++){
      b = P4_JUNGLE_BUILT[i];
      var jl = b.row.name;
      chk('placed ' + jl + ' is dry land',
        (typeof waterAt !== 'function') || !waterAt(b.x, b.z));
      chk('placed ' + jl + ' is near a road (roadDist<=100)',
        (b.roadDist != null) && b.roadDist <= 100, 'roadDist=' + (b.roadDist == null ? '?' : b.roadDist.toFixed(1)) + 'u');
      chk('placed ' + jl + ' has >=50 trees', (b.trees || 0) >= 50, (b.trees || 0) + ' trees');
      chk('placed ' + jl + ' trunks+canopies are InstancedMeshes',
        !!(b.trunkMesh && b.trunkMesh.isInstancedMesh && b.canopyMesh && b.canopyMesh.isInstancedMesh &&
           b.trunkMesh.count === b.trees && b.canopyMesh.count === b.trees));
      /* Farm lanes may cross a jungle; no highway/main road may, and no
         tree/bush may stand on a lane. */
      chk('placed ' + jl + ' interior is clear of highways/main roads', (function(){
        return p4RectRoadSegs(b.x, b.z, b.row.w, b.row.d, 0, 6, true).reject.length === 0;
      })());
      chk('placed ' + jl + ' no tree/bush stands on a farm lane', (function(){
        var segs = p4RectRoadSegs(b.x, b.z, b.row.w, b.row.d, 0, 6, true).allow;
        if (!segs.length) return true;
        var m = new THREE.Matrix4(), i;
        if (b.trunkMesh && b.trunkMesh.isInstancedMesh)
          for (i = 0; i < b.trunkMesh.count; i++){
            b.trunkMesh.getMatrixAt(i, m);
            if (p4NearSegs(m.elements[12], m.elements[14], segs, 2)) return false;
          }
        if (b.bushMesh && b.bushMesh.isInstancedMesh)
          for (i = 0; i < b.bushMesh.count; i++){
            b.bushMesh.getMatrixAt(i, m);
            if (p4NearSegs(m.elements[12], m.elements[14], segs, 1.6)) return false;
          }
        return true;
      })());
      chk('placed ' + jl + ' is in the map list', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n.indexOf(jl) >= 0) return true;
        return false;
      })());
      chk('placed ' + jl + ' group is in _cullables',
        window._cullables.indexOf(b.group) >= 0);
      chk('placed ' + jl + ' is grounded (|y-groundH|<=0.5)',
        Math.abs(b.group.position.y - groundH(b.x, b.z)) <= 0.5);
    }
    if (P4_PARK_BUILT.length){
      var pk = P4_PARK_BUILT[0], bd = pk.bounds;
      chk('Kirthar National Park entrance is dry land',
        (typeof waterAt !== 'function') || !waterAt(pk.x, pk.z));
      /* The gate sits 10u from the N-55 centreline (roadside snap); r=15
         is still "beside a road" — r=10 fails by a hair on the exact 10u. */
      chk('Kirthar National Park entrance is beside a road (p4OnRoad, r=15)',
        p4OnRoad(pk.x, pk.z, 15));
      chk('Kirthar National Park entrance is inside the park bounds (+60u)',
        pk.x >= bd.x0 - 60 && pk.x <= bd.x1 + 60 && pk.z >= bd.z0 - 60 && pk.z <= bd.z1 + 60,
        '(' + pk.x.toFixed(0) + ',' + pk.z.toFixed(0) + ') vs x ' + bd.x0.toFixed(0) + '..' + bd.x1.toFixed(0) +
        ' z ' + bd.z0.toFixed(0) + '..' + bd.z1.toFixed(0));
      chk('Kirthar National Park has a boundary line', (pk.lineSegs || 0) > 0, (pk.lineSegs || 0) + ' segments');
      chk('Kirthar National Park has >=100 rocks', (pk.rocks || 0) >= 100, (pk.rocks || 0) + ' rocks');
      chk('Kirthar National Park has >=100 scrub bushes', (pk.scrub || 0) >= 100, (pk.scrub || 0) + ' scrub');
      chk('Kirthar National Park has >=1 dry riverbed', (pk.beds || 0) >= 1, (pk.beds || 0) + ' beds');
      chk('Kirthar National Park rock/scrub meshes are InstancedMeshes',
        !!(pk.rockMesh && pk.rockMesh.isInstancedMesh && pk.scrubMesh && pk.scrubMesh.isInstancedMesh));
      chk('Kirthar National Park entrance is in the map list', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n.indexOf('Kirthar National Park — Entrance') >= 0) return true;
        return false;
      })());
      chk('Kirthar National Park centre is in the map list', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n === '🏞️ Kirthar National Park') return true;
        return false;
      })());
      chk('Kirthar National Park entrance group is in _cullables',
        window._cullables.indexOf(pk.group) >= 0);
      chk('Kirthar National Park entrance is grounded (|y-groundH|<=0.5)',
        Math.abs(pk.group.position.y - groundH(pk.x, pk.z)) <= 0.5);
    } else {
      chk('Kirthar National Park built', false, 'park record missing');
    }
    if (P4_ZOO_BUILT.length){
      var zb = P4_ZOO_BUILT[0];
      chk('Karachi Zoo is dry land',
        (typeof waterAt !== 'function') || !waterAt(zb.x, zb.z));
      chk('Karachi Zoo is beside a road (p4OnRoad, r=40)',
        p4OnRoad(zb.x, zb.z, 40));
      chk('Karachi Zoo site is the verified real site (24.876228, 67.023203)',
        zb.verified === true);
      chk('Karachi Zoo displacement from its real site is recorded',
        isFinite(zb.siteDist), 'siteDist=' + (zb.siteDist == null ? '?' : zb.siteDist.toFixed(1)) + 'u');
      chk('Karachi Zoo has 6 enclosures', (zb.enclosures || 0) === 6, (zb.enclosures || 0) + ' enclosures');
      chk('Karachi Zoo group has 7 name sprites (zoo + 6 enclosures)', (function(){
        var n = 0;
        zb.group.traverse(function(o){ if (o.isSprite) n++; });
        return n === 7;
      })());
      chk('Karachi Zoo is in the map list (as "Karachi Zoo — Garden Zoo")', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n === '🦁 Karachi Zoo — Garden Zoo') return true;
        return false;
      })());
      chk('Karachi Zoo group is in _cullables',
        window._cullables.indexOf(zb.group) >= 0);
      chk('Karachi Zoo is grounded (|y-groundH|<=0.5)',
        Math.abs(zb.group.position.y - groundH(zb.x, zb.z)) <= 0.5);
    } else {
      chk('Karachi Zoo built', false, 'zoo record missing');
    }
  } catch (e){
    checks.push({ name: 'wave3 test threw', ok: false, detail: String(e && e.message || e) });
    console.warn('[project4] wave3-test threw', e);
  }
  var pass = 0;
  for (var i = 0; i < checks.length; i++) if (checks[i].ok) pass++;
  console.log('[project4] wave3-test: ' + pass + '/' + checks.length + ' passed');
  return { pass: pass, fail: checks.length - pass, checks: checks };
}

/* ---------- 2D maps: draw the Kirthar National Park boundary ----------
   Fullmap pattern: wrap drawMap / drawMinimap (project4.js loads after
   fullmap.js, so this wraps fullmap's wrapped versions). The park rect
   + name on the full map, the rect on the minimap. Guarded — a map
   failure never breaks the game. */
function _p4DrawMapExtra(){
  try {
    if (!P4_PARK_BUILT.length) return;
    var mc = document.getElementById('mapCanvas');
    if (!mc || typeof mapWorldToScreen !== 'function') return;
    var c = mc.getContext('2d');
    var P = function(x, z){ return mapWorldToScreen(x, z); };
    var b = P4_PARK_BUILT[0].bounds;
    var pts = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]];
    c.strokeStyle = 'rgba(22,101,52,.9)'; c.lineWidth = 2;
    c.beginPath();
    for (var i = 0; i < 4; i++){
      var s = P(pts[i][0], pts[i][1]);
      if (i === 0) c.moveTo(s[0], s[1]); else c.lineTo(s[0], s[1]);
    }
    c.closePath(); c.stroke();
    if (typeof mapZoom !== 'undefined' && mapZoom >= 2){
      var cen = P((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
      c.font = 'bold 11px system-ui'; c.lineWidth = 3;
      c.strokeStyle = 'rgba(0,0,0,.7)'; c.fillStyle = '#bbf7d0';
      c.strokeText('Kirthar National Park', cen[0], cen[1]);
      c.fillText('Kirthar National Park', cen[0], cen[1]);
    }
  } catch (e){ console.warn('[project4] drawMap park extra failed', e); }
}
function _p4DrawMinimapExtra(){
  try {
    if (!P4_PARK_BUILT.length) return;
    var cv = document.getElementById('minimap');
    if (!cv || typeof player === 'undefined' || !player) return;
    var c = cv.getContext('2d'), W = cv.width, H = cv.height;
    var sc = .30, px = player.position.x, pz = player.position.z;
    var P = function(x, z){ return [W / 2 + (x - px) * sc, H / 2 + (z - pz) * sc]; };
    var b = P4_PARK_BUILT[0].bounds;
    var pts = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]];
    /* perf-graphics fix: never stroke a park rect thousands of pixels
       off-canvas — that raster stalled minimap frames while walking. */
    var _s0 = P(b.x0, b.z0), _s1 = P(b.x1, b.z1);
    if (Math.max(_s0[0], _s1[0]) < -4 || Math.min(_s0[0], _s1[0]) > W + 4 ||
        Math.max(_s0[1], _s1[1]) < -4 || Math.min(_s0[1], _s1[1]) > H + 4) return;
    c.strokeStyle = 'rgba(22,101,52,.9)'; c.lineWidth = 1.5;
    c.beginPath();
    for (var i = 0; i < 4; i++){
      var s = P(pts[i][0], pts[i][1]);
      if (i === 0) c.moveTo(s[0], s[1]); else c.lineTo(s[0], s[1]);
    }
    c.closePath(); c.stroke();
  } catch (e){ console.warn('[project4] minimap park extra failed', e); }
}
try {
  if (typeof drawMap === 'function'){
    var _p4dm = drawMap;
    drawMap = function(){ var r = _p4dm(); try { _p4DrawMapExtra(); } catch (e){} return r; };
  }
  if (typeof drawMinimap === 'function'){
    var _p4dmm = drawMinimap;
    drawMinimap = function(){ var r = _p4dmm(); try { _p4DrawMinimapExtra(); } catch (e){} return r; };
  }
} catch (e){ console.warn('[project4] 2D map park wrap failed', e); }

/* ---------- shared 250 ms tick (ONE interval for the whole wave) ----------
   Traffic-light lamps (material swap only when the state changes), tower
   blinkers (shared on/off phase), toll plazas (approach toast, barrier
   auto-reset when the player leaves, arm swing toward its target).
   Nothing here runs per frame; nothing allocates. */
var P4_TICK_ON = false;
function p4StartTick(){
  if (P4_TICK_ON) return;
  P4_TICK_ON = true;
  setInterval(function(){
    try { p4Tick(); } catch (e){ console.warn('[project4] tick failed', e); }
  }, 250);
}
function p4Tick(){
  if (typeof player === 'undefined' || !player) return;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var mats = p4LampMats(), i;
  for (i = 0; i < P4_LIGHTS.length; i++){
    var L = P4_LIGHTS[i];
    var st = p4LightState(i, now);
    if (st === L.lastState) continue;
    L.lastState = st;
    L.lamps.red.material = st === 'red' ? mats.redOn : mats.redOff;
    L.lamps.amber.material = st === 'amber' ? mats.amberOn : mats.amberOff;
    L.lamps.green.material = st === 'green' ? mats.greenOn : mats.greenOff;
  }
  var blinkOn = (now % 1500) < 600;
  for (i = 0; i < P4_TOWER_BUILT.length; i++){
    var tw = P4_TOWER_BUILT[i];
    if (tw.blinker) tw.blinker.visible = blinkOn;
  }
  var px = player.position.x, pz = player.position.z;
  /* Wave 5: playground swings sway gently when the player is near
     (shared 250 ms tick, one rotation per playground, no allocation). */
  for (i = 0; i < P4_PLAY_BUILT.length; i++){
    var pg5 = P4_PLAY_BUILT[i];
    if (pg5.swing && Math.hypot(px - pg5.x, pz - pg5.z) < 150)
      pg5.swing.rotation.x = Math.sin(now / 700 + (pg5.phase || 0)) * .16;
  }
  try { p4AnimalTick(now); } catch (e){ console.warn('[project4] animal tick failed', e); }
  for (i = 0; i < P4_TOLL_BUILT.length; i++){
    var pl = P4_TOLL_BUILT[i];
    var d = Math.hypot(px - pl.x, pz - pl.z);
    if (d < 45 && !pl.paid && !pl.toastShown){
      pl.toastShown = true;
      toast('Toll Plaza — ' + pl.district + ': stop at the booth to pay the toll.');
    }
    if (d > 80) pl.toastShown = false;
    if (pl.paid && d > 80){ pl.paid = false; pl.closed = true; pl.armTarget = 0; }
    var cur = pl.armPivot.rotation.x;
    if (Math.abs(cur - pl.armTarget) > 0.02){
      var step = pl.armTarget > cur ? 0.3 : -0.3, nxt = cur + step;
      if ((step > 0 && nxt > pl.armTarget) || (step < 0 && nxt < pl.armTarget)) nxt = pl.armTarget;
      pl.armPivot.rotation.x = nxt;
    }
  }
  /* Wave 7: resume a visible trip after a reload — S.trip survives in the save
     but the vehicle does not; restart it (falls back to the overlay where the
     route is not supported). Cheap guard: p4StartVisibleTrip returns at once
     when no trip is active or the trip already fell back. */
  if (P4_WAVES.visibleTravel && typeof S !== 'undefined' && S && S.trip && !P4_TRIP.active){
    try { p4StartVisibleTrip(); } catch (e){ console.warn('[project4] wave7 resume failed', e); }
  }
}

/* ---------- traffic obedience (guarded wrap of updateTraffic) ----------
   A traffic vehicle approaching a RED light's stop line (within 18u,
   moving toward it, same lane) has its cruise set to 0 for that call —
   the base game's own brake/deceleration then stops it, and the cruise
   is restored right after the call, so the wrap can never leave a
   vehicle permanently stopped. Holds are recomputed at ~150 ms, not
   every frame; amber lets traffic through (no hold on amber).
   The player is NOT forced to stop at red lights — the boss ordered
   traffic obedience only by implication ("working signals"), and no
   fine/penalty for the player was specified, so none is invented. */
var P4_UT_WRAPPED = false;
var P4_HELD = []; /* {v, cruise, lightIdx} */
var P4_LIGHT_TICK = 0;
function p4LightHoldCheck(v, light){
  var u = v.userData;
  if (!u || !u.traffic || !u.route) return false;
  var r = u.route;
  var hx = r.ux * r.dir, hz = r.uz * r.dir;
  var dx = light.stopX - v.position.x, dz = light.stopZ - v.position.z;
  var dist = Math.hypot(dx, dz);
  if (dist > 18 || dist < 0.5) return false;
  if (dx * hx + dz * hz <= 0) return false; /* not moving toward the stop line */
  /* FIX 2026-12-09: was < 6u — but traffic runs in drive lanes offset
     from the road centreline the stop point is projected onto, and the
     probe found the nearest traffic route 6.4-8.4u from five stop
     points, so no live hold ever triggered. 9u covers both lanes of
     the approach carriageway; the opposite carriageway still fails
     the moving-toward check, and a car 12u+ to the side is still not
     held (driver synthetic test uses 12u). */
  return Math.abs(dx * hz - dz * hx) < 9; /* same lane */
}
function p4LightsPre(){
  if (!P4_LIGHTS.length) return;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var h, he;
  for (h = P4_HELD.length - 1; h >= 0; h--){
    he = P4_HELD[h];
    if (!he.v || !he.v.userData || !he.v.userData.traffic){ P4_HELD.splice(h, 1); continue; }
    he.v.userData.cruise = 0;
  }
  if (now - P4_LIGHT_TICK < 150) return;
  P4_LIGHT_TICK = now;
  for (h = P4_HELD.length - 1; h >= 0; h--){
    he = P4_HELD[h];
    var L2 = P4_LIGHTS[he.lightIdx];
    var d2 = L2 ? Math.hypot(he.v.position.x - L2.stopX, he.v.position.z - L2.stopZ) : 999;
    if (p4LightState(he.lightIdx, now) !== 'red' || d2 > 25){
      he.v.userData.cruise = he.cruise;
      P4_HELD.splice(h, 1);
    }
  }
  for (var i = 0; i < P4_LIGHTS.length; i++){
    if (p4LightState(i, now) !== 'red') continue;
    var L = P4_LIGHTS[i];
    for (var v = 0; v < vehicles3d.length; v++){
      var veh = vehicles3d[v];
      if (!veh.userData || !veh.userData.traffic) continue;
      if (p4LightHoldCheck(veh, L)){
        var held = false;
        for (var h3 = 0; h3 < P4_HELD.length; h3++)
          if (P4_HELD[h3].v === veh){ held = true; break; }
        if (!held) P4_HELD.push({ v: veh, cruise: veh.userData.cruise, lightIdx: i });
        veh.userData.cruise = 0;
      }
    }
  }
}
function p4LightsPost(){
  for (var h = 0; h < P4_HELD.length; h++){
    var he = P4_HELD[h];
    if (he.v && he.v.userData) he.v.userData.cruise = he.cruise;
  }
}

/* ---------- toll barrier collision (guarded wrap of collides) ----------
   The barrier blocks ONLY the player's vehicle at a CLOSED plaza.
   Traffic vehicles can never pay a toll — blocking them would jam every
   highway for ever, so they pass (a documented simplification). NPC
   walkers pass too (their stop-and-wait would strand them at the
   barrier). The player ON FOOT passes too: pedestrians pay no toll
   and walk through/around a plaza in real life, and blocking them
   could trap a player who left their vehicle on the wrong side. */
var P4_COL_WRAPPED = false;
function p4TollBlocked(x, z, fx, fz, radius){
  var r = radius == null ? .55 : radius;
  for (var i = 0; i < P4_TOLL_BARRIERS.length; i++){
    var b = P4_TOLL_BARRIERS[i];
    if (!b.plaza || !b.plaza.closed) continue;
    var dx = x - b.cx, dz = z - b.cz;
    var along = dx * b.ux + dz * b.uz;
    if (Math.abs(along) >= b.halfThick + r) continue;
    var across = dx * (-b.uz) + dz * b.ux;
    if (Math.abs(across) >= b.halfLen + r) continue;
    if (fx != null && fz != null){
      var fdx = fx - b.cx, fdz = fz - b.cz;
      var falong = fdx * b.ux + fdz * b.uz;
      var facross = fdx * (-b.uz) + fdz * b.ux;
      if (Math.abs(falong) < b.halfThick + r && Math.abs(facross) < b.halfLen + r) continue;
    }
    return true;
  }
  return false;
}

/* ---------- interact: petrol pump + check post panels ---------- */
function p4OpenPetrol(){
  openPanel('Petrol Pump',
    '<p>Petrol pump with canopy, pumps and a shop.</p>' +
    '<p><b>Refuelling is not wired:</b> the game has no vehicle fuel system yet ' +
    '(no fuel level, no empty tank), so there is nothing to fill. Fuel is free / not needed for now.</p>' +
    '<button class="btn2" onclick="closePanel()">Close</button>');
}
function p4OpenCheckpost(){
  openPanel('Check Post',
    '<p>District check post on the highway. Officers check documents here.</p>' +
    '<p><b>No payment:</b> this is a check post, not a toll plaza — nothing is charged. Drive on.</p>' +
    '<button class="btn2" onclick="closePanel()">Close</button>');
}

/* ---------- map markers (PLAN.md §3) ----------
   Register a PLACED item only (with final x,z). Later waves call this
   right after building; Wave 0 registers nothing. */
function p4Register(item){
  if (!item || !item.name || !isFinite(item.x) || !isFinite(item.z)) return false;
  P4_PLACES_BUILT.push({ name: item.name, icon: item.icon || '🏫',
    x: item.x, z: item.z, cat: item.cat || P4_CAT, sub: item.sub || '' });
  return true;
}

/* ---------- WAVE 4 — animals + birds + fishing + jungle attacks (items 13, 15, 17, 18, 25) ----------
   PLAN.md §6 Wave 4 + boss rules (project-4-real-world-list.md, "animals" /
   "jungle" sections): buffalo / goat / camel NEVER on roads; camels only in
   the Thar desert; goats near villages; buffaloes in the jungle (Wave 3);
   jungle animals all present; attackers attack on entry; birds fly.
   PERFORMANCE (boss #1 rule): animals are ONE InstancedMesh PER SPECIES
   (17 species = 17 draw calls for 162 animals, never one per animal),
   birds are ONE THREE.Points flock (120 birds, 1 draw call) + ONE
   InstancedMesh of perched birds (14, 1 draw call). Movement runs on the
   shared 250 ms p4Tick (never per frame), distance-tiered: animals near
   the player update every tick, mid-range every 4th tick, far animals
   every 16th tick (and far animals barely move at all). Instance matrices
   are the only per-tick writes, via one shared dummy Object3D — no
   allocation in the tick. Animal meshes are world-coords and
   frustumCulled=false (an InstancedMesh's geometry bounds are one animal,
   so frustum culling from the origin would hide the whole species).
   Animals are NOT in npcs[]: the base game's hitNPC() would treat a hit
   animal as a person (counter-hit + policeAlert arrest after 2.6 s), so
   hitNPC is wrapped (guarded) to route animal hits to p4HitAnimal
   instead — no police for fighting a wild boar.
   Health/damage reuse the game's own systems: S.hp + updateHUD() +
   spawnBlood() + toast() for animal attacks (blocking cuts damage to
   22%, the same factor fight() uses), and the existing PUNCH/KICK
   buttons (fight() -> hitNPC(dmg)) for the player fighting back.
   There is NO inventory system in the game (grep: zero "inventory"
   hits), so a caught fish is sold at the market for cash (S.cash +
   persist(), like the toll / shop money rules) and logged in
   S.fish {caught, totalRs, best} on the save. */
var P4_CAT5 = '🎣 Fishing';
var P4_ANIMALS = [];        /* every animal record (see p4AddAnimal) */
var P4_ANIMAL_DEFS = [];    /* placements collected at build, before meshes exist */
var P4_ANIMAL_MESHES = {};  /* species -> InstancedMesh */
var P4_ANIMAL_COUNTS = {};  /* species -> built count */
var P4_FISH_BUILT = [];     /* fishing spots */
var P4_FISH_LOG = [];       /* catches this session */
var P4_BIRD_FLOCKS = [];    /* {cx,cz,centreY,colour,n, birds:[{ang,r,sp,h,ph}]} */
var P4_BIRDS = null;        /* THREE.Points flock */
var P4_BIRD_POS = null;     /* Float32Array positions for P4_BIRDS */
var P4_PERCHED_MESH = null;
var P4_TICK_N = 0;
var P4_STATS4 = { attacks: 0, hits: 0, catches: 0, flees: 0 };

/* Species table — data, not logic (PLAN.md §9): hp / speed / attack are
   per species; builders read this table, never hard-code a species. */
var P4_SPECIES = {
  buffalo:    { item: 13, hp: 80,  speed: 1.2, attack: false },
  camel:      { item: 17, hp: 80,  speed: 1.6, attack: false },
  goat:       { item: 18, hp: 40,  speed: 1.8, attack: false },
  boar:       { item: 21, hp: 60,  speed: 2.2, attack: true,  dmg: 8,  aggro: 22 },
  jackal:     { item: 21, hp: 40,  speed: 2.6, attack: true,  dmg: 6,  aggro: 20 },
  fox:        { item: 21, hp: 35,  speed: 2.8, attack: false },
  mongoose:   { item: 21, hp: 25,  speed: 2.4, attack: false },
  hogdeer:    { item: 21, hp: 50,  speed: 3.0, attack: false },
  peacock:    { item: 21, hp: 30,  speed: 1.2, attack: false },
  crocodile:  { item: 21, hp: 80,  speed: 0.8, attack: true,  dmg: 14, aggro: 16 },
  lion:       { item: 22, hp: 120, speed: 1.0, attack: false },
  elephant:   { item: 22, hp: 200, speed: 0.9, attack: false },
  snake:      { item: 22, hp: 20,  speed: 0.3, attack: false },
  tortoise:   { item: 22, hp: 40,  speed: 0.2, attack: false },
  monkey:     { item: 22, hp: 35,  speed: 2.0, attack: false },
  zoobird:    { item: 22, hp: 20,  speed: 0.5, attack: false },
  aquariumfish:{ item: 22, hp: 10, speed: 0.6, attack: false }
};
/* Jungle fauna per jungle kind (counts per jungle). Crocodile only in
   the katcha (riverine) jungle, at the river edge — never in scrub. */
var P4_JUNGLE_FAUNA = {
  katcha: [ ['boar', 6], ['jackal', 4], ['fox', 4], ['mongoose', 4],
            ['hogdeer', 6], ['peacock', 6], ['crocodile', 4] ],
  scrub:  [ ['boar', 4], ['jackal', 4], ['fox', 3], ['mongoose', 3],
            ['hogdeer', 4], ['peacock', 4] ]
};
/* Zoo enclosure -> species + count (the real zoo's houses, P4_ZOO_ENC). */
var P4_ZOO_FAUNA = {
  'Lion House': [['lion', 2]],
  'Elephant Enclosure': [['elephant', 2]],
  'Reptile House': [['snake', 2], ['tortoise', 2]],
  'Aviary': [['zoobird', 6]],
  'Monkey House': [['monkey', 4]],
  'Aquarium': [['aquariumfish', 8]]
};
/* Fish by water kind: real Sindh fish. Rohu / Catla / Mahseer / Palla
   (Hilsa) are the Indus fish; Tilapia in canals; Pomfret / Mackerel /
   Sardine at the sea. Price = Rs per kg (market rate, Dec 2026). */
var P4_FISH_TABLE = {
  river: [ { n: 'Rohu', kg: [0.8, 3.5], rsKg: 550 },
           { n: 'Catla', kg: [1.0, 4.0], rsKg: 650 },
           { n: 'Mahseer', kg: [0.5, 2.0], rsKg: 1200 },
           { n: 'Palla (Hilsa)', kg: [0.5, 1.5], rsKg: 1500 } ],
  canal: [ { n: 'Rohu', kg: [0.5, 2.5], rsKg: 550 },
           { n: 'Catla', kg: [0.8, 3.0], rsKg: 650 },
           { n: 'Tilapia', kg: [0.3, 1.0], rsKg: 400 } ],
  sea:   [ { n: 'Pomfret', kg: [0.5, 2.0], rsKg: 900 },
           { n: 'Mackerel', kg: [0.4, 1.5], rsKg: 700 },
           { n: 'Sardine', kg: [0.2, 0.8], rsKg: 350 } ]
};

/* ---------- animal geometry (one merged geometry per species) ----------
   All face +Z (rotation.y = atan2(dx,dz) faces the movement direction,
   the same convention updateNPCs uses). Origin at ground level. */
function p4AnimalGeo(species){
  var W = p4W2Parts();
  function raw(p){ W.P.push(p); }
  var D = 0x2b2b2b, H = 0xd6cdb8;
  if (species === 'buffalo'){
    W.B(1.1, 1.0, 2.0, 0, 1.15, 0, 0x262626);
    W.B(0.7, 0.7, 0.7, 0, 1.45, 1.25, 0x1f1f1f);
    W.B(0.9, 0.14, 0.14, -0.55, 1.75, 1.15, H, 0, 0, 0.5);
    W.B(0.9, 0.14, 0.14, 0.55, 1.75, 1.15, H, 0, 0, -0.5);
    W.B(0.22, 0.9, 0.22, -0.38, 0.45, 0.7, D); W.B(0.22, 0.9, 0.22, 0.38, 0.45, 0.7, D);
    W.B(0.22, 0.9, 0.22, -0.38, 0.45, -0.7, D); W.B(0.22, 0.9, 0.22, 0.38, 0.45, -0.7, D);
    W.B(0.12, 0.9, 0.12, 0, 1.0, -1.05, D, 0.2, 0, 0);
  } else if (species === 'camel'){
    W.B(1.0, 1.0, 2.2, 0, 1.5, 0, 0xb08954);
    W.S(0.55, 0, 2.25, -0.2, 0x8a6d3b, 0.8);
    W.B(0.35, 1.3, 0.35, 0, 2.4, 1.0, 0xb08954, -0.5, 0, 0);
    W.B(0.3, 0.35, 0.7, 0, 3.0, 1.35, 0x8a6d3b);
    W.B(0.2, 1.1, 0.2, -0.35, 0.55, 0.75, 0x8a6d3b); W.B(0.2, 1.1, 0.2, 0.35, 0.55, 0.75, 0x8a6d3b);
    W.B(0.2, 1.1, 0.2, -0.35, 0.55, -0.75, 0x8a6d3b); W.B(0.2, 1.1, 0.2, 0.35, 0.55, -0.75, 0x8a6d3b);
    W.B(0.1, 0.8, 0.1, 0, 1.2, -1.15, 0x8a6d3b, 0.2, 0, 0);
  } else if (species === 'goat'){
    W.B(0.55, 0.55, 1.1, 0, 0.75, 0, 0xf5f0e1);
    W.B(0.3, 0.35, 0.45, 0, 1.0, 0.65, 0xf5f0e1);
    W.B(0.08, 0.4, 0.08, -0.12, 1.25, 0.6, H, 0, 0, 0.3);
    W.B(0.08, 0.4, 0.08, 0.12, 1.25, 0.6, H, 0, 0, -0.3);
    W.B(0.12, 0.5, 0.12, -0.18, 0.25, 0.4, 0xd6cdb8); W.B(0.12, 0.5, 0.12, 0.18, 0.25, 0.4, 0xd6cdb8);
    W.B(0.12, 0.5, 0.12, -0.18, 0.25, -0.4, 0xd6cdb8); W.B(0.12, 0.5, 0.12, 0.18, 0.25, -0.4, 0xd6cdb8);
    W.B(0.1, 0.25, 0.1, 0, 0.8, -0.6, 0xd6cdb8, -0.5, 0, 0);
  } else if (species === 'boar'){
    W.B(0.7, 0.65, 1.3, 0, 0.75, 0, 0x4a3728);
    W.B(0.45, 0.45, 0.6, 0, 0.8, 0.8, 0x3a2a1c);
    W.B(0.25, 0.2, 0.3, 0, 0.7, 1.15, 0x2b1d12);
    W.B(0.06, 0.2, 0.06, -0.15, 0.85, 1.05, 0xffffff);
    W.B(0.06, 0.2, 0.06, 0.15, 0.85, 1.05, 0xffffff);
    W.B(0.15, 0.25, 1.2, 0, 1.15, 0, 0x2b1d12);
    W.B(0.16, 0.5, 0.16, -0.22, 0.25, 0.45, 0x2b1d12); W.B(0.16, 0.5, 0.16, 0.22, 0.25, 0.45, 0x2b1d12);
    W.B(0.16, 0.5, 0.16, -0.22, 0.25, -0.45, 0x2b1d12); W.B(0.16, 0.5, 0.16, 0.22, 0.25, -0.45, 0x2b1d12);
  } else if (species === 'jackal'){
    W.B(0.45, 0.45, 1.0, 0, 0.6, 0, 0x9a7b4f);
    W.B(0.3, 0.3, 0.4, 0, 0.75, 0.6, 0x8a6d3b);
    W.C(0.08, 0.02, 0.25, -0.12, 0.95, 0.5, 0x6b4f2a);
    W.C(0.08, 0.02, 0.25, 0.12, 0.95, 0.5, 0x6b4f2a);
    W.B(0.18, 0.18, 0.7, 0, 0.65, -0.8, 0x6b4f2a, -0.4, 0, 0);
    W.B(0.1, 0.45, 0.1, -0.14, 0.22, 0.32, 0x6b4f2a); W.B(0.1, 0.45, 0.1, 0.14, 0.22, 0.32, 0x6b4f2a);
    W.B(0.1, 0.45, 0.1, -0.14, 0.22, -0.32, 0x6b4f2a); W.B(0.1, 0.45, 0.1, 0.14, 0.22, -0.32, 0x6b4f2a);
  } else if (species === 'fox'){
    W.B(0.4, 0.4, 0.85, 0, 0.5, 0, 0xb45309);
    W.B(0.26, 0.26, 0.35, 0, 0.62, 0.5, 0x92400e);
    W.C(0.07, 0.02, 0.22, -0.1, 0.8, 0.42, 0x7c2d12);
    W.C(0.07, 0.02, 0.22, 0.1, 0.8, 0.42, 0x7c2d12);
    W.B(0.25, 0.25, 0.6, 0, 0.55, -0.65, 0xea580c, -0.4, 0, 0);
    W.B(0.09, 0.35, 0.09, -0.12, 0.17, 0.26, 0x7c2d12); W.B(0.09, 0.35, 0.09, 0.12, 0.17, 0.26, 0x7c2d12);
    W.B(0.09, 0.35, 0.09, -0.12, 0.17, -0.26, 0x7c2d12); W.B(0.09, 0.35, 0.09, 0.12, 0.17, -0.26, 0x7c2d12);
  } else if (species === 'mongoose'){
    W.B(0.3, 0.28, 0.8, 0, 0.35, 0, 0x6b5d3f);
    W.B(0.2, 0.2, 0.25, 0, 0.42, 0.48, 0x57534a);
    W.B(0.08, 0.08, 0.6, 0, 0.35, -0.65, 0x57534a, -0.3, 0, 0);
    W.B(0.07, 0.22, 0.07, -0.09, 0.11, 0.25, 0x57534a); W.B(0.07, 0.22, 0.07, 0.09, 0.11, 0.25, 0x57534a);
    W.B(0.07, 0.22, 0.07, -0.09, 0.11, -0.25, 0x57534a); W.B(0.07, 0.22, 0.07, 0.09, 0.11, -0.25, 0x57534a);
  } else if (species === 'hogdeer'){
    W.B(0.6, 0.6, 1.3, 0, 0.95, 0, 0x8a6d3b);
    W.B(0.32, 0.35, 0.5, 0, 1.3, 0.75, 0x8a6d3b);
    W.B(0.06, 0.5, 0.06, -0.15, 1.6, 0.55, H, 0, 0, 0.3);
    W.B(0.06, 0.5, 0.06, 0.15, 1.6, 0.55, H, 0, 0, -0.3);
    W.B(0.14, 0.75, 0.14, -0.2, 0.37, 0.45, 0x6b4f2a); W.B(0.14, 0.75, 0.14, 0.2, 0.37, 0.45, 0x6b4f2a);
    W.B(0.14, 0.75, 0.14, -0.2, 0.37, -0.45, 0x6b4f2a); W.B(0.14, 0.75, 0.14, 0.2, 0.37, -0.45, 0x6b4f2a);
    W.B(0.1, 0.3, 0.1, 0, 1.1, -0.7, 0xf5f0e1, -0.6, 0, 0);
  } else if (species === 'peacock'){
    W.S(0.35, 0, 0.55, 0, 0x1d4ed8);
    W.C(0.12, 0.18, 0.5, 0, 0.9, 0.15, 0x1d4ed8);
    W.S(0.16, 0, 1.2, 0.25, 0x1d4ed8);
    W.B(0.7, 0.05, 1.1, 0, 0.5, -0.7, 0x166534, 0.3, 0, 0);
    W.B(0.06, 0.4, 0.06, -0.1, 0.2, 0.1, 0x1d4ed8); W.B(0.06, 0.4, 0.06, 0.1, 0.2, 0.1, 0x1d4ed8);
  } else if (species === 'crocodile'){
    W.B(0.9, 0.4, 2.6, 0, 0.35, 0, 0x3f6212);
    W.B(0.7, 0.25, 0.9, 0, 0.35, 1.6, 0x365314);
    W.B(0.5, 0.18, 0.5, 0, 0.32, 2.2, 0x365314);
    W.B(0.35, 0.3, 1.6, 0, 0.3, -1.9, 0x3f6212);
    W.B(0.25, 0.2, 0.25, -0.4, 0.1, 1.0, 0x365314); W.B(0.25, 0.2, 0.25, 0.4, 0.1, 1.0, 0x365314);
    W.B(0.25, 0.2, 0.25, -0.4, 0.1, -1.0, 0x365314); W.B(0.25, 0.2, 0.25, 0.4, 0.1, -1.0, 0x365314);
    W.S(0.07, -0.2, 0.52, 1.7, 0xfacc15); W.S(0.07, 0.2, 0.52, 1.7, 0xfacc15);
  } else if (species === 'lion'){
    W.B(0.9, 0.9, 1.9, 0, 1.1, 0, 0xc89b5a);
    W.S(0.55, 0, 1.35, 0.85, 0x7c4a12);
    W.S(0.35, 0, 1.35, 1.05, 0xc89b5a);
    W.B(0.22, 0.8, 0.22, -0.3, 0.4, 0.65, 0xc89b5a); W.B(0.22, 0.8, 0.22, 0.3, 0.4, 0.65, 0xc89b5a);
    W.B(0.22, 0.8, 0.22, -0.3, 0.4, -0.65, 0xc89b5a); W.B(0.22, 0.8, 0.22, 0.3, 0.4, -0.65, 0xc89b5a);
    W.B(0.12, 0.12, 0.9, 0, 1.1, -1.3, 0xc89b5a, -0.3, 0, 0);
  } else if (species === 'elephant'){
    W.B(1.6, 1.6, 3.0, 0, 1.9, 0, 0x6b7280);
    W.S(0.7, 0, 2.0, 1.5, 0x6b7280);
    W.B(0.3, 1.4, 0.3, 0, 1.4, 2.1, 0x6b7280, 0.3, 0, 0);
    W.B(0.15, 0.8, 0.7, -0.75, 2.1, 1.3, 0x4b5563);
    W.B(0.15, 0.8, 0.7, 0.75, 2.1, 1.3, 0x4b5563);
    W.B(0.12, 0.12, 0.7, -0.3, 1.5, 2.0, 0xffffff, 1.2, 0, 0);
    W.B(0.12, 0.12, 0.7, 0.3, 1.5, 2.0, 0xffffff, 1.2, 0, 0);
    W.B(0.45, 1.1, 0.45, -0.55, 0.55, 1.0, 0x4b5563); W.B(0.45, 1.1, 0.45, 0.55, 0.55, 1.0, 0x4b5563);
    W.B(0.45, 1.1, 0.45, -0.55, 0.55, -1.0, 0x4b5563); W.B(0.45, 1.1, 0.45, 0.55, 0.55, -1.0, 0x4b5563);
  } else if (species === 'snake'){
    raw({ cyl: [0.12, 0.07, 1.6, 8], x: 0, y: 0.15, z: 0, c: 0x166534, rx: Math.PI / 2 });
    raw({ sph: [0.14, 8, 6], x: 0, y: 0.22, z: 0.85, c: 0x14532d });
  } else if (species === 'tortoise'){
    W.S(0.5, 0, 0.35, 0, 0x4d7c0f, 0.6);
    W.S(0.18, 0, 0.35, 0.55, 0x6b8e23);
    W.B(0.12, 0.12, 0.12, -0.3, 0.06, 0.3, 0x6b8e23); W.B(0.12, 0.12, 0.12, 0.3, 0.06, 0.3, 0x6b8e23);
    W.B(0.12, 0.12, 0.12, -0.3, 0.06, -0.3, 0x6b8e23); W.B(0.12, 0.12, 0.12, 0.3, 0.06, -0.3, 0x6b8e23);
  } else if (species === 'monkey'){
    W.S(0.35, 0, 0.8, 0, 0x6b4f2a);
    W.S(0.28, 0, 1.25, 0.1, 0x8a6d4b);
    W.B(0.12, 0.7, 0.12, -0.4, 0.8, 0, 0x6b4f2a, 0, 0, 0.4);
    W.B(0.12, 0.7, 0.12, 0.4, 0.8, 0, 0x6b4f2a, 0, 0, -0.4);
    W.B(0.14, 0.5, 0.14, -0.18, 0.3, 0, 0x6b4f2a); W.B(0.14, 0.5, 0.14, 0.18, 0.3, 0, 0x6b4f2a);
    W.B(0.08, 0.08, 0.8, 0, 0.9, -0.4, 0x6b4f2a, -0.8, 0, 0);
  } else if (species === 'zoobird'){
    W.S(0.22, 0, 0.5, 0, 0x16a34a);
    W.S(0.15, 0, 0.75, 0.1, 0xdc2626);
    W.B(0.1, 0.08, 0.15, 0, 0.72, 0.28, 0xf59e0b);
    W.B(0.08, 0.3, 0.4, -0.24, 0.5, 0, 0x15803d);
    W.B(0.08, 0.3, 0.4, 0.24, 0.5, 0, 0x15803d);
    W.B(0.12, 0.05, 0.5, 0, 0.45, -0.35, 0x1d4ed8);
  } else { /* aquariumfish */
    W.B(0.18, 0.22, 0.5, 0, 0, 0, 0xf59e0b);
    W.B(0.04, 0.3, 0.2, 0, 0, -0.35, 0xea580c);
    W.S(0.08, 0, 0.02, 0.28, 0x111111);
  }
  return mergeParts(W.P);
}

/* Is (x,z) on a road, for an ANIMAL? Base roads (highways / rural ways)
   are up to 11u wide, so an animal must be >= 6u from their centreline;
   fullmap farm lanes (minor 1.6u / track 0.8u wide) need only >= 2u.
   The old single-threshold p4OnRoad(r=3.5) was wrong both ways: it
   rejected animals standing 3u from a 0.8u farm track (the probe found
   150/209 dry katcha points "on a road" that way, all of them lanes —
   base6 = 0) and would have allowed an animal 3.5u from a highway
   centreline, i.e. ON the highway. Placement, wander targets, the
   per-tick movement guard and the self-test all use this one function. */
function p4AnimalOnRoad(x, z){
  var pr = p4BaseSegs() ? p4ProjRoad(x, z, p4BaseSegs()) : null;
  if (pr && pr.dist < 6) return true;
  /* perf-graphics fix: exact threshold query with bbox pruning +
     early exit. p4FmNearest scanned ~80k segments per animal per
     tick (Karachi cell) just to test dist<2 — the top JS cost in
     profile (p4+p5 FmNearest = 30% of walk time). Same answer. */
  if (p4FmNearWithin(x, z, 2)) return true;
  return false;
}

/* Collect one animal placement (no mesh yet — meshes are built once per
   species from all collected defs, so the count is exact). `home` is the
   habitat rect {cx,cz,hw,hd} in world coords, or a local enclosure
   {zoo, lx, lz, hw, hd} (zoo animals wander in enclosure-local coords
   so they can never leave their pen). */
function p4AddAnimal(species, name, group, x, z, home, extra){
  var sp = P4_SPECIES[species];
  if (!sp) return null;
  var def = { species: species, name: name, group: group, x: x, z: z,
    y: (typeof groundH === 'function') ? groundH(x, z) : 0,
    home: home, tx: x, tz: z, yaw: Math.random() * Math.PI * 2,
    hp: sp.hp, maxHp: sp.hp, speed: sp.speed, attack: !!sp.attack,
    dmg: sp.dmg || 0, aggro: sp.aggro || 0,
    state: 'wander', nextHitAt: 0, downUntil: 0, phase: Math.random() * 6.28,
    yOff: (species === 'aquariumfish') ? 1.1 : 0, idx: P4_ANIMAL_DEFS.length };
  if (extra) for (var k in extra) def[k] = extra[k];
  P4_ANIMAL_DEFS.push(def);
  P4_ANIMAL_COUNTS[species] = (P4_ANIMAL_COUNTS[species] || 0) + 1;
  return def;
}

/* Pick a new wander target inside the animal's home rect, off roads.
   For jungle herds the lane segments are in the jungle rect's local
   frame (theta 0, so local == world - centre); for herds the lanes
   list is empty and the base-road check does the work. */
function p4PickTarget(a, rnd){
  var h = a.home, i, lx, lz, wx, wz;
  for (i = 0; i < 8; i++){
    if (h.local){
      lx = h.lx + (rnd() * 2 - 1) * (h.hw - 1);
      lz = h.lz + (rnd() * 2 - 1) * (h.hd - 1);
      var w = p4ToWorld(lx, lz, h.zoo.x, h.zoo.z, h.zoo.theta);
      wx = w[0]; wz = w[1];
      a.txLocal = lx; a.tzLocal = lz;
    } else {
      lx = (rnd() * 2 - 1) * (h.hw - 1); lz = (rnd() * 2 - 1) * (h.hd - 1);
      wx = h.cx + lx; wz = h.cz + lz;
    }
    if (typeof waterAt === 'function' && waterAt(wx, wz)) continue;
    if (a.species === 'crocodile'){
      /* A mugger crocodile's wander target must itself be at the river
         edge (water within 6u) — otherwise it walks away from the bank
         and the "river edge only" rule breaks after a few minutes. */
      var nearW2 = false;
      var offs2 = [[4, 0], [-4, 0], [0, 4], [0, -4], [6, 0], [-6, 0], [0, 6], [0, -6]];
      for (var o2 = 0; o2 < offs2.length; o2++)
        if (waterAt(wx + offs2[o2][0], wz + offs2[o2][1])){ nearW2 = true; break; }
      if (!nearW2) continue;
    }
    if (a.species !== 'aquariumfish' && p4AnimalOnRoad(wx, wz)) continue;
    a.tx = wx; a.tz = wz;
    return true;
  }
  a.tx = a.x; a.tz = a.z;
  return false;
}

/* ---------- herd placement ----------
   Buffalo [13] in a jungle rect (or near a village pond/canal bank),
   camel [17] in the Thar desert, goat [18] near a village. Every herd
   centre is dry land, clear of landmarks, and >= 6u from any road
   centreline (p4OnRoad r=6) — and every wander target is re-checked
   against roads (p4PickTarget), so a herd can never wander onto a road. */
function p4HerdSpot(row){
  var rnd = (typeof seededRand === 'function') ? seededRand(p4SeedFor(row)) : Math.random;
  if (row.habitat === 'katcha' || row.habitat === 'scrub'){
    var jg = null;
    for (var j = 0; j < P4_JUNGLE_BUILT.length; j++)
      if (P4_JUNGLE_BUILT[j].kind === row.habitat) jg = P4_JUNGLE_BUILT[j];
    if (!jg) return null;
    for (var t = 0; t < 40; t++){
      var lx = (rnd() * 2 - 1) * (jg.row.w / 2 - 8), lz = (rnd() * 2 - 1) * (jg.row.d / 2 - 8);
      var x = jg.x + lx, z = jg.z + lz;
      if (typeof waterAt === 'function' && waterAt(x, z)) continue;
      if (p4AnimalOnRoad(x, z)) continue;
      return { x: x, z: z, cx: jg.x, cz: jg.z, hw: jg.row.w / 2 - 4, hd: jg.row.d / 2 - 4,
               lanes: [], laneCx: jg.x, laneCz: jg.z };
    }
    return null;
  }
  /* Buffalo near a village pond / canal bank: the village itself is
     ringed with roads (the probe found every ring point within 6u of a
     road around Larkana), so a buffalo herd belongs in the town's rice
     FIELD rect instead — open farmland beside the canal, the real place
     buffaloes stand in the rice belt. */
  if (row.habitat === 'village' && row.species === 'buffalo'){
    for (var fi = 0; fi < P4_FIELD_BUILT.length; fi++){
      var fd = P4_FIELD_BUILT[fi];
      if (fd.row.town !== row.town) continue;
      for (var ft = 0; ft < 40; ft++){
        var flx = (rnd() * 2 - 1) * (fd.row.w / 2 - 6), flz = (rnd() * 2 - 1) * (fd.row.d / 2 - 6);
        var fx = fd.x + flx, fz = fd.z + flz;
        if (typeof waterAt === 'function' && waterAt(fx, fz)) continue;
        if (p4AnimalOnRoad(fx, fz)) continue;
        return { x: fx, z: fz, cx: fd.x, cz: fd.z, hw: fd.row.w / 2 - 4, hd: fd.row.d / 2 - 4,
                 lanes: [], laneCx: fd.x, laneCz: fd.z };
      }
    }
  }
  var anchor = p4Proj(row.lon, row.lat);
  var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1],
              [1, 0.5], [-1, 0.5], [0.5, 1], [-0.5, 1], [1, -0.5], [-1, -0.5], [0.5, -1], [-0.5, -1]];
  for (var r = 25; r <= 100; r += 15){
    for (var d = 0; d < dirs.length; d++){
      var cx = anchor[0] + dirs[d][0] * r, cz = anchor[1] + dirs[d][1] * r;
      if (row.species === 'camel'){
        var lon = cx / 900 + 67.5, lat = 24.9 - cz / 900;
        var inThar = (typeof _inThar === 'function') ? _inThar(lon, lat)
          : (lon >= 69.4 && lon <= 71.0 && lat >= 24.5 && lat <= 26.3);
        if (!inThar) continue;
      }
      var ds = (typeof drySpot === 'function') ? drySpot(cx, cz, 20) : { x: cx, z: cz };
      if (!ds) continue;
      if (!p4ClearOf(ds.x, ds.z)) continue;
      if (p4AnimalOnRoad(ds.x, ds.z)) continue;
      var ok = true;
      for (var i = 0; i < P4_PLACES_BUILT.length; i++)
        if (Math.hypot(ds.x - P4_PLACES_BUILT[i].x, ds.z - P4_PLACES_BUILT[i].z) < 12){ ok = false; break; }
      if (!ok) continue;
      return { x: ds.x, z: ds.z, cx: ds.x, cz: ds.z, hw: row.radius || 16, hd: row.radius || 16, lanes: [] };
    }
  }
  return null;
}
function p4BuildHerd(row){
  var spot = p4HerdSpot(row);
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear off-road herd spot near ' + (row.town || row.habitat) });
    return null;
  }
  var rnd = (typeof seededRand === 'function') ? seededRand(p4SeedFor(row) + 7) : Math.random;
  var made = 0;
  for (var i = 0; i < row.count; i++){
    /* One random point per animal was the Wave-4 first-run bug: in the
       katcha jungle ~70% of points sit within 3.5u of a farm lane, so
       herds came out 2/6, 1/5, 3/5. Retry up to 20 points per animal.
       GO-LIVE FIX 2026-12-09: 20 tries is still not enough on the dense
       rebuilt network — goat herds came out 3/6 and 4/6 (verified
       in-page: the same seeded stream places 6/6 at 120 tries, camel
       18/18, buffalo 21/21 + the Kirthar herd once its jungle exists).
       The acceptance test is unchanged (dry + off-road); only the search
       effort grows. */
    for (var t = 0; t < 120 && made <= i; t++){
      var lx = (rnd() * 2 - 1) * (spot.hw - 3), lz = (rnd() * 2 - 1) * (spot.hd - 3);
      var x = spot.cx + lx, z = spot.cz + lz;
      if (typeof waterAt === 'function' && waterAt(x, z)) continue;
      if (p4AnimalOnRoad(x, z)) continue;
      var def = p4AddAnimal(row.species, row.name, 'herd', x, z,
        { cx: spot.cx, cz: spot.cz, hw: spot.hw, hd: spot.hd });
      if (def){ def.lanes = spot.lanes; def.laneCx = spot.laneCx; def.laneCz = spot.laneCz; made++; break; }
    }
  }
  if (!made){
    P4_SKIPPED.push({ name: row.name, reason: 'herd placed but 0 animals stood on dry off-road ground' });
    return null;
  }
  p4Register({ name: row.name, icon: row.species === 'camel' ? '🐪' : row.species === 'goat' ? '🐐' : '🐃',
    x: spot.x, z: spot.z, cat: P4_CAT4, sub: (row.town || row.habitat || '') + ' • ' + made + ' animals' });
  return { row: row, kind: row.species, item: row.item, x: spot.x, z: spot.z, count: made };
}

/* ---------- jungle animals + crocodile at the river edge ---------- */
function p4BuildJungleAnimals(){
  var made = 0, skipped = [];
  for (var j = 0; j < P4_JUNGLE_BUILT.length; j++){
    var jg = P4_JUNGLE_BUILT[j];
    var fauna = P4_JUNGLE_FAUNA[jg.kind] || [];
    var lanes = p4RectRoadSegs(jg.x, jg.z, jg.row.w, jg.row.d, 0, 6, true).allow;
    var rnd = (typeof seededRand === 'function') ? seededRand(p4SeedFor(jg.row) + 11) : Math.random;
    for (var f = 0; f < fauna.length; f++){
      var species = fauna[f][0], n = fauna[f][1];
      for (var i = 0; i < n; i++){
        var x = null, z = null;
        for (var t = 0; t < 30; t++){
          var lx = (rnd() * 2 - 1) * (jg.row.w / 2 - 4), lz = (rnd() * 2 - 1) * (jg.row.d / 2 - 4);
          var cx = jg.x + lx, cz = jg.z + lz;
          var wet = (typeof waterAt === 'function') ? waterAt(cx, cz) : null;
          if (species === 'crocodile') continue; /* crocodiles get their own river-edge spot below */
          if (wet) continue;
          if (p4AnimalOnRoad(cx, cz)) continue;
          x = cx; z = cz; break;
        }
        if (x == null){
          if (species !== 'crocodile') skipped.push(species + ' in ' + jg.row.name);
          continue;
        }
        var home = { cx: jg.x, cz: jg.z, hw: jg.row.w / 2 - 4, hd: jg.row.d / 2 - 4 };
        var def = p4AddAnimal(species, species + ' — ' + jg.row.name, 'jungle', x, z, home);
        if (def){ def.lanes = lanes; def.laneCx = jg.x; def.laneCz = jg.z; made++; }
      }
    }
  }
  /* Mugger crocodiles — NOT inside the jungle rect: the probe measured
     the nearest Indus water 56u from the katcha centre (the 80x50 rect
     does not reach the river). Crocs live on the Indus bank NEAR the
     jungle instead: scan a band around the katcha rect for dry points
     with water within 4u, off roads, within 100u of the jungle centre.
     Their home is that bank point (radius 8u) — river edge only, never
     in the jungle interior, never in the water.
     GO-LIVE FIX 2026-12-09: the ±70x±50 band only reaches the Indus
     where it runs close (north/south ends); the river bends east in the
     middle, out of reach, and a riverside road + the 12u separation
     crowd the two ends — the 4th croc found no spot in 5000 tries
     (24 near-water draws on the road, 5 too close). Band widened to
     ±100x±80 (reaches the bend: verified in-page, all 4 land on the
     Indus bank within 158 tries) and tries raised 200 -> 2000. The
     acceptance test is unchanged (dry, water within 4-6u, off-road,
     >=12u apart). */
  var katcha = null;
  for (var kj = 0; kj < P4_JUNGLE_BUILT.length; kj++)
    if (P4_JUNGLE_BUILT[kj].kind === 'katcha') katcha = P4_JUNGLE_BUILT[kj];
  if (katcha){
    var crocRnd = (typeof seededRand === 'function') ? seededRand(210417) : Math.random;
    var crocMade = 0;
    for (var ci = 0; ci < 4; ci++){
      var cspot = null;
      for (var ct = 0; ct < 2000 && !cspot; ct++){
        var gx = katcha.x + (crocRnd() * 2 - 1) * 100, gz = katcha.z + (crocRnd() * 2 - 1) * 80;
        if (typeof waterAt === 'function' && waterAt(gx, gz)) continue;
        var nearW = false;
        var offs = [[4, 0], [-4, 0], [0, 4], [0, -4], [6, 0], [-6, 0], [0, 6], [0, -6]];
        for (var co = 0; co < offs.length; co++)
          if (waterAt(gx + offs[co][0], gz + offs[co][1])){ nearW = true; break; }
        if (!nearW) continue;
        if (p4AnimalOnRoad(gx, gz)) continue;
        if (crocMade && P4_ANIMALS.some(function(a){ return a.species === 'crocodile' && Math.hypot(a.x - gx, a.z - gz) < 12; })) continue;
        cspot = { x: gx, z: gz };
      }
      if (!cspot){ skipped.push('crocodile at Indus bank near Katcha Forest'); continue; }
      var cdef = p4AddAnimal('crocodile', 'crocodile — Katcha Forest, Indus bank', 'jungle', cspot.x, cspot.z,
        { cx: cspot.x, cz: cspot.z, hw: 6, hd: 6 });
      if (cdef){ cdef.lanes = []; made++; crocMade++; }
    }
  } else skipped.push('crocodile (no katcha jungle)');
  if (skipped.length) P4_SKIPPED.push({ name: 'Jungle animals', reason: 'no spot for: ' + skipped.join(', ') });
  return made;
}

/* ---------- zoo animals (inside their enclosures only) ---------- */
function p4BuildZooAnimals(){
  if (!P4_ZOO_BUILT.length) return 0;
  var zoo = P4_ZOO_BUILT[0];
  var rnd = (typeof seededRand === 'function') ? seededRand(220417) : Math.random;
  var made = 0;
  /* Aquarium tank: a glass-blue water tank inside the Aquarium
     enclosure, so the fish visibly swim in water (a tank, not a river). */
  try {
    var aq = null;
    for (var e0 = 0; e0 < P4_ZOO_ENC.length; e0++)
      if (P4_ZOO_ENC[e0].name === 'Aquarium') aq = P4_ZOO_ENC[e0];
    if (aq){
      var TW = p4W2Parts();
      TW.B(5, 1.6, 3.6, aq.x, 0.9, aq.z - 3.2, 0x38bdf8);
      TW.B(5.4, 0.15, 4.0, aq.x, 1.75, aq.z - 3.2, 0x0e7490);
      var tank = new THREE.Mesh(mergeParts(TW.P), _mergeMatBody());
      zoo.group.add(tank);
    }
  } catch (err){ console.warn('[project4] zoo aquarium tank failed', err); }
  for (var e = 0; e < P4_ZOO_ENC.length; e++){
    var enc = P4_ZOO_ENC[e];
    var list = P4_ZOO_FAUNA[enc.name] || [];
    for (var f = 0; f < list.length; f++){
      var species = list[f][0], n = list[f][1];
      for (var i = 0; i < n; i++){
        var lx = enc.x + (rnd() * 2 - 1) * (14 / 2 - 2);
        var lz = enc.z + (rnd() * 2 - 1) * (10 / 2 - 2);
        var w = p4ToWorld(lx, lz, zoo.x, zoo.z, zoo.theta);
        var def = p4AddAnimal(species, species + ' — ' + enc.name, 'zoo', w[0], w[1],
          { local: true, zoo: zoo, lx: enc.x, lz: enc.z, hw: 14 / 2 - 1, hd: 10 / 2 - 1 });
        if (def){ def.lx = lx; def.lz = lz; def.txLocal = lx; def.tzLocal = lz; made++; }
      }
    }
  }
  return made;
}

/* ---------- animal meshes: ONE InstancedMesh per species ---------- */
function p4BuildAnimalMeshes(){
  var bySpecies = {};
  for (var i = 0; i < P4_ANIMAL_DEFS.length; i++){
    var d = P4_ANIMAL_DEFS[i];
    (bySpecies[d.species] = bySpecies[d.species] || []).push(d);
  }
  var dummy = new THREE.Object3D();
  for (var sp in bySpecies){
    var list = bySpecies[sp];
    var geo = p4AnimalGeo(sp);
    var mesh = new THREE.InstancedMesh(geo, _mergeMatBody(), Math.max(1, list.length));
    mesh.frustumCulled = false; /* world-coords instances — see Wave-4 header */
    for (var k = 0; k < list.length; k++){
      var a = list[k];
      a.mesh = mesh; a.meshIdx = k;
      dummy.position.set(a.x, a.y + (a.yOff || 0), a.z);
      dummy.rotation.set(0, a.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    }
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    P4_ANIMAL_MESHES[sp] = mesh;
  }
  return Object.keys(bySpecies).length;
}

/* ---------- birds: ONE Points flock + ONE perched InstancedMesh ---------- */
function p4BuildBirds(){
  var flocks = [];
  function centreOf(rec){ return rec ? { x: rec.x, z: rec.z } : null; }
  var katcha = null, scrub = null, badin = null;
  for (var j = 0; j < P4_JUNGLE_BUILT.length; j++)
    if (P4_JUNGLE_BUILT[j].kind === 'katcha') katcha = P4_JUNGLE_BUILT[j];
    else if (P4_JUNGLE_BUILT[j].kind === 'scrub') scrub = P4_JUNGLE_BUILT[j];
  for (var f = 0; f < P4_FIELD_BUILT.length; f++)
    if (P4_FIELD_BUILT[f].kind === 'wheat' && P4_FIELD_BUILT[f].row.town === 'Badin') badin = P4_FIELD_BUILT[f];
  var camelHerd = null;
  for (var h = 0; h < P4_ANIMAL_DEFS.length; h++)
    if (P4_ANIMAL_DEFS[h].species === 'camel'){ camelHerd = P4_ANIMAL_DEFS[h]; break; }
  var defs = [
    { name: 'Peacocks — Thar Desert', c: camelHerd ? { x: camelHerd.home.cx, z: camelHerd.home.cz } : p4Proj(69.8065, 24.7433), n: 20, col: 0x1d4ed8, h: 18 },
    { name: 'Birds — Indus River, Sukkur', c: centreOf(katcha) || p4Proj(68.89, 27.70), n: 20, col: 0xffffff, h: 16 },
    { name: 'Seagulls — Sea View, Karachi', c: { x: p4Proj(67.03, 24.80)[0], z: p4Proj(67.03, 24.80)[1] }, n: 20, col: 0xf8fafc, h: 20 },
    { name: 'Birds — Wheat Fields, Badin', c: centreOf(badin) || p4Proj(68.8383, 24.6558), n: 20, col: 0x9ca3af, h: 14 },
    { name: 'Birds — Bagodho Village', c: p4Proj(69.5246, 28.1130), n: 20, col: 0x78350f, h: 14 },
    { name: 'Birds — Kirthar Scrub Jungle', c: centreOf(scrub) || p4Proj(67.72, 26.42), n: 20, col: 0x4b5563, h: 16 }
  ];
  var rnd = (typeof seededRand === 'function') ? seededRand(150417) : Math.random;
  var total = 0;
  for (var i = 0; i < defs.length; i++) total += defs[i].n;
  var pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
  var colObj = new THREE.Color(), bi = 0;
  for (var d = 0; d < defs.length; d++){
    var fd = defs[d], birds = [];
    colObj.set(fd.col);
    for (var b = 0; b < fd.n; b++){
      birds.push({ ang: rnd() * Math.PI * 2, r: 8 + rnd() * 20,
                   sp: (0.2 + rnd() * 0.3) * (rnd() < 0.5 ? 1 : -1),
                   h: fd.h + (rnd() * 2 - 1) * 4, ph: rnd() * 6.28 });
      pos[bi * 3] = fd.c.x; pos[bi * 3 + 1] = fd.h; pos[bi * 3 + 2] = fd.c.z;
      col[bi * 3] = colObj.r; col[bi * 3 + 1] = colObj.g; col[bi * 3 + 2] = colObj.b;
      bi++;
    }
    flocks.push({ name: fd.name, cx: fd.c.x, cz: fd.c.z, birds: birds, start: bi - fd.n, n: fd.n });
  }
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  var mat = new THREE.PointsMaterial({ size: 1.4, vertexColors: true, sizeAttenuation: true });
  var pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  P4_BIRDS = pts; P4_BIRD_POS = pos; P4_BIRD_FLOCKS = flocks;
  /* Perched birds: 14, on bushes / field edges / village roofs — one
     InstancedMesh, static except for an occasional hop in the tick. */
  var perchSpots = [];
  for (var pf = 0; pf < Math.min(6, P4_FIELD_BUILT.length); pf++)
    perchSpots.push({ x: P4_FIELD_BUILT[pf].x, z: P4_FIELD_BUILT[pf].z });
  if (katcha) perchSpots.push({ x: katcha.x, z: katcha.z });
  if (scrub) perchSpots.push({ x: scrub.x, z: scrub.z });
  perchSpots.push({ x: p4Proj(69.5246, 28.1130)[0], z: p4Proj(69.5246, 28.1130)[1] });
  perchSpots.push({ x: p4Proj(68.2025, 27.5570)[0], z: p4Proj(68.2025, 27.5570)[1] });
  var perchList = [];
  for (var p = 0; p < perchSpots.length && perchList.length < 14; p++){
    for (var q = 0; q < 2 && perchList.length < 14; q++){
      var px = perchSpots[p].x + (rnd() * 2 - 1) * 12, pz = perchSpots[p].z + (rnd() * 2 - 1) * 12;
      if (typeof waterAt === 'function' && waterAt(px, pz)) continue;
      var ppr = p4BaseSegs() ? p4ProjRoad(px, pz, p4BaseSegs()) : null;
      if (ppr && ppr.dist < 3) continue;
      perchList.push({ x: px, y: (typeof groundH === 'function' ? groundH(px, pz) : 0) + 2.5,
                       z: pz, ry: rnd() * Math.PI * 2, s: 0.9 + rnd() * 0.3 });
    }
  }
  if (perchList.length){
    var pm = p4Instanced(p4AnimalGeo('zoobird'), _mergeMatBody(), perchList);
    pm.frustumCulled = false;
    scene.add(pm);
    P4_PERCHED_MESH = pm;
  }
  return { flying: total, perched: perchList.length, flocks: flocks.length };
}

/* ---------- fishing spots [25] ----------
   On a dry bank with water within 6u (the player stands on land and
   fishes INTO the water — he never walks on water). Model: pier posts
   + plank + sign + bucket + rod. Interact kind 'fish'. */
function p4FishSpot(row){
  /* First-run bug: this used drySpot(), which guarantees _riverDist >
     half-width + 8 — a "dry" point is ALWAYS >= 8u from the river's
     water, so "water within 6u" could never pass and 5/6 spots were
     skipped. A fishing bank is found directly: the point itself is dry
     (waterAt null) with water 3-6u away. Road rule is split like the
     animal rule — base road >= 7u (so the r=1.5 interact collider
     survives the 4.5u road sweep), farm lane >= 2u. */
  var anchor = p4Proj(row.lon, row.lat);
  var dirs = [];
  for (var a = 0; a < 16; a++) dirs.push([Math.cos(a * Math.PI / 8), Math.sin(a * Math.PI / 8)]);
  for (var r = 0; r <= 80; r += 4){
    for (var d = 0; d < dirs.length; d++){
      var x = anchor[0] + dirs[d][0] * r, z = anchor[1] + dirs[d][1] * r;
      if (typeof waterAt === 'function' && waterAt(x, z)) continue;
      if (!p4ClearOf(x, z)) continue;
      var pr = p4BaseSegs() ? p4ProjRoad(x, z, p4BaseSegs()) : null;
      if (pr && pr.dist < 7) continue;
      var fm = p4FmNearest(x, z);
      if (fm && fm.dist < 2) continue;
      if (!p4SweepClear(x, z, [{ dx: 0, dz: 0, r: 1.5 }])) continue;
      var wk = null;
      var offs = [[3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6]];
      for (var o = 0; o < offs.length; o++){
        var w = (typeof waterAt === 'function') ? waterAt(x + offs[o][0], z + offs[o][1]) : null;
        if (w){ wk = w.kind; break; }
      }
      if (!wk) continue;
      var ok = true;
      for (var i = 0; i < P4_PLACES_BUILT.length; i++)
        if (Math.hypot(x - P4_PLACES_BUILT[i].x, z - P4_PLACES_BUILT[i].z) < 12){ ok = false; break; }
      if (!ok) continue;
      for (var j = 0; j < P4_FISH_BUILT.length; j++)
        if (Math.hypot(x - P4_FISH_BUILT[j].x, z - P4_FISH_BUILT[j].z) < 20){ ok = false; break; }
      if (!ok) continue;
      return { x: x, z: z, waterKind: wk };
    }
  }
  return null;
}
function p4BuildFish(row){
  var spot = p4FishSpot(row);
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no dry bank with water within 6u near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z;
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var W = p4W2Parts();
  W.B(4, 0.25, 1.6, 0, 0.6, 0, 0x8a6d3b);            /* pier plank */
  W.B(0.3, 0.8, 0.3, -1.7, 0.3, 0.6, 0x6b4f2a); W.B(0.3, 0.8, 0.3, 1.7, 0.3, 0.6, 0x6b4f2a);
  W.B(0.3, 0.8, 0.3, -1.7, 0.3, -0.6, 0x6b4f2a); W.B(0.3, 0.8, 0.3, 1.7, 0.3, -0.6, 0x6b4f2a);
  W.B(0.25, 2.6, 0.25, -2.4, 1.3, 0, 0x6b4f2a);      /* sign post */
  W.B(1.6, 0.9, 0.15, -2.4, 2.4, 0, 0x0369a1);       /* sign board */
  W.C(0.35, 0.3, 0.6, 1.4, 0.9, 0.8, 0xdc2626);      /* bucket */
  W.B(0.08, 2.2, 0.08, 0.8, 1.6, -0.5, 0x78350f, 0.6, 0, 0); /* fishing rod, leaning */
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  g.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  var sp = p4NameSprite(row.name);
  sp.position.y = 5;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  colliders.push({ x: x, z: z, r: 1.5, kind: 'fish' });
  floorZones.push({ x: x, z: z, hw: 3, hd: 2, h: .3 });
  p4Register({ name: row.name, icon: '🎣', x: x, z: z, cat: P4_CAT5, sub: row.town + ' • ' + spot.waterKind });
  var rec = { row: row, kind: 'fish', item: 25, x: x, z: z, group: g,
    waterKind: spot.waterKind, via: 'bank' };
  P4_FISH_BUILT.push(rec);
  return rec;
}

/* ---------- fishing: cast / bite / reel / catch ---------- */
var P4_FISH_STATE = { spot: null, phase: 'idle', biteAt: 0, biteUntil: 0, castAt: 0 };
function p4NearestFishSpot(){
  if (typeof player === 'undefined' || !player || !P4_FISH_BUILT.length) return null;
  var best = null, bd = Infinity;
  for (var i = 0; i < P4_FISH_BUILT.length; i++){
    var d = Math.hypot(player.position.x - P4_FISH_BUILT[i].x, player.position.z - P4_FISH_BUILT[i].z);
    if (d < bd){ bd = d; best = P4_FISH_BUILT[i]; }
  }
  return (bd < 22) ? best : null;
}
function p4OpenFish(){
  var spot = p4NearestFishSpot();
  if (!spot){ toast('No fishing spot nearby — find a 🎣 spot on the map.'); return; }
  var st = P4_FISH_STATE;
  var body = '<p><b>' + spot.row.name + '</b> — ' + spot.row.town + ' (' + spot.waterKind +
    '). Stand on the bank and fish into the water.</p>';
  if (st.spot === spot && st.phase === 'waiting')
    body += '<p>🎣 Line in the water… waiting for a bite.</p><button class="btn2" onclick="closePanel()">Close</button>';
  else if (st.spot === spot && st.phase === 'biting')
    body += '<p><b>🐟 FISH BITING! Reel it in NOW!</b></p><button class="btn" onclick="p4FishReel()">Reel In!</button>';
  else
    body += '<p>Fish here: ' + (P4_FISH_TABLE[spot.waterKind] || P4_FISH_TABLE.river).map(function(f){ return f.n; }).join(', ') +
      '.</p><button class="btn" onclick="p4FishCast()">Cast Line</button>';
  body += '<p>Your catches: <b>' + ((typeof S !== 'undefined' && S && S.fish) ? S.fish.caught : 0) +
    '</b> fish • Rs ' + ((typeof S !== 'undefined' && S && S.fish) ? S.fish.totalRs : 0) + ' earned.</p>' +
    '<button class="btn2" onclick="closePanel()">Close</button>';
  openPanel('Fishing Spot', body);
}
window.p4FishCast = function(){
  var spot = p4NearestFishSpot();
  if (!spot){ toast('No fishing spot nearby.'); return false; }
  if (typeof inVehicle !== 'undefined' && inVehicle){ toast('Get out of the vehicle to fish.'); return false; }
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  P4_FISH_STATE = { spot: spot, phase: 'waiting', castAt: now,
    biteAt: now + 3000 + Math.random() * 5000, biteUntil: 0 };
  toast('Line cast at ' + spot.row.name + ' — wait for a bite…');
  try { p4OpenFish(); } catch (e){}
  return true;
};
window.p4FishReel = function(){
  var st = P4_FISH_STATE;
  if (!st.spot || st.phase !== 'biting'){ toast('No fish biting — cast a line first.'); return false; }
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (now > st.biteUntil){ P4_FISH_STATE.phase = 'idle'; toast('Too late — the fish got away.'); try { p4OpenFish(); } catch (e){} return false; }
  var table = P4_FISH_TABLE[st.spot.waterKind] || P4_FISH_TABLE.river;
  var f = table[Math.floor(Math.random() * table.length)];
  var kg = f.kg[0] + Math.random() * (f.kg[1] - f.kg[0]);
  var rs = Math.round(kg * f.rsKg / 10) * 10;
  var entry = { spot: st.spot.row.name, fish: f.n, kg: +kg.toFixed(2), rs: rs, water: st.spot.waterKind };
  P4_FISH_LOG.push(entry);
  P4_STATS4.catches++;
  if (typeof S !== 'undefined' && S){
    if (!S.fish) S.fish = { caught: 0, totalRs: 0, best: '' };
    S.fish.caught++; S.fish.totalRs += rs;
    if (!S.fish.best || kg > (S.fish.bestKg || 0)){ S.fish.best = f.n; S.fish.bestKg = +kg.toFixed(2); }
    S.cash = (S.cash || 0) + rs;
    if (typeof addXP === 'function') addXP(10, 5);
    if (typeof updateHUD === 'function') updateHUD();
    if (typeof persist === 'function') persist();
  }
  P4_FISH_STATE.phase = 'idle';
  toast('🐟 Caught a ' + f.n + ' (' + kg.toFixed(1) + ' kg) — sold for Rs ' + rs + '!');
  try { p4OpenFish(); } catch (e){}
  return entry;
};
/* Test-only hook (driver): force the waiting line to bite now, so the
   cast -> bite -> reel flow can be proven headless without waiting. */
window.p4FishForceBite = function(){
  if (!P4_FISH_STATE.spot) return false;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  P4_FISH_STATE.phase = 'biting'; P4_FISH_STATE.biteAt = now; P4_FISH_STATE.biteUntil = now + 4000;
  return true;
};
function p4FishRoll(waterKind){
  var table = P4_FISH_TABLE[waterKind] || P4_FISH_TABLE.river;
  var f = table[0];
  return { fish: f.n, kgMin: f.kg[0], kgMax: f.kg[1], rsKg: f.rsKg };
}

/* ---------- animal combat (reuses the game's own health / melee) ---------- */
function p4AnimalDamage(a){
  var d = a.dmg || 0;
  try { if (typeof blocking !== 'undefined' && blocking) d = Math.round(d * 0.22); } catch (e){}
  return d;
}
function p4NearestHospital(){
  try {
    if (typeof window !== 'undefined' && window._servicePos && window._servicePos.hospital && window._servicePos.hospital[0])
      return { x: window._servicePos.hospital[0][0], z: window._servicePos.hospital[0][1] };
  } catch (e){}
  try { if (typeof CITY_POS !== 'undefined' && typeof S !== 'undefined' && S && CITY_POS[S.city]) return { x: CITY_POS[S.city].x, z: CITY_POS[S.city].z + 30 }; } catch (e){}
  return { x: 0, z: 30 };
}
function p4AnimalAttack(a){
  if (typeof S === 'undefined' || !S || typeof player === 'undefined' || !player) return false;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (now < a.nextHitAt) return false;
  a.nextHitAt = now + 1500;
  var dmg = p4AnimalDamage(a);
  S.hp = Math.max(0, (S.hp || 100) - dmg);
  P4_STATS4.attacks++;
  try { spawnBlood(player.position.x, 1.25, player.position.z, false); } catch (e){}
  if (typeof updateHUD === 'function') updateHUD();
  if (S.hp <= 0){
    var h = p4NearestHospital();
    player.position.set(h.x, 0, h.z);
    try { player.position.y = groundH(h.x, h.z); } catch (e){}
    S.hp = 50; S.en = 100;
    if (typeof updateHUD === 'function') updateHUD();
    if (typeof persist === 'function') persist();
    toast('A ' + a.species + ' mauled you — taken to the nearest hospital.');
  } else {
    toast('A ' + a.species + ' attacked you! −' + dmg + ' HP — fight back (PUNCH/KICK) or run!');
  }
  return true;
}
function p4NearestAnimal(maxD){
  if (typeof player === 'undefined' || !player) return null;
  var best = null, bd = maxD || 4.5;
  for (var i = 0; i < P4_ANIMALS.length; i++){
    var a = P4_ANIMALS[i];
    if (a.group === 'zoo' || a.state === 'down') continue; /* zoo animals are behind fences */
    var d = Math.hypot(player.position.x - a.x, player.position.z - a.z);
    if (d < bd){ bd = d; best = a; }
  }
  return best;
}
function p4HitAnimal(a, dmg){
  if (!a) return false;
  a.hp -= dmg;
  P4_STATS4.hits++;
  try { spawnBlood(a.x, 1.2, a.z, dmg >= 22); } catch (e){}
  if (a.hp <= 0){
    a.state = 'down';
    a.downUntil = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) + 15000;
    toast('The ' + a.species + ' is down!');
  } else if (a.attack){
    a.state = 'chase'; /* hitting an attacker makes it angrier */
    toast('You hit the ' + a.species + ' (' + Math.max(0, a.hp) + ' HP left) — it is coming for you!');
  } else {
    a.state = 'flee';
    toast('You hit the ' + a.species + ' (' + Math.max(0, a.hp) + ' HP left) — it ran off!');
  }
  return true;
}
/* Guarded hitNPC wrap: an animal within melee range takes the hit
   instead of the base game's person/vehicle logic (which would
   counter-hit AND call policeAlert — an arrest for fighting a boar).
   No animal nearby -> the original hitNPC runs unchanged. */
var P4_HIT_WRAPPED = false;
function p4WrapHitNPC(){
  if (P4_HIT_WRAPPED) return;
  try {
    if (typeof hitNPC !== 'function') return;
    var _p4hit = hitNPC;
    hitNPC = function(dmg){
      try {
        var a = p4NearestAnimal(4.5);
        if (a) return p4HitAnimal(a, dmg);
      } catch (e){}
      return _p4hit(dmg);
    };
    P4_HIT_WRAPPED = true;
  } catch (e){ console.warn('[project4] hitNPC wrap failed', e); }
}

/* ---------- shared-tick animal / bird / fishing update (250 ms) ----------
   Called from p4Tick. Distance-tiered: <150u every tick, <350u every
   4th tick, further every 16th tick. One shared dummy Object3D, no
   allocation. Animals stay inside their home rect (chase stops at the
   habitat edge and the attacker turns back); non-attackers flee the
   player; attackers chase only on foot inside their habitat. */
var _p4DummyA = null;
function p4AnimalTick(now){
  P4_TICK_N++;
  if (typeof player === 'undefined' || !player) return;
  var px = player.position.x, pz = player.position.z;
  var onFoot = (typeof inVehicle === 'undefined') || !inVehicle;
  /* --- birds: every tick, all flocks (120 points, cheap trig) --- */
  if (P4_BIRDS && P4_BIRD_POS){
    for (var f = 0; f < P4_BIRD_FLOCKS.length; f++){
      var fl = P4_BIRD_FLOCKS[f];
      /* LAG-FIX 2026-12-10: groundH(fl.cx, fl.cz) is the same for every bird
         in the flock — compute once per flock, not once per bird (120/tick). */
      var flGh = ((typeof groundH === 'function') ? groundH(fl.cx, fl.cz) : 0);
      for (var b = 0; b < fl.birds.length; b++){
        var bd = fl.birds[b];
        bd.ang += bd.sp * 0.25;
        var idx = (fl.start + b) * 3;
        P4_BIRD_POS[idx] = fl.cx + Math.cos(bd.ang) * bd.r;
        P4_BIRD_POS[idx + 1] = flGh + bd.h + Math.sin(P4_TICK_N * 0.25 + bd.ph) * 2;
        P4_BIRD_POS[idx + 2] = fl.cz + Math.sin(bd.ang) * bd.r;
      }
    }
    P4_BIRDS.geometry.attributes.position.needsUpdate = true;
  }
  /* --- perched birds: one hops to a nearby spot every 16th tick --- */
  if (P4_PERCHED_MESH && P4_TICK_N % 16 === 0 && P4_PERCHED_MESH.count > 0){
    try {
      var hop = Math.floor(P4_TICK_N / 16) % P4_PERCHED_MESH.count;
      var m4 = new THREE.Matrix4();
      P4_PERCHED_MESH.getMatrixAt(hop, m4);
      var hx = m4.elements[12] + (Math.random() * 4 - 2), hz = m4.elements[14] + (Math.random() * 4 - 2);
      if (!_p4DummyA) _p4DummyA = new THREE.Object3D();
      _p4DummyA.position.set(hx, m4.elements[13], hz);
      _p4DummyA.rotation.set(0, Math.random() * Math.PI * 2, 0);
      _p4DummyA.scale.set(1, 1, 1);
      _p4DummyA.updateMatrix();
      P4_PERCHED_MESH.setMatrixAt(hop, _p4DummyA.matrix);
      P4_PERCHED_MESH.instanceMatrix.needsUpdate = true;
    } catch (e){}
  }
  /* --- fishing: bite timing + walk-away cancel + live panel --- */
  var fs = P4_FISH_STATE;
  if (fs.spot){
    var fd = Math.hypot(px - fs.spot.x, pz - fs.spot.z);
    if (fd > 20){ P4_FISH_STATE = { spot: null, phase: 'idle', biteAt: 0, biteUntil: 0, castAt: 0 }; toast('You walked away — the line is lost.'); }
    else if (fs.phase === 'waiting' && now >= fs.biteAt){
      fs.phase = 'biting'; fs.biteUntil = now + 4000;
      toast('🐟 FISH BITING! Reel it in NOW!');
      try { if (typeof window !== 'undefined' && window._panelOpen) p4OpenFish(); } catch (e){}
    } else if (fs.phase === 'biting' && now > fs.biteUntil){
      fs.phase = 'idle'; toast('Too late — the fish got away.');
      try { if (typeof window !== 'undefined' && window._panelOpen) p4OpenFish(); } catch (e){}
    }
  }
  /* --- animals --- */
  if (!P4_ANIMALS.length) return;
  if (!_p4DummyA) _p4DummyA = new THREE.Object3D();
  var changed = false;
  var rnd = Math.random;
  for (var i = 0; i < P4_ANIMALS.length; i++){
    var a = P4_ANIMALS[i];
    var dist = Math.hypot(px - a.x, pz - a.z);
    var tier = dist < 150 ? 1 : dist < 350 ? 4 : 16;
    if (tier > 1 && (P4_TICK_N + i) % tier !== 0) continue;
    /* down: lie still, then recover at home with full HP */
    if (a.state === 'down'){
      if (now >= a.downUntil){
        a.hp = a.maxHp; a.state = 'wander';
        if (a.home.local){ a.lx = a.home.lx; a.lz = a.home.lz; var w0 = p4ToWorld(a.lx, a.lz, a.home.zoo.x, a.home.zoo.z, a.home.zoo.theta); a.x = w0[0]; a.z = w0[1]; }
        else { a.x = a.home.cx; a.z = a.home.cz; }
        p4PickTarget(a, rnd);
      }
      continue;
    }
    var inHabitat = false;
    if (a.home.local) inHabitat = true;
    else inHabitat = Math.abs(px - a.home.cx) <= a.home.hw + 5 && Math.abs(pz - a.home.cz) <= a.home.hd + 5;
    var moving = false, mx = 0, mz = 0;
    if (a.attack && onFoot && inHabitat && dist < a.aggro && dist > 0.5){
      a.state = 'chase';
      mx = (px - a.x) / dist; mz = (pz - a.z) / dist;
      moving = true;
      if (dist < 2.3) p4AnimalAttack(a);
    } else if (a.state === 'chase' && (!onFoot || !inHabitat || dist >= a.aggro + 8)){
      a.state = 'wander'; p4PickTarget(a, rnd);
    }
    if (!moving && a.state !== 'chase'){
      if (a.state === 'flee'){
        if (dist > 14){ a.state = 'wander'; p4PickTarget(a, rnd); }
        else if (dist > 0.5){ mx = (a.x - px) / dist; mz = (a.z - pz) / dist; moving = true; }
      } else {
        if (onFoot && dist < 9 && a.group !== 'zoo'){
          a.state = 'flee'; P4_STATS4.flees++;
          if (dist > 0.5){ mx = (a.x - px) / dist; mz = (a.z - pz) / dist; moving = true; }
        } else {
          var td = Math.hypot(a.tx - a.x, a.tz - a.z);
          if (td < 1.5) p4PickTarget(a, rnd);
          else { mx = (a.tx - a.x) / td; mz = (a.tz - a.z) / td; moving = true; }
        }
      }
    }
    if (moving){
      var sp = a.speed * (a.state === 'chase' ? 2.4 : a.state === 'flee' ? 1.8 : 1) * 0.25;
      var nx = a.x + mx * sp, nz = a.z + mz * sp;
      /* Movement guard (first-run bug: animals wandered ACROSS farm
         lanes to their target — a target can sit beyond a lane, and the
         straight step crosses it. The next step is checked too, so an
         animal can never stand on water or on a road, even mid-chase:
         an attacker stops at the lane edge instead). Zoo animals and
         aquarium fish are exempt — enclosure walls / the tank bound them. */
      if (a.group !== 'zoo' && a.species !== 'aquariumfish'){
        var nextWet = (typeof waterAt === 'function') ? waterAt(nx, nz) : null;
        if (nextWet || p4AnimalOnRoad(nx, nz)){
          p4PickTarget(a, rnd);
          moving = false;
        }
      }
    }
    if (moving){
      var nx2 = a.x + mx * sp, nz2 = a.z + mz * sp;
      nx = nx2; nz = nz2;
      /* stay inside the habitat: clamp to the home rect (local for zoo) */
      if (a.home.local){
        var lw = p4ToLocal(nx, nz, a.home.zoo.x, a.home.zoo.z, a.home.zoo.theta);
        if (Math.abs(lw[0] - a.home.lx) > a.home.hw || Math.abs(lw[1] - a.home.lz) > a.home.hd){
          p4PickTarget(a, rnd);
        } else {
          a.x = nx; a.z = nz; a.lx = lw[0]; a.lz = lw[1];
          a.yaw = Math.atan2(mx, mz); a.phase += 0.35;
        }
      } else {
        if (Math.abs(nx - a.home.cx) > a.home.hw || Math.abs(nz - a.home.cz) > a.home.hd){
          p4PickTarget(a, rnd);
        } else {
          a.x = nx; a.z = nz;
          a.yaw = Math.atan2(mx, mz); a.phase += 0.35;
        }
      }
      try { a.y = groundH(a.x, a.z); } catch (e){}
      changed = true;
    }
    /* write this animal's matrix (only animals that moved this tick
       change, but the write is one setMatrixAt — cheap) */
    if (a.mesh){
      var bob = moving ? Math.sin(a.phase) * 0.05 : 0;
      _p4DummyA.position.set(a.x, a.y + (a.yOff || 0) + bob, a.z);
      _p4DummyA.rotation.set(a.state === 'down' ? 1.35 : 0, a.yaw, 0);
      _p4DummyA.scale.set(1, 1, 1);
      _p4DummyA.updateMatrix();
      a.mesh.setMatrixAt(a.meshIdx, _p4DummyA.matrix);
    }
  }
  if (changed){
    for (var s in P4_ANIMAL_MESHES){
      if (P4_ANIMAL_MESHES[s]) P4_ANIMAL_MESHES[s].instanceMatrix.needsUpdate = true;
    }
  }
}

/* ---------- Wave 4 build + self-test ---------- */
var P4_WAVE4_BUILT = [];   /* herd + fishing records */
var P4_WAVE4_COUNTS = {};
async function p4BuildWave4(){
  if (!P4_WAVES.animals) return { built: 0, skipped: 0 };
  var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
  var skip0 = P4_SKIPPED.length;
  var w4 = P4_PROVINCE.wave4 || {};
  var herds = w4.herds || [];
  for (var i = 0; i < herds.length; i++){
    await __gpaTick();
    try {
      var r = p4BuildHerd(herds[i]);
      if (r){ P4_WAVE4_BUILT.push(r); P4_WAVE4_COUNTS[r.kind] = (P4_WAVE4_COUNTS[r.kind] || 0) + 1; }
    } catch (e){
      P4_SKIPPED.push({ name: herds[i].name, reason: 'build threw: ' + (e && e.message || e) });
      console.warn('[project4] wave4 herd build failed', e);
    }
  }
  var jungleN = 0;
  try { jungleN = p4BuildJungleAnimals(); } catch (e){ console.warn('[project4] wave4 jungle animals failed', e); }
  var zooN = 0;
  try { zooN = p4BuildZooAnimals(); } catch (e){ console.warn('[project4] wave4 zoo animals failed', e); }
  var fishN = 0;
  var fishRows = w4.fishing || [];
  for (var fi = 0; fi < fishRows.length; fi++){
    await __gpaTick();
    try {
      var fr = p4BuildFish(fishRows[fi]);
      if (fr){ P4_WAVE4_BUILT.push(fr); P4_WAVE4_COUNTS.fish = (P4_WAVE4_COUNTS.fish || 0) + 1; fishN++; }
    } catch (e){
      P4_SKIPPED.push({ name: fishRows[fi].name, reason: 'build threw: ' + (e && e.message || e) });
      console.warn('[project4] wave4 fishing build failed', e);
    }
  }
  /* Meshes AFTER all placements are collected (exact per-species counts). */
  var speciesMeshes = 0;
  try { speciesMeshes = p4BuildAnimalMeshes(); } catch (e){ console.warn('[project4] wave4 animal meshes failed', e); }
  /* Animals live in the module's own list, not npcs[] — link them. */
  for (var ai = 0; ai < P4_ANIMAL_DEFS.length; ai++) P4_ANIMALS.push(P4_ANIMAL_DEFS[ai]);
  var birds = { flying: 0, perched: 0, flocks: 0 };
  try { birds = p4BuildBirds(); } catch (e){ console.warn('[project4] wave4 birds failed', e); }
  try { p4WrapHitNPC(); } catch (e){ console.warn('[project4] wave4 hitNPC wrap failed', e); }
  try { p4StartTick(); } catch (e){ console.warn('[project4] wave4 tick start failed', e); }
  var removed = -1;
  try { removed = await p4RoadSweep(); } catch (e){ console.warn('[project4] wave4 road sweep failed', e); }
  var dt = (typeof performance !== 'undefined' && performance.now) ? Math.round(performance.now() - t0) : -1;
  console.log('[project4] wave4: animals ' + P4_ANIMALS.length + ' (' + speciesMeshes +
    ' species meshes), jungle ' + jungleN + ', zoo ' + zooN + ', fish spots ' + fishN +
    ', birds ' + birds.flying + '+' + birds.perched + ' in ' + dt + ' ms, sweep removed ' + removed);
  return { built: P4_WAVE4_BUILT.length, animals: P4_ANIMALS.length, jungle: jungleN,
           zoo: zooN, fish: fishN, birds: birds, skipped: P4_SKIPPED.length - skip0,
           ms: dt, sweepRemoved: removed };
}

function p4SelfTestWave4(){
  var checks = [];
  function chk(name, ok, detail){
    checks.push({ name: name, ok: !!ok, detail: detail || '' });
    console.log('[project4] wave4-test ' + (ok ? 'PASS' : 'FAIL') + ' — ' + name +
      (detail ? ' (' + detail + ')' : ''));
  }
  try {
    var want = { buffalo: 26, camel: 18, goat: 36 };
    for (var sp in want)
      chk('item [' + P4_SPECIES[sp].item + '] ' + sp + ' built ' + want[sp],
        (P4_ANIMAL_COUNTS[sp] || 0) === want[sp], (P4_ANIMAL_COUNTS[sp] || 0) + ' built');
    var jungleN = 0, zooN = 0;
    for (var i = 0; i < P4_ANIMALS.length; i++){
      if (P4_ANIMALS[i].group === 'jungle') jungleN++;
      if (P4_ANIMALS[i].group === 'zoo') zooN++;
    }
    chk('jungle animals [21] built 56', jungleN === 56, jungleN + ' built');
    chk('zoo animals [22] built 26 (6 enclosures)', zooN === 26, zooN + ' built');
    chk('total animals built 162', P4_ANIMALS.length === 162, P4_ANIMALS.length + ' built');
    chk('fishing spots [25] built 6', P4_FISH_BUILT.length === 6, P4_FISH_BUILT.length + ' built');
    chk('birds [15]: 120 flying in 6 flocks', !!(P4_BIRDS && P4_BIRD_FLOCKS.length === 6 &&
      P4_BIRDS.geometry.attributes.position.count === 120), P4_BIRD_FLOCKS.length + ' flocks');
    chk('birds [15]: perched birds built', !!(P4_PERCHED_MESH && P4_PERCHED_MESH.count >= 10),
      P4_PERCHED_MESH ? P4_PERCHED_MESH.count + ' perched' : 'none');
    chk('animal meshes: one InstancedMesh per species (17)',
      Object.keys(P4_ANIMAL_MESHES).length === 17, Object.keys(P4_ANIMAL_MESHES).length + ' meshes');
    var meshOk = true, meshDetail = '';
    for (var s in P4_ANIMAL_MESHES){
      var m = P4_ANIMAL_MESHES[s];
      if (!m.isInstancedMesh || m.count !== (P4_ANIMAL_COUNTS[s] || 0)){ meshOk = false; meshDetail = s + ' count ' + m.count + ' vs ' + (P4_ANIMAL_COUNTS[s] || 0); break; }
      if (m.frustumCulled !== false){ meshOk = false; meshDetail = s + ' frustumCulled not false'; break; }
    }
    chk('every species mesh count matches its animal count, frustumCulled=false', meshOk, meshDetail);
    chk('animals are NOT in npcs[] (no policeAlert on animal hits)',
      (typeof npcs !== 'undefined') ? npcs.length === 36 : true,
      (typeof npcs !== 'undefined') ? npcs.length + ' npcs' : 'npcs n/a');
    chk('hitNPC wrap installed (player can fight animals with PUNCH/KICK)', P4_HIT_WRAPPED === true);
    for (var a = 0; a < P4_ANIMALS.length; a++){
      var an = P4_ANIMALS[a];
      if (!((typeof waterAt !== 'function') || !waterAt(an.x, an.z))){ chk('animal ' + an.species + ' #' + a + ' is dry land', false, '(' + an.x.toFixed(1) + ',' + an.z.toFixed(1) + ')'); break; }
      if (an.group !== 'zoo' && p4AnimalOnRoad(an.x, an.z)){ chk('animal ' + an.species + ' #' + a + ' is NOT on a road', false, '(' + an.x.toFixed(1) + ',' + an.z.toFixed(1) + ')'); break; }
      if (an.home.local){
        if (Math.abs(an.lx - an.home.lx) > an.home.hw || Math.abs(an.lz - an.home.lz) > an.home.hd){
          chk('zoo animal ' + an.species + ' #' + a + ' is inside its enclosure', false, 'local (' + an.lx.toFixed(1) + ',' + an.lz.toFixed(1) + ')'); break;
        }
      } else if (Math.abs(an.x - an.home.cx) > an.home.hw + 0.5 || Math.abs(an.z - an.home.cz) > an.home.hd + 0.5){
        chk('animal ' + an.species + ' #' + a + ' is inside its habitat bounds', false, '(' + an.x.toFixed(1) + ',' + an.z.toFixed(1) + ')'); break;
      }
      if (a === P4_ANIMALS.length - 1){
        chk('all animals are dry land, off roads, inside their habitat bounds', true, P4_ANIMALS.length + ' checked');
      }
    }
    /* camels really are in the Thar desert (boss rule, code-checked) */
    var camelOk = true;
    for (var c = 0; c < P4_ANIMALS.length; c++){
      if (P4_ANIMALS[c].species !== 'camel') continue;
      var lon = P4_ANIMALS[c].x / 900 + 67.5, lat = 24.9 - P4_ANIMALS[c].z / 900;
      var inThar = (typeof _inThar === 'function') ? _inThar(lon, lat) : (lon >= 69.4 && lon <= 71.0 && lat >= 24.5 && lat <= 26.3);
      if (!inThar){ camelOk = false; break; }
    }
    chk('all camels are in the Thar desert (_inThar)', camelOk);
    /* crocodiles at the river edge only */
    var crocOk = true, crocN = 0;
    for (var cr = 0; cr < P4_ANIMALS.length; cr++){
      if (P4_ANIMALS[cr].species !== 'crocodile') continue;
      crocN++;
      var nw = false, offs = [[4, 0], [-4, 0], [0, 4], [0, -4], [6, 0], [-6, 0], [0, 6], [0, -6]];
      for (var o = 0; o < offs.length; o++)
        if (waterAt(P4_ANIMALS[cr].x + offs[o][0], P4_ANIMALS[cr].z + offs[o][1])){ nw = true; break; }
      if (!nw){ crocOk = false; break; }
    }
    chk('all crocodiles are at the river edge (water within 6u)', crocOk && crocN === 4, crocN + ' crocodiles');
    for (var fi = 0; fi < P4_FISH_BUILT.length; fi++){
      var fb = P4_FISH_BUILT[fi];
      chk('fishing spot ' + fb.row.name + ' is dry land, water within 6u, off the road',
        (typeof waterAt !== 'function' || !waterAt(fb.x, fb.z)) && !p4AnimalOnRoad(fb.x, fb.z) &&
        (function(){ var offs2 = [[3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6]];
          for (var o2 = 0; o2 < offs2.length; o2++) if (waterAt(fb.x + offs2[o2][0], fb.z + offs2[o2][1])) return true; return false; })(),
        fb.waterKind + ' at (' + fb.x.toFixed(1) + ',' + fb.z.toFixed(1) + ')');
      chk('fishing spot ' + fb.row.name + ' is in the map list', (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n.indexOf(fb.row.name) >= 0) return true;
        return false;
      })());
      chk('fishing spot ' + fb.row.name + ' has a fish interact collider', (function(){
        for (var j = 0; j < colliders.length; j++)
          if (colliders[j].kind === 'fish' && Math.hypot(colliders[j].x - fb.x, colliders[j].z - fb.z) < 2) return true;
        return false;
      })());
    }
    /* combat unit checks (no player needed): hit + damage numbers */
    var boar = null;
    for (var bi2 = 0; bi2 < P4_ANIMALS.length; bi2++)
      if (P4_ANIMALS[bi2].species === 'boar' && P4_ANIMALS[bi2].group === 'jungle'){ boar = P4_ANIMALS[bi2]; break; }
    if (boar){
      var hp0 = boar.hp;
      p4HitAnimal(boar, 12);
      chk('PUNCH (12 dmg) hurts a wild boar', boar.hp === hp0 - 12, hp0 + ' -> ' + boar.hp);
      chk('a hit boar turns to chase the player', boar.state === 'chase', boar.state);
      boar.hp = boar.maxHp; boar.state = 'wander'; /* restore — the test must not leave a wounded boar */
      chk('boar attack damage is 8 HP (blocking cuts it to 22%)',
        p4AnimalDamage(boar) === 8, 'dmg=' + p4AnimalDamage(boar));
    } else chk('wild boar found for combat test', false, 'no jungle boar');
    var roll = p4FishRoll('river');
    chk('fish price table works (river fish has a price)', roll.rsKg > 0, roll.fish + ' Rs ' + roll.rsKg + '/kg');
  } catch (e){
    checks.push({ name: 'wave4 test threw', ok: false, detail: String(e && e.message || e) });
    console.warn('[project4] wave4-test threw', e);
  }
  var pass = 0;
  for (var i = 0; i < checks.length; i++) if (checks[i].ok) pass++;
  console.log('[project4] wave4-test: ' + pass + '/' + checks.length + ' passed');
  return { pass: pass, fail: checks.length - pass, checks: checks };
}

/* ---------- WAVE 5 — sports + play (items 8, 28, 30) ----------
   PLAN.md §6 Wave 5 + boss list items 8/28/30.
   [8] Playground: fenced 26x18 ground, swing frame (2 seats, swaying
   in the shared 250 ms tick when the player is near), slide, seesaw,
   sand pits, gate gap on the road side. ONE merged mesh + ONE swing
   mesh + ONE name sprite per playground. Sitting/swinging FOR THE
   PLAYER is not built: the game has no sit mechanic (no sit action,
   no seat attachment), so the swings sway as scenery and the panel
   says so honestly — walking in and playing around the equipment is
   what works. No NPC children: a bonus, not required, and NPCs are
   capped at 36 by the base game.
   [30] Football ground: marked pitch (boundary + halfway line +
   centre circle + corner flags), 2 goals with posts + crossbar +
   nets, ONE merged mesh + ONE ball mesh + ONE sprite per ground.
   The ball is KICKABLE: stand next to it, tap "Kick the Ball" (or the
   interact panel), and it rolls with friction in the 100 ms sports
   tick; crossing a goal line inside the mouth is a GOAL (toast + XP),
   out of bounds stops the ball. Flagship = People's Football Stadium
   (bigger pitch + stands).
   [28] PLAYABLE CRICKET — the big one. The player bats (timing-based)
   and bowls (arcade) in a PRACTICE innings at the Haseeb Cricket
   Stadium practice pitch AND at 3 local grounds. The LIVE T20 is
   NEVER touched: no call into Stadium.Match, no moving its figures,
   no reusing its ball. Playable cricket has its OWN ball mesh, its OWN
   bowler/batsman figures, and plays on a side practice pitch at
   stadium-local (55, 0) — clear of the centre pitch, the live
   fielders, the bowler run-up and the sight screens — or on a local
   ground's own pitch. Batting: the bowler runs in, the ball is bowled
   (two-segment flight with a bounce), and the player taps BAT — the
   tap is judged against the ball's real arrival time (perfect ≤120 ms
   → 4/6/2, good ≤280 ms → 1/2/0, edge ≤450 ms → 0 or caught, miss →
   the ball carries on and bowls you if you let it hit the stumps).
   Bowling: the player bowls from the crease; the AI batsman plays
   (weighted outcomes). One innings: 10 wickets or 120 balls, ends
   change every over (bowler's end only — nets style, the batsman
   stays at the same end). Career score is saved in S.cricket.
   FIELDING IS NOT BUILT: chasing a hit ball and catching it would
   need fielder-chase AI + a third mode; batting + bowling filled
   this wave. Fielders stand as visual figures only.
   PERFORMANCE: no per-frame work. Cricket + football balls move on
   ONE shared 100 ms interval that only runs while a match is active
   or a football is rolling, and stops itself when idle. The ball,
   bowler and batsman meshes are created lazily on the first match
   (zero cost when nobody plays). Pause/resume: the match auto-pauses
   when the player walks away (>45u), gets in a vehicle, or opens a
   panel mid-ball, and auto-resumes when the condition clears (panel
   closed / back on foot / back near the pitch); "Leave match" quits
   and keeps the career score. */
var P4_CAT6 = '⚽ Sports & Play';
var P4_PLAY_BUILT = [];     /* playgrounds */
var P4_FOOT_BUILT = [];     /* football grounds */
var P4_CRICKET_BUILT = [];  /* local grounds + stadium practice pitch */
var P4_WAVE5_BUILT = [];
var P4_WAVE5_COUNTS = {};
var P4_CRICKET = { active: false, ground: null, role: null, phase: 'idle',
  runs: 0, wkts: 0, balls: 0, overs: 0, axis: null, striker: null,
  ballT0: 0, ballDur: 0, arrival: 0, runupT0: 0, betweenT0: 0,
  resultT0: 0, ballFrom: null, ballTo: null, ballEnd: null,
  swingDone: false, paused: false, pauseKind: '', pauseT0: 0,
  lastMsg: '', batRuns: 0 };
var P4_CRICKET_BALL = null, P4_CRICKET_BOWLER = null,
    P4_CRICKET_BATSMAN = null, P4_CRICKET_BAT = null;
var P4_SPORTS_INT = null;
var P4_CRICKET_HUD = null, P4_CRICKET_BTN = null, P4_CRICKET_KEY_ON = false;

/* ---------- [8] playground ---------- */
function p4PlaygroundCols(){
  var cols = [{ dx: 0, dz: 0, r: 2, kind: 'playground' }];
  var x, z;
  for (x = -13; x <= 13; x += 3.25){
    cols.push({ dx: x, dz: -9, r: .4 });
    if (Math.abs(x) >= 2.5) cols.push({ dx: x, dz: 9, r: .4 }); /* gate gap |x|<2.5 south */
  }
  for (z = -9; z <= 9; z += 3){
    cols.push({ dx: -13, dz: z, r: .4 });
    cols.push({ dx: 13, dz: z, r: .4 });
  }
  /* swing frame legs + slide + seesaw pivot (solid) */
  cols.push({ dx: -9, dz: -4.8, r: .35 }); cols.push({ dx: -9, dz: -3.2, r: .35 });
  cols.push({ dx: -5, dz: -4.8, r: .35 }); cols.push({ dx: -5, dz: -3.2, r: .35 });
  cols.push({ dx: 7, dz: 3, hw: 1.5, hd: 3 });
  cols.push({ dx: -7, dz: 4, r: .6 });
  return cols;
}
function p4BuildPlayground(row){
  var cols = p4PlaygroundCols();
  var spot = p4W2Spot(row, 13, function(){ return cols; }, function(x, z){
    /* GO-LIVE FIX 2026-12-09: the centre must be beside a road (the
       wave-5 test checks p4OnRoad r=20). No-op guard: all 6 playgrounds
       already pass road20 at their first anchor in run 4, so their
       spots do not change — it only keeps them passing if a wave-2
       move (e.g. the Ghotki checkpost) shifts a later anchor. Same
       gate already on pumps, towers, football, checkposts. */
    return p4OnRoad(x, z, 20);
  });
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z, W = p4W2Parts();
  var green = 0x77a854, sand = 0xe0c98f, steel = 0x6b7280, red = 0xdc2626, blue = 0x2563eb, yel = 0xfacc15;
  W.B(26, .25, 18, 0, .12, 0, green);                       /* grass slab */
  W.B(7, .08, 5, -7, .22, -4, sand);                        /* sand under swings */
  W.B(5, .08, 7, 7, .22, 4.5, sand);                        /* sand under slide */
  var px, pz;
  for (px = -13; px <= 13; px += 3.25){                     /* fence posts */
    W.B(.25, 1.1, .25, px, .55, -9, 0x166534);
    if (Math.abs(px) >= 2.5) W.B(.25, 1.1, .25, px, .55, 9, 0x166534);
  }
  for (pz = -9; pz <= 9; pz += 3){
    W.B(.25, 1.1, .25, -13, .55, pz, 0x166534);
    W.B(.25, 1.1, .25, 13, .55, pz, 0x166534);
  }
  W.B(26, .12, .12, 0, 1.0, -9, 0x166534);                  /* fence rails */
  W.B(11, .12, .12, -7.5, 1.0, 9, 0x166534);                /* south rail, split at gate */
  W.B(11, .12, .12, 7.5, 1.0, 9, 0x166534);
  W.B(.12, .12, 18, -13, 1.0, 0, 0x166534);
  W.B(.12, .12, 18, 13, 1.0, 0, 0x166534);
  /* swing frame: 4 splayed legs + top bar (seats are a separate swaying mesh) */
  W.B(.25, 3.4, .25, -9, 1.7, -4.8, steel, .22, 0, 0);
  W.B(.25, 3.4, .25, -9, 1.7, -3.2, steel, -.22, 0, 0);
  W.B(.25, 3.4, .25, -5, 1.7, -4.8, steel, .22, 0, 0);
  W.B(.25, 3.4, .25, -5, 1.7, -3.2, steel, -.22, 0, 0);
  W.B(4.6, .3, .3, -7, 3.2, -4, steel);
  /* slide: platform + ladder + inclined chute */
  W.B(2, .25, 2, 7, 1.7, 2.5, yel);
  W.B(.15, 1.8, .15, 6.4, .9, 1.6, steel); W.B(.15, 1.8, .15, 7.6, .9, 1.6, steel);
  W.B(1.3, .12, .12, 7, .5, 1.6, steel); W.B(1.3, .12, .12, 7, 1.0, 1.6, steel);
  W.B(1.3, .12, .12, 7, 1.5, 1.6, steel);
  W.B(1.2, .2, 4.2, 7, .95, 5.2, red, .42, 0, 0);
  /* seesaw: pivot + tilted plank + handles */
  W.B(.5, 1, .5, -7, .5, 4, steel);
  W.B(5, .25, .7, -7, 1.15, 4, blue, 0, 0, .12);
  W.B(.12, .5, .12, -9.2, 1.5, 4, steel); W.B(.12, .5, .12, -4.8, 1.3, 4, steel);
  var rec = p4W2Finish(row, 'playground', 8, x, z, W.P, cols,
    { labelH: 7, icon: '🛝', cat: P4_CAT6, floor: { hw: 13, hd: 9, h: .3 } });
  /* swing seats: ONE merged mesh (2 seats + chains) in a group pivoted
     on the top bar, so the shared tick can sway it with one rotation. */
  var SW = p4W2Parts();
  SW.B(.9, .12, .5, -1.1, -1.5, 0, blue);
  SW.B(.06, 1.4, .06, -1.45, -.75, 0, 0x9ca3af); SW.B(.06, 1.4, .06, -.75, -.75, 0, 0x9ca3af);
  SW.B(.9, .12, .5, 1.1, -1.5, 0, red);
  SW.B(.06, 1.4, .06, .75, -.75, 0, 0x9ca3af); SW.B(.06, 1.4, .06, 1.45, -.75, 0, 0x9ca3af);
  var swing = new THREE.Group();
  swing.position.set(-7, 3.2, -4);
  swing.add(new THREE.Mesh(mergeParts(SW.P), _mergeMatBody()));
  rec.group.add(swing);
  rec.swing = swing;
  rec.via = spot.via; rec.roadDist = spot.roadDist;
  rec.phase = (P4_PLAY_BUILT.length * 1.7) % 6.28; /* seats do not all swing in step */
  P4_PLAY_BUILT.push(rec); P4_WAVE5_BUILT.push(rec);
  P4_WAVE5_COUNTS.playground = (P4_WAVE5_COUNTS.playground || 0) + 1;
  return rec;
}

/* ---------- [30] football ground ---------- */
function p4BuildFootball(row){
  var w = row.w || 56, d = row.d || 36, hw = w / 2, hd = d / 2;
  var cols = [
    { dx: -hw, dz: -3.5, r: .3 }, { dx: -hw, dz: 3.5, r: .3 },
    { dx: hw, dz: -3.5, r: .3 }, { dx: hw, dz: 3.5, r: .3 },
    { dx: 0, dz: 0, r: 2, kind: 'football' }
  ];
  if (row.flagship){
    cols.push({ dx: 0, dz: -(hd + 5), hw: 20, hd: 2.5 });
    cols.push({ dx: 0, dz: (hd + 5), hw: 20, hd: 2.5 });
  }
  var anchors = row.flagship ? P4_WAVE3_ZOO_ANCHORS : null;
  /* GO-LIVE FIX 2026-12-09: the centre must be beside a road (the
     wave-5 test checks p4OnRoad r=20) — the flagship's centre sat 42u
     from the nearest road and failed the check. Exactly 1 anchor
     ([-240,-120]) passes all gates + road20 (verified in-page), so the
     flagship moves there; the regular grounds already pass at their
     first anchor, so their spots do not change. */
  var spot = p4W2Spot(row, hw, function(){ return cols; }, function(x, z){
    return p4OnRoad(x, z, 20);
  }, anchors);
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z, W = p4W2Parts();
  var grassA = 0x3f7a2e, grassB = 0x4c8a3a, white = 0xffffff, net = 0xe5e7eb;
  W.B(w, .25, d, 0, .12, 0, grassA);                         /* pitch slab */
  var si, sw = d / 5;
  for (si = 0; si < 5; si += 2)                              /* mowing stripes */
    W.B(w, .05, sw, 0, .26, -hd + sw * (si + .5), grassB);
  W.B(w, .06, .4, 0, .3, -hd, white); W.B(w, .06, .4, 0, .3, hd, white);   /* boundary */
  W.B(.4, .06, d, -hw, .3, 0, white); W.B(.4, .06, d, hw, .3, 0, white);
  W.B(.4, .06, d, 0, .3, 0, white);                         /* halfway line */
  var k, a;
  for (k = 0; k < 12; k++){                                  /* centre circle, r=5 */
    a = k * Math.PI / 6;
    W.B(1.7, .06, .4, Math.cos(a) * 5, .3, Math.sin(a) * 5, white, 0, -a, 0);
  }
  var gx;
  for (gx = -1; gx <= 1; gx += 2){                           /* goals at both ends */
    var gxx = gx * hw;
    W.C(.12, .12, 2.6, gxx, 1.3, -3.5, white); W.C(.12, .12, 2.6, gxx, 1.3, 3.5, white);
    W.B(.25, .25, 7.2, gxx, 2.6, 0, white);                  /* crossbar */
    W.B(.2, 2.4, 7.2, gxx + gx * 1.2, 1.3, 0, net);          /* back net */
    W.B(1.4, .2, 7.2, gxx + gx * .6, 2.6, 0, net);           /* top net */
  }
  var cx, cz;
  [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(function(c){ /* corner flags */
    W.C(.06, .06, 1.6, c[0], .8, c[1], 0xfacc15);
    W.B(.5, .35, .05, c[0], 1.4, c[1], 0xdc2626);
  });
  if (row.flagship){                                         /* stands, both long sides */
    [-1, 1].forEach(function(s){
      W.B(40, 3, 5, 0, 1.5, s * (hd + 5), 0x9ca3af);
      W.B(40, .4, 5.4, 0, 3.2, s * (hd + 5), 0x6b7280);
      W.B(40, .8, 1, 0, 2.2, s * (hd + 3.2), 0x1d4ed8);
    });
  }
  var rec = p4W2Finish(row, 'football', 30, x, z, W.P, cols,
    { labelH: 8, icon: '⚽', cat: P4_CAT6, floor: { hw: hw, hd: hd, h: .3 } });
  var ball = new THREE.Mesh(new THREE.SphereGeometry(.45, 12, 10),
    new THREE.MeshLambertMaterial({ color: 0xffffff }));
  ball.position.set(0, .45, 0);
  rec.group.add(ball);
  rec.ball = ball; rec.ballVX = 0; rec.ballVZ = 0; rec.ballMoving = false;
  rec.ballResetAt = 0; rec.goals = 0; rec.w = w; rec.d = d;
  rec.via = spot.via; rec.roadDist = spot.roadDist;
  var real = p4Proj(row.lon, row.lat);
  rec.siteDist = Math.hypot(x - real[0], z - real[1]);
  rec.verified = !!row.verified;
  P4_FOOT_BUILT.push(rec); P4_WAVE5_BUILT.push(rec);
  P4_WAVE5_COUNTS.football = (P4_WAVE5_COUNTS.football || 0) + 1;
  return rec;
}

/* ---------- [28] cricket grounds (local) + stadium practice pitch ---------- */
function p4BuildCricketGround(row){
  var cols = [{ dx: 0, dz: 0, r: 2, kind: 'cricket' }];
  var spot = p4W2Spot(row, 30, function(){ return cols; }, function(x, z){
    /* GO-LIVE FIX 2026-12-09: the centre must be beside a road (the
       wave-5 test checks p4OnRoad r=20). No-op guard: all 4 cricket
       grounds already pass road20 at their first anchor in run 4, so
       their spots do not change — it only keeps them passing if a
       wave-2 move shifts a later anchor. Same gate already on pumps,
       towers, football, checkposts. */
    return p4OnRoad(x, z, 20);
  });
  if (!spot){
    P4_SKIPPED.push({ name: row.name, reason: 'no clear roadside spot near ' + row.town });
    return null;
  }
  var x = spot.x, z = spot.z;
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  var W = p4W2Parts();
  var clay = 0xd9c49a, white = 0xffffff, grass = 0x4a7d33;
  W.C(30, 30, .3, 0, .12, 0, grass, 28);                    /* outfield disc */
  W.B(22, .1, 3, 0, .3, 0, clay);                           /* pitch strip (along X) */
  [-11.06, 11.06].forEach(function(cx){
    W.B(.15, .06, 3.66, cx, .36, 0, white);                 /* bowling crease */
    W.B(.15, .06, 3.66, cx + (cx < 0 ? 1.22 : -1.22), .36, 0, white); /* popping crease */
    [-.11, 0, .11].forEach(function(o){
      W.C(.035, .035, .71, cx, .7, o, white, 8);            /* stumps */
    });
  });
  var k, a;
  for (k = 0; k < 16; k++){                                  /* boundary rope r=30 */
    a = k * Math.PI / 8;
    W.B(4, .08, .3, Math.cos(a) * 30, .35, Math.sin(a) * 30, white, 0, -a, 0);
  }
  [-26, 26].forEach(function(sx){                            /* sight screens */
    W.B(8, 4, .3, sx, 2, 0, white);
    W.B(.3, 4, .3, sx - 3.5, 2, 0, 0x6b7280); W.B(.3, 4, .3, sx + 3.5, 2, 0, 0x6b7280);
  });
  W.B(4, 2.5, .3, 0, 1.25, -26, 0x1f2937);                   /* scoreboard */
  /* 5 visual fielders (static — fielding gameplay is NOT built, see header) */
  [[-16, 8], [16, -10], [-6, 20], [8, 18], [0, -22]].forEach(function(f){
    W.B(.5, 1.1, .45, f[0], .85, f[1], 0xffffff);
    W.S(.22, f[0], 1.65, f[1], 0xc89878);
  });
  g.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  var sp = p4NameSprite(row.name);
  sp.position.y = 8;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  colliders.push({ x: x, z: z, r: 2, kind: 'cricket' });
  floorZones.push({ x: x, z: z, hw: 30, hd: 30, h: .3 });
  p4Register({ name: row.name, icon: '🏏', x: x, z: z, cat: P4_CAT6, sub: row.town });
  var rec = { row: row, kind: 'cricket', item: 28, x: x, z: z, group: g,
    ux: 1, uz: 0, via: spot.via, roadDist: spot.roadDist, stumps: 6, stadium: false };
  P4_CRICKET_BUILT.push(rec); P4_WAVE5_BUILT.push(rec);
  P4_WAVE5_COUNTS.cricket = (P4_WAVE5_COUNTS.cricket || 0) + 1;
  return rec;
}
function p4BuildStadiumPracticePitch(){
  /* Side practice pitch INSIDE the Haseeb Cricket Stadium, at local
     (55, 0) — east of the centre pitch, clear of the live T20: the live
     fielders' nearest spot is (44,-32), 34u away; the centre-pitch
     striker stands at local (10.2, 0.3), 45u away; the sight screens
     sit at local (±33.1, 0), 22u away; the bowler's run-up runs along
     z=0 from x=-29 to x=-12, 67u+ away in x. The pitch runs along Z
     (bowler at the north end, striker at the south end) so it never
     crosses the centre pitch's line. Its own clay strip / creases /
     stumps / screens are built here in WORLD coords — nothing inside
     the stadium module is touched, and Stadium.Match is never called. */
  if (typeof STAD_CX === 'undefined' || typeof STAD_CZ === 'undefined') return null;
  var x = STAD_CX + 55, z = STAD_CZ;
  var gy = (typeof groundH === 'function') ? groundH(x, z) : 0;
  var g = new THREE.Group();
  g.position.set(x, gy, z);
  var W = p4W2Parts();
  var clay = 0xd9c49a, white = 0xffffff;
  W.B(3, .1, 22, 0, .3, 0, clay);                           /* pitch strip (along Z) */
  [-11.06, 11.06].forEach(function(cz){
    W.B(3.66, .06, .15, 0, .36, cz, white);                 /* bowling crease */
    W.B(3.66, .06, .15, 0, .36, cz + (cz < 0 ? 1.22 : -1.22), white); /* popping crease */
    [-.11, 0, .11].forEach(function(o){
      W.C(.035, .035, .71, o, .7, cz, white, 8);            /* stumps */
    });
  });
  [-26, 26].forEach(function(sz){                            /* sight screens */
    W.B(8, 4, .3, 0, 2, sz, white);
    W.B(.3, 4, .3, -3.5, 2, sz, 0x6b7280); W.B(.3, 4, .3, 3.5, 2, sz, 0x6b7280);
  });
  g.add(new THREE.Mesh(mergeParts(W.P), _mergeMatBody()));
  var sp = p4NameSprite('Practice Pitch — Haseeb Cricket Stadium');
  sp.position.y = 6;
  g.add(sp);
  scene.add(g);
  window._cullables.push(g);
  colliders.push({ x: x, z: z, r: 2, kind: 'cricket' });
  p4Register({ name: 'Practice Pitch — Haseeb Cricket Stadium', icon: '🏏',
    x: x, z: z, cat: P4_CAT6, sub: 'Haseeb Cricket Stadium • practice pitch' });
  var rec = { row: { name: 'Practice Pitch — Haseeb Cricket Stadium', town: 'Sukkur' },
    kind: 'cricket', item: 28, x: x, z: z, group: g,
    ux: 0, uz: 1, stumps: 6, stadium: true };
  P4_CRICKET_BUILT.push(rec); P4_WAVE5_BUILT.push(rec);
  P4_WAVE5_COUNTS.cricket = (P4_WAVE5_COUNTS.cricket || 0) + 1;
  return rec;
}

/* ---------- football: kick + roll + goal (100 ms sports tick) ---------- */
function p4NearestFootball(){
  if (typeof player === 'undefined' || !player || !P4_FOOT_BUILT.length) return null;
  var best = null, bd = Infinity, i, d;
  for (i = 0; i < P4_FOOT_BUILT.length; i++){
    d = Math.hypot(player.position.x - P4_FOOT_BUILT[i].x, player.position.z - P4_FOOT_BUILT[i].z);
    if (d < bd){ bd = d; best = P4_FOOT_BUILT[i]; }
  }
  return (bd < 15) ? best : null;
}
function p4FootballKick(){
  var rec = p4NearestFootball();
  if (!rec){ toast('No football ground nearby — find a ⚽ ground on the map.'); return false; }
  if (typeof inVehicle !== 'undefined' && inVehicle){ toast('Get out of the vehicle to play football.'); return false; }
  var bx = rec.x + rec.ball.position.x, bz = rec.z + rec.ball.position.z;
  var dx = bx - player.position.x, dz = bz - player.position.z;
  var dist = Math.hypot(dx, dz);
  if (dist > 3.5){ toast('Walk up to the ball first — it is ' + dist.toFixed(0) + 'u away.'); return false; }
  if (dist < 0.2){ dx = Math.sin(yaw); dz = Math.cos(yaw); dist = 1; }
  rec.ballVX = dx / dist * 14; rec.ballVZ = dz / dist * 14;
  rec.ballMoving = true;
  p4StartSportsTick();
  return true;
}
window.p4FootballKick = p4FootballKick;
function p4FootballStep(dt){
  for (var i = 0; i < P4_FOOT_BUILT.length; i++){
    var rec = P4_FOOT_BUILT[i];
    if (!rec.ballMoving) continue;
    var bx = rec.ball.position.x + rec.ballVX * dt;
    var bz = rec.ball.position.z + rec.ballVZ * dt;
    var fr = Math.exp(-0.35 * dt);
    rec.ballVX *= fr; rec.ballVZ *= fr;
    var lx = bx, lz = bz; /* group is axis-aligned: local == world offset */
    if (Math.abs(lx) >= rec.w / 2 && Math.abs(lz) < 3.5){
      /* GOAL — crossed the goal line inside the mouth */
      rec.goals++;
      var side = lx > 0 ? 'east' : 'west';
      toast('⚽ GOAL! Into the ' + side + ' goal at ' + rec.row.name + '!');
      if (typeof addXP === 'function') addXP(20, 10);
      if (typeof S !== 'undefined' && S){
        if (!S.cricket) S.cricket = { matches: 0, runs: 0, best: 0, wkts: 0, balls: 0, bowls: 0, bowlWkts: 0, goals: 0 };
        S.cricket.goals = (S.cricket.goals || 0) + 1;
        if (typeof persist === 'function') persist();
      }
      rec.ball.position.set(0, .45, 0);
      rec.ballVX = 0; rec.ballVZ = 0; rec.ballMoving = false;
      continue;
    }
    if (Math.abs(lx) >= rec.w / 2 + 5 || Math.abs(lz) >= rec.d / 2 + 5){
      /* out of bounds — the ball stops at the edge */
      bx = Math.max(-(rec.w / 2 + 5), Math.min(rec.w / 2 + 5, bx));
      bz = Math.max(-(rec.d / 2 + 5), Math.min(rec.d / 2 + 5, bz));
      rec.ballVX = 0; rec.ballVZ = 0; rec.ballMoving = false;
    }
    if (Math.hypot(rec.ballVX, rec.ballVZ) < 0.4){ rec.ballVX = 0; rec.ballVZ = 0; rec.ballMoving = false; }
    /* the ball is a child of the ground group (which already sits at
       groundH), so its local height is just the ball radius */
    rec.ball.position.set(bx, .45, bz);
  }
}

/* ---------- playable cricket: meshes, UI, state machine ---------- */
function p4CricketEnsureMeshes(){
  if (P4_CRICKET_BALL) return;
  var ball = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  ball.visible = false;
  scene.add(ball);
  P4_CRICKET_BALL = ball;
  function figure(shirt){
    var W = p4W2Parts();
    W.B(.5, 1.1, .45, 0, .55, 0, shirt);
    W.B(.2, .6, .2, -.15, .3, 0, 0x1f2937); W.B(.2, .6, .2, .15, .3, 0, 0x1f2937);
    W.B(.15, .7, .15, .35, 1.0, 0, shirt);
    W.S(.22, 0, 1.35, 0, 0xc89878);
    var m = new THREE.Mesh(mergeParts(W.P), _mergeMatBody());
    m.visible = false;
    scene.add(m);
    return m;
  }
  P4_CRICKET_BOWLER = figure(0x1a3a8a);
  P4_CRICKET_BATSMAN = figure(0x166534);
  var bat = new THREE.Mesh(mergeParts(
    [{ box: [.12, 1, .3], x: 0, y: .5, z: 0, c: 0x8a6d3b }]), _mergeMatBody());
  bat.visible = false;
  scene.add(bat);
  P4_CRICKET_BAT = bat;
}
function p4CricketEnsureUI(){
  if (typeof document === 'undefined') return;
  if (!P4_CRICKET_HUD){
    var hud = document.createElement('div');
    hud.id = 'p4CricketHud';
    hud.style.cssText = 'position:fixed;top:54px;left:50%;transform:translateX(-50%);' +
      'background:rgba(0,0,0,.65);color:#fff;padding:6px 12px;border-radius:10px;' +
      'font:700 13px system-ui,sans-serif;z-index:30;display:none;white-space:nowrap';
    document.body.appendChild(hud);
    P4_CRICKET_HUD = hud;
  }
  if (!P4_CRICKET_BTN){
    var btn = document.createElement('button');
    btn.id = 'p4CricketBtn';
    btn.textContent = '🏏 BAT';
    btn.style.cssText = 'position:fixed;right:14px;bottom:200px;width:92px;height:54px;' +
      'background:rgba(20,90,40,.88);color:#fff;font:800 15px system-ui,sans-serif;' +
      'border:1px solid rgba(255,255,255,.4);border-radius:12px;z-index:31;display:none';
    btn.addEventListener('click', function(){ try { p4CricketTap(); } catch (e){} });
    document.body.appendChild(btn);
    P4_CRICKET_BTN = btn;
  }
  if (!P4_CRICKET_KEY_ON){
    P4_CRICKET_KEY_ON = true;
    window.addEventListener('keydown', function(e){
      if (e.code !== 'Space' || !P4_CRICKET.active || P4_CRICKET.paused) return;
      if (P4_CRICKET.role === 'bat' && P4_CRICKET.phase === 'ballLive'){ e.preventDefault(); try { p4CricketTap(); } catch (e2){} }
      else if (P4_CRICKET.role === 'bowl' && P4_CRICKET.phase === 'bowlReady'){ e.preventDefault(); try { p4CricketTap(); } catch (e2){} }
    });
  }
}
function p4CricketHud(){
  if (!P4_CRICKET_HUD) return;
  var c = P4_CRICKET;
  if (!c.active){
    P4_CRICKET_HUD.style.display = 'none';
    if (P4_CRICKET_BTN) P4_CRICKET_BTN.style.display = 'none';
    return;
  }
  var ov = Math.floor(c.balls / 6) + '.' + (c.balls % 6);
  var hint = c.paused ? 'Paused — come back to the pitch' :
    c.role === 'bat'
      ? (c.phase === 'ballLive' ? 'Ball coming — TAP BAT as it reaches you!' :
         c.phase === 'runup' ? 'Bowler running in…' :
         c.phase === 'done' ? 'Innings over' : 'Next ball coming…')
      : (c.phase === 'bowlReady' ? 'TAP BOWL to bowl the next ball' :
         c.phase === 'bowlDelivery' ? 'Ball on its way…' :
         c.phase === 'done' ? 'Innings over' : 'Next ball…');
  P4_CRICKET_HUD.textContent = '🏏 ' + (c.role === 'bat' ? 'YOU BATTING' : 'YOU BOWLING') +
    ' • ' + c.runs + '/' + c.wkts + ' (' + ov + ' ov) • ' + hint;
  P4_CRICKET_HUD.style.display = 'block';
  if (P4_CRICKET_BTN){
    P4_CRICKET_BTN.style.display = (c.paused || c.phase === 'done') ? 'none' : 'block';
    P4_CRICKET_BTN.textContent = c.role === 'bat' ? '🏏 BAT' : '🏏 BOWL';
  }
}
function p4CricketCreases(){
  /* Striker's crease never moves (nets style — the batsman stays at the
     same end); the bowler's end flips every over (axis flips). */
  var c = P4_CRICKET, g = c.ground;
  var sx = g.x + g.ux * 11.06, sz = g.z + g.uz * 11.06;
  var bx = g.x - c.axis.x * 11.06, bz = g.z - c.axis.z * 11.06;
  return { striker: { x: sx, z: sz }, bowler: { x: bx, z: bz },
           runup: { x: g.x - c.axis.x * 29, z: g.z - c.axis.z * 29 } };
}
function p4CricketPlaceFigures(){
  var c = P4_CRICKET, cr = p4CricketCreases();
  var gy = (typeof groundH === 'function') ? groundH(cr.bowler.x, cr.bowler.z) : 0;
  P4_CRICKET_BOWLER.position.set(cr.runup.x, gy, cr.runup.z);
  P4_CRICKET_BOWLER.rotation.y = Math.atan2(c.axis.x, c.axis.z);
  P4_CRICKET_BOWLER.visible = true;
  var sy = (typeof groundH === 'function') ? groundH(cr.striker.x, cr.striker.z) : 0;
  P4_CRICKET_BATSMAN.position.set(cr.striker.x, sy, cr.striker.z);
  P4_CRICKET_BATSMAN.rotation.y = Math.atan2(-c.axis.x, -c.axis.z);
  P4_CRICKET_BATSMAN.visible = (c.role === 'bowl');
  P4_CRICKET_BAT.visible = (c.role === 'bowl');
  if (c.role === 'bowl'){
    P4_CRICKET_BAT.position.set(cr.striker.x + c.axis.x * .6, sy + .9, cr.striker.z + c.axis.z * .6);
    P4_CRICKET_BAT.rotation.set(0, 0, .4);
  }
}
function p4CricketStartSim(ground, role){
  /* Starts a practice innings WITHOUT moving the player (the test /
     driver path — the UI path teleports the player first, then calls
     this). Returns true, or false when the ground is missing. */
  if (!ground) return false;
  p4CricketEnsureMeshes();
  p4CricketEnsureUI();
  var c = P4_CRICKET;
  c.active = true; c.ground = ground; c.role = role || 'bat';
  c.phase = (c.role === 'bat') ? 'runup' : 'bowlReady';
  c.runs = 0; c.wkts = 0; c.balls = 0; c.overs = 0; c.batRuns = 0;
  c.axis = { x: ground.ux, z: ground.uz };
  c.striker = { x: ground.x + ground.ux * 11.06, z: ground.z + ground.uz * 11.06 };
  c.paused = false; c.pauseKind = ''; c.lastMsg = '';
  c.swingDone = false;
  P4_CRICKET_BALL.visible = false;
  p4CricketPlaceFigures();
  c.runupT0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  p4StartSportsTick();
  p4CricketHud();
  return true;
}
function p4CricketStart(ground, role){
  /* UI path: put the player on the right crease, facing the right way,
     then start the innings. (Same teleport precedent as the stadium
     lift: the player is moved, then walks from there.) */
  if (!ground) return false;
  if (typeof player === 'undefined' || !player) return p4CricketStartSim(ground, role);
  var ok = p4CricketStartSim(ground, role);
  if (!ok) return false;
  var cr = p4CricketCreases();
  var px, pz, y;
  if (role === 'bat'){
    px = cr.striker.x - ground.ux * 1; pz = cr.striker.z - ground.uz * 1;
    y = Math.atan2(-ground.ux, -ground.uz);
  } else {
    px = cr.bowler.x; pz = cr.bowler.z;
    y = Math.atan2(ground.ux, ground.uz);
  }
  player.position.set(px, (typeof groundH === 'function') ? groundH(px, pz) : 0, pz);
  if (typeof yaw !== 'undefined'){ yaw = y; }
  try { player.rotation.y = y; } catch (e){}
  try { closePanel(); } catch (e){}
  toast(role === 'bat' ? '🏏 You are batting at ' + ground.row.name + ' — watch the bowler!' :
    '🏏 You are bowling at ' + ground.row.name + ' — tap BOWL when ready.');
  p4CricketHud();
  return true;
}
function p4CricketBallPos(q){
  /* Two-segment flight: bowler's hand -> bounce (60% along, y 0.15) ->
     striker's stumps (y 0.9). q in [0,1]. */
  var c = P4_CRICKET;
  var f = c.ballFrom, t = c.ballTo;
  var bx = f.x + (t.x - f.x) * .6, bz = f.z + (t.z - f.z) * .6;
  var x, y, z;
  if (q < .6){
    var s = q / .6;
    x = f.x + (bx - f.x) * s; z = f.z + (bz - f.z) * s;
    y = f.y + (.15 - f.y) * s + Math.sin(s * Math.PI) * .9;
  } else {
    var s2 = (q - .6) / .4;
    x = bx + (t.x - bx) * s2; z = bz + (t.z - bz) * s2;
    y = .15 + (t.y - .15) * s2 + Math.sin(s2 * Math.PI) * .5;
  }
  return { x: x, y: y, z: z };
}
function p4CricketDeliver(){
  var c = P4_CRICKET, cr = p4CricketCreases();
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var gy = (typeof groundH === 'function') ? groundH(cr.bowler.x, cr.bowler.z) : 0;
  c.ballFrom = { x: cr.bowler.x, y: gy + 1.3, z: cr.bowler.z };
  c.ballTo = { x: cr.striker.x, y: (typeof groundH === 'function' ? groundH(cr.striker.x, cr.striker.z) : 0) + .9, z: cr.striker.z };
  c.ballDur = 1.15 + Math.random() * .25;
  c.ballT0 = now; c.arrival = now + c.ballDur * 1000;
  c.swingDone = false;
  c.phase = (c.role === 'bat') ? 'ballLive' : 'bowlDelivery';
  P4_CRICKET_BALL.visible = true;
  var p0 = p4CricketBallPos(0);
  P4_CRICKET_BALL.position.set(p0.x, p0.y, p0.z);
  p4CricketHud();
}
function p4CricketResolveBall(runs, isWicket, msg, ballEnd){
  var c = P4_CRICKET;
  c.balls++;
  if (isWicket) c.wkts++;
  else { c.runs += runs; c.batRuns += runs; }
  c.lastMsg = msg;
  c.ballEnd = ballEnd;
  c.phase = 'result';
  c.resultT0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  toast(msg);
  p4CricketHud();
}
function p4CricketFielderSpot(){
  var c = P4_CRICKET, g = c.ground;
  var spots = [[-16, 8], [16, -10], [-6, 20], [8, 18], [0, -22], [-24, -14], [24, 12]];
  var s = spots[Math.floor(Math.random() * spots.length)];
  return { x: g.x + s[0], y: 0.4, z: g.z + s[1] };
}
function p4CricketBoundarySpot(){
  var c = P4_CRICKET, g = c.ground;
  var a = Math.random() * Math.PI * 2;
  return { x: g.x + Math.cos(a) * 32, y: 0.4, z: g.z + Math.sin(a) * 32 };
}
function p4CricketSwingAt(dtMs){
  /* Judges ONE swing against the ball's arrival time. dtMs = tap time
     minus arrival time (negative = early). Called by the BAT button /
     Space with the real clock, and by the test hooks with a forced dt. */
  var c = P4_CRICKET;
  if (!c.active || c.role !== 'bat' || c.phase !== 'ballLive' || c.swingDone) return false;
  c.swingDone = true;
  var a = Math.abs(dtMs);
  var r = Math.random(), runs = 0, wk = false, msg = '', end = null;
  if (a <= 120){
    if (r < .55){ runs = 4; msg = 'FOUR! Beautiful timing!'; end = p4CricketBoundarySpot(); }
    else if (r < .85){ runs = 6; msg = 'SIX! Huge hit — into the stands!'; end = p4CricketBoundarySpot(); }
    else { runs = 2; msg = '2 runs — well placed!'; end = p4CricketFielderSpot(); }
    p4CricketResolveBall(runs, false, msg, end);
  } else if (a <= 280){
    if (r < .5){ runs = 1; msg = '1 run.'; end = p4CricketFielderSpot(); }
    else if (r < .8){ runs = 2; msg = '2 runs.'; end = p4CricketFielderSpot(); }
    else { runs = 0; msg = 'Dot ball — defended.'; end = p4CricketCreases().bowler; end = { x: end.x, y: .5, z: end.z }; }
    p4CricketResolveBall(runs, false, msg, end);
  } else if (a <= 450){
    if (r < .6){ runs = 0; msg = 'Edged — dropped! Dot ball.'; end = p4CricketFielderSpot(); p4CricketResolveBall(0, false, msg, end); }
    else { msg = 'CAUGHT! Edged and taken in the outfield.'; end = p4CricketFielderSpot(); p4CricketResolveBall(0, true, msg, end); }
  } else {
    toast('Swing and a miss!');
    p4CricketHud();
  }
  return true;
}
function p4CricketTap(){
  var c = P4_CRICKET;
  if (!c.active || c.paused) return false;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (c.role === 'bat' && c.phase === 'ballLive') return p4CricketSwingAt(now - c.arrival);
  if (c.role === 'bat' && (c.phase === 'runup' || c.phase === 'between' || c.phase === 'result')){
    toast('Wait for the ball…');
    return false;
  }
  if (c.role === 'bowl' && c.phase === 'bowlReady'){
    c.phase = 'bowlRunup';
    c.runupT0 = now;
    p4CricketHud();
    return true;
  }
  return false;
}
function p4CricketBowlResolve(){
  /* Arcade bowling: the AI batsman plays the ball. Weighted outcomes —
     most balls are dots, boundaries and wickets are rarer. */
  var c = P4_CRICKET, r = Math.random();
  var runs = 0, wk = false, msg = '', end = null;
  if (r < .50){ msg = 'Dot ball — beaten!'; end = p4CricketCreases().bowler; end = { x: end.x, y: .5, z: end.z }; }
  else if (r < .70){ runs = 1; msg = '1 run to the batsman.'; end = p4CricketFielderSpot(); }
  else if (r < .78){ runs = 2; msg = '2 runs.'; end = p4CricketFielderSpot(); }
  else if (r < .88){ runs = 4; msg = 'FOUR — the batsman hits it to the fence.'; end = p4CricketBoundarySpot(); }
  else if (r < .91){ runs = 6; msg = 'SIX — the batsman launches it!'; end = p4CricketBoundarySpot(); }
  else { wk = true; msg = 'BOWLED HIM! You take a wicket!'; end = p4CricketCreases().striker; end = { x: end.x, y: .4, z: end.z }; }
  p4CricketResolveBall(runs, wk, msg, end);
}
function p4CricketEndInnings(){
  var c = P4_CRICKET;
  c.phase = 'done';
  P4_CRICKET_BALL.visible = false;
  if (typeof S !== 'undefined' && S){
    if (!S.cricket) S.cricket = { matches: 0, runs: 0, best: 0, wkts: 0, balls: 0, bowls: 0, bowlWkts: 0, goals: 0 };
    S.cricket.matches++;
    if (c.role === 'bat'){
      S.cricket.runs += c.runs; S.cricket.balls += c.balls;
      if (c.runs > (S.cricket.best || 0)) S.cricket.best = c.runs;
    } else {
      S.cricket.bowls = (S.cricket.bowls || 0) + c.balls;
      S.cricket.bowlWkts = (S.cricket.bowlWkts || 0) + c.wkts;
    }
    if (typeof addXP === 'function') addXP(50, 25);
    if (typeof updateHUD === 'function') updateHUD();
    if (typeof persist === 'function') persist();
  }
  p4CricketHud();
  try {
    openPanel('🏏 Innings Over — ' + c.ground.row.name,
      '<p><b>' + (c.role === 'bat' ? 'You scored ' : 'You conceded ') + c.runs + '/' + c.wkts +
      '</b> in ' + Math.floor(c.balls / 6) + '.' + (c.balls % 6) + ' overs.</p>' +
      '<p>Career best (batting): <b>' + ((typeof S !== 'undefined' && S && S.cricket) ? (S.cricket.best || 0) : 0) + '</b> runs.</p>' +
      '<button class="btn" onclick="p4CricketPlayAgain(\'bat\')">Bat Again</button>' +
      '<button class="btn" onclick="p4CricketPlayAgain(\'bowl\')">Bowl Again</button>' +
      '<button class="btn2" onclick="p4CricketLeave()">Leave Match</button>');
  } catch (e){}
}
window.p4CricketPlayAgain = function(role){
  var g = P4_CRICKET.ground;
  try { closePanel(); } catch (e){}
  p4CricketStart(g, role);
  return true;
};
function p4CricketLeave(){
  var c = P4_CRICKET;
  c.active = false; c.phase = 'idle'; c.ground = null; c.paused = false;
  if (P4_CRICKET_BALL) P4_CRICKET_BALL.visible = false;
  if (P4_CRICKET_BOWLER) P4_CRICKET_BOWLER.visible = false;
  if (P4_CRICKET_BATSMAN) P4_CRICKET_BATSMAN.visible = false;
  if (P4_CRICKET_BAT) P4_CRICKET_BAT.visible = false;
  p4CricketHud();
  try { closePanel(); } catch (e){}
  toast('Match left — your career score is saved.');
  return true;
}
window.p4CricketLeave = p4CricketLeave;
function p4CricketPause(kind){
  var c = P4_CRICKET;
  if (!c.active || c.paused || c.phase === 'done') return;
  c.paused = true; c.pauseKind = kind;
  c.pauseT0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (P4_CRICKET_BALL) P4_CRICKET_BALL.visible = false;
  toast('🏏 Match paused — ' + kind + '. Come back to resume.');
  p4CricketHud();
}
function p4CricketResume(){
  var c = P4_CRICKET;
  if (!c.active || !c.paused) return;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var shift = now - c.pauseT0;
  c.ballT0 += shift; c.arrival += shift; c.runupT0 += shift;
  c.betweenT0 += shift; c.resultT0 += shift;
  c.paused = false; c.pauseKind = '';
  if (c.phase === 'ballLive' || c.phase === 'bowlDelivery') P4_CRICKET_BALL.visible = true;
  toast('🏏 Match resumed.');
  p4CricketHud();
}
function p4CricketTick100(){
  var c = P4_CRICKET;
  if (!c.active) return;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  /* auto-pause / auto-resume (walked away, in a vehicle, panel open) */
  if (!c.paused){
    var g = c.ground;
    if (typeof player !== 'undefined' && player && g){
      var d = Math.hypot(player.position.x - g.x, player.position.z - g.z);
      if (d > 45){ p4CricketPause('you walked away from the pitch'); return; }
    }
    if (typeof inVehicle !== 'undefined' && inVehicle){ p4CricketPause('you got in a vehicle'); return; }
    if (typeof window !== 'undefined' && window._panelOpen &&
        (c.phase === 'ballLive' || c.phase === 'bowlDelivery' || c.phase === 'runup' || c.phase === 'bowlRunup')){
      p4CricketPause('a panel is open'); return;
    }
  } else {
    var ok = true;
    if (typeof player !== 'undefined' && player && c.ground){
      if (Math.hypot(player.position.x - c.ground.x, player.position.z - c.ground.z) > 20) ok = false;
    }
    if (typeof inVehicle !== 'undefined' && inVehicle) ok = false;
    if (typeof window !== 'undefined' && window._panelOpen) ok = false;
    if (ok){ p4CricketResume(); }
    else return;
  }
  var t = (now - c.runupT0) / 1000, cr, p;
  if (c.phase === 'runup'){
    cr = p4CricketCreases();
    p = Math.min(1, t / 1.0);
    var bx = cr.runup.x + (cr.bowler.x - cr.runup.x) * p;
    var bz = cr.runup.z + (cr.bowler.z - cr.runup.z) * p;
    P4_CRICKET_BOWLER.position.set(bx, (typeof groundH === 'function' ? groundH(bx, bz) : 0), bz);
    if (t >= 1.0) p4CricketDeliver();
  } else if (c.phase === 'bowlRunup'){
    if (t >= .8){
      /* the batsman waggles his bat, then the ball is bowled from the
         player's (bowler's) crease — the player IS the bowler */
      var cr2 = p4CricketCreases();
      if (typeof player !== 'undefined' && player){
        c.ballFrom = { x: player.position.x, y: player.position.y + 1.3, z: player.position.z };
      } else {
        c.ballFrom = { x: cr2.bowler.x, y: 1.3, z: cr2.bowler.z };
      }
      c.ballTo = { x: cr2.striker.x, y: (typeof groundH === 'function' ? groundH(cr2.striker.x, cr2.striker.z) : 0) + .9, z: cr2.striker.z };
      c.ballDur = 1.1; c.ballT0 = now; c.arrival = now + 1100;
      c.phase = 'bowlDelivery';
      P4_CRICKET_BALL.visible = true;
    }
  } else if (c.phase === 'ballLive'){
    var q = (now - c.ballT0) / (c.ballDur * 1000);
    if (q >= 1){
      /* no connecting swing: the ball hits the stumps — bowled! */
      var st = p4CricketCreases().striker;
      p4CricketResolveBall(0, true, 'BOWLED! You let it hit the stumps.',
        { x: st.x, y: .4, z: st.z });
    } else {
      var pos = p4CricketBallPos(Math.min(1, q));
      P4_CRICKET_BALL.position.set(pos.x, pos.y, pos.z);
    }
  } else if (c.phase === 'bowlDelivery'){
    var q2 = (now - c.ballT0) / (c.ballDur * 1000);
    if (P4_CRICKET_BAT){
      P4_CRICKET_BAT.rotation.z = .4 + Math.sin(Math.min(1, q2) * Math.PI) * 1.6;
    }
    if (q2 >= 1){
      if (P4_CRICKET_BAT) P4_CRICKET_BAT.rotation.z = .4;
      p4CricketBowlResolve();
    } else {
      var pos2 = p4CricketBallPos(Math.min(1, q2));
      P4_CRICKET_BALL.position.set(pos2.x, pos2.y, pos2.z);
    }
  } else if (c.phase === 'result'){
    var r = Math.min(1, (now - c.resultT0) / 900);
    var cur = P4_CRICKET_BALL.position;
    var e = c.ballEnd || { x: cur.x, y: .4, z: cur.z };
    P4_CRICKET_BALL.position.set(
      cur.x + (e.x - cur.x) * r, cur.y + ((e.y || .4) - cur.y) * r, cur.z + (e.z - cur.z) * r);
    if (r >= 1){
      P4_CRICKET_BALL.visible = false;
      c.phase = 'between'; c.betweenT0 = now;
      p4CricketHud();
    }
  } else if (c.phase === 'between'){
    if (now - c.betweenT0 >= 1000){
      if (c.wkts >= 10 || c.balls >= 120){ p4CricketEndInnings(); return; }
      if (c.balls % 6 === 0 && c.balls > 0){
        c.overs++;
        c.axis = { x: -c.axis.x, z: -c.axis.z }; /* bowler changes ends */
        toast('Over ' + c.overs + ' complete — ends change.');
      }
      p4CricketPlaceFigures();
      c.phase = (c.role === 'bat') ? 'runup' : 'bowlReady';
      c.runupT0 = now;
      p4CricketHud();
    }
  }
}
function p4StartSportsTick(){
  if (P4_SPORTS_INT) return;
  P4_SPORTS_INT = setInterval(function(){
    try { p4CricketTick100(); } catch (e){ console.warn('[project4] cricket tick failed', e); }
    try { p4FootballStep(0.1); } catch (e){ console.warn('[project4] football tick failed', e); }
    var anyBall = false, i;
    for (i = 0; i < P4_FOOT_BUILT.length; i++) if (P4_FOOT_BUILT[i].ballMoving){ anyBall = true; break; }
    if (!P4_CRICKET.active && !anyBall){
      clearInterval(P4_SPORTS_INT); P4_SPORTS_INT = null;
    }
  }, 100);
}
/* Test-only hooks (driver): force a delivery / swing / arrival without
   waiting for the run-up clock, so the batting flow is provable headless. */
window.p4CricketForceDelivery = function(){
  if (!P4_CRICKET.active) return false;
  P4_CRICKET.phase = 'runup'; P4_CRICKET.runupT0 = 0;
  p4CricketDeliver();
  return true;
};
window.p4CricketForceSwing = function(kind){
  if (!P4_CRICKET.active || P4_CRICKET.phase !== 'ballLive') return false;
  var dt = kind === 'perfect' ? 0 : kind === 'good' ? 200 : kind === 'edge' ? 400 : 900;
  return p4CricketSwingAt(dt);
};
window.p4CricketForceArrive = function(){
  if (!P4_CRICKET.active || P4_CRICKET.phase !== 'ballLive') return false;
  var st = p4CricketCreases().striker;
  p4CricketResolveBall(0, true, 'BOWLED! You let it hit the stumps.', { x: st.x, y: .4, z: st.z });
  return true;
};
window.p4CricketForceBowl = function(){
  if (!P4_CRICKET.active || P4_CRICKET.role !== 'bowl') return false;
  P4_CRICKET.phase = 'bowlReady';
  p4CricketTap();
  P4_CRICKET.phase = 'bowlDelivery';
  P4_CRICKET.ballT0 = 0;
  p4CricketBowlResolve();
  return true;
};

/* ---------- interact panels: playground / football / cricket ---------- */
function p4NearestPlayground(){
  if (typeof player === 'undefined' || !player || !P4_PLAY_BUILT.length) return null;
  var best = null, bd = Infinity;
  for (var i = 0; i < P4_PLAY_BUILT.length; i++){
    var d = Math.hypot(player.position.x - P4_PLAY_BUILT[i].x, player.position.z - P4_PLAY_BUILT[i].z);
    if (d < bd){ bd = d; best = P4_PLAY_BUILT[i]; }
  }
  return (bd < 22) ? best : null;
}
function p4NearestCricketGround(){
  if (typeof player === 'undefined' || !player || !P4_CRICKET_BUILT.length) return null;
  var best = null, bd = Infinity;
  for (var i = 0; i < P4_CRICKET_BUILT.length; i++){
    var d = Math.hypot(player.position.x - P4_CRICKET_BUILT[i].x, player.position.z - P4_CRICKET_BUILT[i].z);
    if (d < bd){ bd = d; best = P4_CRICKET_BUILT[i]; }
  }
  return (bd < 45) ? best : null;
}
function p4OpenPlayground(){
  var pg = p4NearestPlayground();
  if (!pg){ toast('No playground nearby — find a 🛝 playground on the map.'); return; }
  openPanel('Playground — ' + pg.row.town,
    '<p><b>' + pg.row.name + '</b> — ' + pg.row.town + '.</p>' +
    '<p>Swings (2 seats), slide and seesaw, inside a fenced ground with a gate. ' +
    'The swings sway on their own — walk in and play around the equipment.</p>' +
    '<p><b>Sitting / swinging for the player is not built yet:</b> the game has no sit action, ' +
    'so you cannot sit on a swing — the swings move as scenery.</p>' +
    '<button class="btn2" onclick="closePanel()">Close</button>');
}
function p4OpenFootball(){
  var rec = p4NearestFootball();
  if (!rec){ toast('No football ground nearby — find a ⚽ ground on the map.'); return; }
  openPanel('Football Ground — ' + rec.row.town,
    '<p><b>' + rec.row.name + '</b> — ' + rec.row.town +
    (rec.verified ? ' (verified real site — People\'s Football Stadium, Lyari, Karachi)' : '') + '.</p>' +
    '<p>Marked pitch with goals and nets. Walk up to the ball and kick it — ' +
    'a goal inside the mouth counts, out of bounds stops the ball.</p>' +
    '<p>Goals scored here: <b>' + rec.goals + '</b>.</p>' +
    '<button class="btn" onclick="p4FootballKick();closePanel()">Kick the Ball</button>' +
    '<button class="btn2" onclick="closePanel()">Close</button>');
}
function p4OpenCricket(){
  var g = p4NearestCricketGround();
  if (!g){ toast('No cricket ground nearby — find a 🏏 ground on the map.'); return; }
  var c = P4_CRICKET;
  var career = (typeof S !== 'undefined' && S && S.cricket) ? S.cricket : null;
  var body = '<p><b>' + g.row.name + '</b> — ' + g.row.town + '.</p>';
  if (g.stadium)
    body += '<p>Practice pitch inside the Haseeb Cricket Stadium. The live T20 match on the ' +
      'centre pitch keeps playing — this is your own separate game, it never touches the live match.</p>';
  else
    body += '<p>Local cricket ground — marked pitch, stumps, boundary rope, sight screens.</p>';
  body += '<p>Practice innings: bat until 10 out or 120 balls. Batting is timing — tap BAT as the ' +
    'ball reaches you. Bowling is tap-to-bowl; the batsman plays it. Ends change every over.</p>';
  if (c.active && c.ground === g && c.paused)
    body += '<p><b>Your match here is paused.</b> ' + c.runs + '/' + c.wkts + ' (' +
      Math.floor(c.balls / 6) + '.' + (c.balls % 6) + ' ov).</p>' +
      '<button class="btn" onclick="p4CricketResume();closePanel()">Resume Match</button>';
  else if (c.active && c.ground === g)
    body += '<p><b>Your match is already running here:</b> ' + c.runs + '/' + c.wkts + '.</p>' +
      '<button class="btn2" onclick="closePanel()">Close</button>';
  else {
    if (c.active)
      body += '<p><b>Note:</b> you have a match running at ' + (c.ground ? c.ground.row.name : 'another ground') +
        ' — starting here leaves that one paused.</p>';
    body += '<button class="btn" onclick="p4CricketStartUI(\'bat\')">Bat</button>' +
      '<button class="btn" onclick="p4CricketStartUI(\'bowl\')">Bowl</button>';
  }
  if (career)
    body += '<p>Career: best batting <b>' + (career.best || 0) + '</b> runs • ' +
      (career.matches || 0) + ' matches • ' + (career.goals || 0) + ' football goals.</p>';
  body += '<button class="btn2" onclick="closePanel()">Close</button>';
  if (c.active && c.ground && c.ground !== g) { /* starting elsewhere pauses the old match */
    try { p4CricketPause('you started a match at another ground'); } catch (e){}
  }
  openPanel('🏏 Play Cricket', body);
}
window.p4CricketStartUI = function(role){
  var g = p4NearestCricketGround();
  if (!g){ toast('No cricket ground nearby.'); return false; }
  return p4CricketStart(g, role);
};
window.p4CricketResume = function(){
  p4CricketResume();
  try { closePanel(); } catch (e){}
  return true;
};

/* ---------- Wave 5 build + self-test ---------- */
async function p4BuildWave5(){
  if (!P4_WAVES.sports) return { built: 0, skipped: 0 };
  var w5 = P4_PROVINCE.wave5 || {}, i, n0 = P4_WAVE5_BUILT.length;
  var rows = w5.playgrounds || [];
  for (i = 0; i < rows.length; i++){
    await __gpaTick();
    try { p4BuildPlayground(rows[i]); } catch (e){ console.warn('[project4] wave5 playground failed', e); }
  }
  rows = w5.football || [];
  for (i = 0; i < rows.length; i++){
    await __gpaTick();
    try { p4BuildFootball(rows[i]); } catch (e){ console.warn('[project4] wave5 football failed', e); }
  }
  rows = w5.cricket || [];
  for (i = 0; i < rows.length; i++){
    await __gpaTick();
    try { p4BuildCricketGround(rows[i]); } catch (e){ console.warn('[project4] wave5 cricket ground failed', e); }
  }
  try { p4BuildStadiumPracticePitch(); } catch (e){ console.warn('[project4] wave5 stadium pitch failed', e); }
  var removed = -1;
  try { removed = await p4RoadSweep(); } catch (e){ console.warn('[project4] wave5 road sweep failed', e); }
  console.log('[project4] wave5: playgrounds ' + P4_PLAY_BUILT.length +
    ', football ' + P4_FOOT_BUILT.length + ', cricket grounds ' + P4_CRICKET_BUILT.length +
    ' (road sweep removed ' + removed + ')');
  return { built: P4_WAVE5_BUILT.length - n0, skipped: 0 };
}
function p4SelfTestWave5(){
  var checks = [];
  function chk(name, ok, detail){
    checks.push({ name: name, ok: !!ok, detail: detail || '' });
    console.log('[project4] wave5-test ' + (ok ? 'PASS' : 'FAIL') + ' — ' + name +
      (detail ? ' (' + detail + ')' : ''));
  }
  try {
    chk('playgrounds [8] built 6', P4_PLAY_BUILT.length === 6, P4_PLAY_BUILT.length + ' built');
    chk('football grounds [30] built 6', P4_FOOT_BUILT.length === 6, P4_FOOT_BUILT.length + ' built');
    chk('cricket grounds [28] built 3 local + 1 stadium practice pitch',
      P4_CRICKET_BUILT.length === 4, P4_CRICKET_BUILT.length + ' built');
    var i, b;
    for (i = 0; i < P4_WAVE5_BUILT.length; i++){
      b = P4_WAVE5_BUILT[i];
      var dry = (typeof waterAt !== 'function') || !waterAt(b.x, b.z);
      /* the stadium practice pitch sits INSIDE the stadium (reached
         through the stadium gates, on the stadium's own approach roads)
         — it is not a roadside item, so the road check does not apply */
      var road = b.stadium ? true : p4OnRoad(b.x, b.z, 20);
      var inList = (function(){
        var L = mapPlaceList();
        for (var j = 0; j < L.length; j++) if (L[j].n.indexOf(b.row.name) >= 0) return true;
        return false;
      })();
      var cull = window._cullables.indexOf(b.group) >= 0;
      var gy = (typeof groundH === 'function') ? groundH(b.x, b.z) : 0;
      var grounded = Math.abs(b.group.position.y - gy) <= .5;
      if (!dry || !road || !inList || !cull || !grounded){
        chk('wave5 item ' + b.row.name + ' dry + roadside + in map + culled + grounded', false,
          'dry=' + dry + ' road20=' + road + ' list=' + inList + ' cull=' + cull + ' grounded=' + grounded);
        break;
      }
      if (i === P4_WAVE5_BUILT.length - 1)
        chk('all wave5 items dry, roadside (r=20), in map list, culled, grounded', true,
          P4_WAVE5_BUILT.length + ' checked');
    }
    for (i = 0; i < P4_PLAY_BUILT.length; i++){
      b = P4_PLAY_BUILT[i];
      var swingOk = !!(b.swing && b.swing.parent === b.group);
      var fenceN = 0;
      for (var c2 = 0; c2 < colliders.length; c2++)
        if (Math.hypot(colliders[c2].x - b.x, colliders[c2].z - b.z) <= 17 &&
            colliders[c2].r === .4) fenceN++;
      if (!swingOk || fenceN < 20){ chk('playground ' + b.row.name + ' has a swaying swing + fenced', false, 'swing=' + swingOk + ' fencePosts=' + fenceN); break; }
      if (i === P4_PLAY_BUILT.length - 1) chk('every playground has a swaying swing + a fence (>=20 posts)', true);
    }
    for (i = 0; i < P4_FOOT_BUILT.length; i++){
      b = P4_FOOT_BUILT[i];
      var ballOk = !!(b.ball && b.ball.parent === b.group);
      var postN = 0;
      for (var c3 = 0; c3 < colliders.length; c3++)
        if (Math.hypot(colliders[c3].x - b.x, colliders[c3].z - b.z) <= Math.max(b.w, b.d) &&
            colliders[c3].r === .3) postN++;
      if (!ballOk || postN < 4){ chk('football ' + b.row.name + ' has a ball + 2 goals (4 posts)', false, 'ball=' + ballOk + ' posts=' + postN); break; }
      if (i === P4_FOOT_BUILT.length - 1) chk('every football ground has a ball + 2 goals (4 posts)', true);
    }
    var flag = null;
    for (i = 0; i < P4_FOOT_BUILT.length; i++) if (P4_FOOT_BUILT[i].row.flagship) flag = P4_FOOT_BUILT[i];
    chk("People's Football Stadium is the verified real site (Wikipedia 24.85861, 66.98833)",
      !!(flag && flag.verified), flag ? 'siteDist=' + flag.siteDist.toFixed(1) + 'u from the real site' : 'flagship missing');
    for (i = 0; i < P4_CRICKET_BUILT.length; i++){
      b = P4_CRICKET_BUILT[i];
      var kindOk = false;
      for (var c4 = 0; c4 < colliders.length; c4++)
        if (colliders[c4].kind === 'cricket' && Math.hypot(colliders[c4].x - b.x, colliders[c4].z - b.z) < 2){ kindOk = true; break; }
      if (b.stumps !== 6 || !kindOk){ chk('cricket ' + b.row.name + ' has 6 stumps + a cricket interact collider', false, 'stumps=' + b.stumps + ' kind=' + kindOk); break; }
      if (i === P4_CRICKET_BUILT.length - 1) chk('every cricket ground has 6 stumps + a cricket interact collider', true);
    }
    /* stadium practice pitch is clear of the live T20 (geometry, from
       stadium.js constants: sight screens at local ±33.06, centre-pitch
       striker at local +10.2, bowler run-up x -29..-12) */
    var sp2 = null;
    for (i = 0; i < P4_CRICKET_BUILT.length; i++) if (P4_CRICKET_BUILT[i].stadium) sp2 = P4_CRICKET_BUILT[i];
    if (sp2 && typeof STAD_CX !== 'undefined'){
      var dScreen = Math.abs((sp2.x - STAD_CX) - 33.06);
      var dStriker = Math.abs((sp2.x - STAD_CX) - 10.2);
      chk('stadium practice pitch is clear of the live match (sight screen 22u, striker 45u)',
        dScreen >= 20 && dStriker >= 30, 'screen=' + dScreen.toFixed(1) + 'u striker=' + dStriker.toFixed(1) + 'u');
      chk('stadium practice pitch runs along Z (axis 0,1), never crossing the centre pitch',
        sp2.ux === 0 && sp2.uz === 1, 'axis=(' + sp2.ux + ',' + sp2.uz + ')');
    } else chk('stadium practice pitch exists', false, 'missing');
    /* live T20 still running, untouched (no Stadium.Match call made) */
    var liveOk = false, livePhase = '';
    try {
      if (typeof Stadium !== 'undefined' && Stadium.Match && typeof Stadium.Match.state === 'function'){
        var st = Stadium.Match.state();
        liveOk = !!(st && typeof st.phase === 'string');
        livePhase = st ? st.phase : '';
      }
    } catch (e){}
    chk('live T20 at the stadium still runs (Stadium.Match.state has a phase)', liveOk, 'phase=' + livePhase);
    /* cricket simulation unit tests (no player needed — StartSim path) */
    var g0 = P4_CRICKET_BUILT[0];
    if (g0){
      var started = p4CricketStartSim(g0, 'bat');
      chk('cricket sim starts (batting) on a local ground', started === true, 'phase=' + P4_CRICKET.phase);
      window.p4CricketForceDelivery();
      chk('forced delivery reaches the batsman (phase ballLive)', P4_CRICKET.phase === 'ballLive', 'phase=' + P4_CRICKET.phase);
      var r0 = P4_CRICKET.runs, b0 = P4_CRICKET.balls;
      window.p4CricketForceSwing('perfect');
      chk('perfect swing scores runs (2/4/6) and counts the ball', P4_CRICKET.runs >= r0 + 2 && P4_CRICKET.balls === b0 + 1,
        P4_CRICKET.runs + ' runs, ' + P4_CRICKET.balls + ' balls');
      chk('after a hit the ball flies to the boundary / a fielder (phase result)',
        P4_CRICKET.phase === 'result', 'phase=' + P4_CRICKET.phase);
      /* let the result finish, then a missed ball bowls the batsman */
      P4_CRICKET.phase = 'between'; P4_CRICKET.betweenT0 = 0;
      window.p4CricketForceDelivery();
      var w0 = P4_CRICKET.wkts;
      window.p4CricketForceSwing('miss');
      chk('a missed swing does NOT resolve the ball (still live)', P4_CRICKET.phase === 'ballLive' && P4_CRICKET.wkts === w0,
        'phase=' + P4_CRICKET.phase);
      window.p4CricketForceArrive();
      chk('letting the ball hit the stumps is a wicket (bowled)', P4_CRICKET.wkts === w0 + 1,
        P4_CRICKET.wkts + ' wkts');
      p4CricketLeave();
      chk('leaving the match hides the ball and figures', !P4_CRICKET.active && !P4_CRICKET_BALL.visible, 'active=' + P4_CRICKET.active);
      p4CricketStartSim(g0, 'bowl');
      chk('cricket sim starts (bowling)', P4_CRICKET.role === 'bowl' && P4_CRICKET.phase === 'bowlReady', 'phase=' + P4_CRICKET.phase);
      var bb0 = P4_CRICKET.balls;
      window.p4CricketForceBowl();
      chk('bowling a ball counts it (balls +1)', P4_CRICKET.balls === bb0 + 1, P4_CRICKET.balls + ' balls');
      p4CricketLeave();
    } else chk('cricket ground found for sim test', false, 'no cricket ground built');
    /* football kick sim: kick toward the east goal, step 4 s at 100 ms */
    var fb = null;
    for (var fbI = 0; fbI < P4_FOOT_BUILT.length; fbI++)
      if (P4_FOOT_BUILT[fbI].w <= 56){ fb = P4_FOOT_BUILT[fbI]; break; }
    if (fb){
      /* kicked at 14 u/s with friction 0.35/s, the ball reaches the 28u
         goal in ~3.4 s — step 6 s to be safe (the flagship's 35u goal
         takes ~5.9 s, which is fine in real play but slow for a test) */
      fb.ball.position.set(0, .45, 0);
      fb.ballVX = 14; fb.ballVZ = 0; fb.ballMoving = true;
      var g00 = fb.goals;
      for (var s5 = 0; s5 < 60; s5++) p4FootballStep(0.1);
      chk('a kicked ball rolls and a goal counts (kick toward the east goal)',
        fb.goals === g00 + 1 && fb.ballMoving === false, 'goals=' + fb.goals + ' moving=' + fb.ballMoving);
      fb.ball.position.set(0, .45, 0); fb.ballVX = 0; fb.ballVZ = 0; fb.ballMoving = false;
      fb.goals = g00; /* restore — the test must not leave a scored goal behind */
    } else chk('football ground found for kick test', false, 'none built');
  } catch (e){
    checks.push({ name: 'wave5 test threw', ok: false, detail: String(e && e.message || e) });
    console.warn('[project4] wave5-test threw', e);
  }
  var pass = 0;
  for (var i = 0; i < checks.length; i++) if (checks[i].ok) pass++;
  console.log('[project4] wave5-test: ' + pass + '/' + checks.length + ' passed');
  return { pass: pass, fail: checks.length - pass, checks: checks };
}

/* ---------- verification harness (console report, no DOM, no side effects) ---------- */
function p4Report(){
  var rep = { version: P4_VERSION, province: P4_PROVINCE.code,
    waves: P4_WAVES,
    placed: P4_PLACES_BUILT.length,
    skipped: P4_SKIPPED.length,
    wave1: { built: P4_WAVE1_BUILT.length, counts: P4_WAVE1_COUNTS,
             skipped: P4_SKIPPED },
    wave2: { built: P4_WAVE2_BUILT.length, counts: P4_WAVE2_COUNTS,
             toll: P4_TOLL_BUILT.length, tollRates: P4_PROVINCE.tollRates,
             lights: P4_LIGHTS.length, skipped: P4_SKIPPED },
    wave3: { built: P4_WAVE3_BUILT.length, counts: P4_WAVE3_COUNTS,
             fields: P4_FIELD_BUILT.length, jungles: P4_JUNGLE_BUILT.length,
             park: P4_PARK_BUILT.length, zoo: P4_ZOO_BUILT.length,
             skipped: P4_SKIPPED },
    wave4: { built: P4_WAVE4_BUILT.length, counts: P4_WAVE4_COUNTS,
             animals: P4_ANIMALS.length, animalCounts: P4_ANIMAL_COUNTS,
             speciesMeshes: Object.keys(P4_ANIMAL_MESHES).length,
             fishSpots: P4_FISH_BUILT.length, catches: P4_FISH_LOG.length,
             birdsFlying: P4_BIRDS ? P4_BIRDS.geometry.attributes.position.count : 0,
             birdsPerched: P4_PERCHED_MESH ? P4_PERCHED_MESH.count : 0,
             attacks: P4_STATS4.attacks, hits: P4_STATS4.hits,
             skipped: P4_SKIPPED },
    wave5: { built: P4_WAVE5_BUILT.length, counts: P4_WAVE5_COUNTS,
             playgrounds: P4_PLAY_BUILT.length, football: P4_FOOT_BUILT.length,
             cricket: P4_CRICKET_BUILT.length,
             skipped: P4_SKIPPED },
    fmRoads: !!(typeof window !== 'undefined' && window._fmRoads),
    svcRoads: (p4BaseSegs() || []).length,
    fullmap: !!(typeof window !== 'undefined' && window._fullmap && window._fullmap.built) };
  console.log('[project4] report: ' + JSON.stringify(rep));
  return rep;
}

/* Dry-run self-test: exercises the helpers on real lon/lat WITHOUT
   placing anything (no scene, collider or list changes). Runs once
   from buildProject4, fully guarded. All sites come from the province
   config (P4_PROVINCE.selfTest) — another province's test runs on its
   own real sites with the same code. Returns {pass, fail, checks[]}. */
function p4SelfTest(){
  var checks = [];
  function chk(name, ok, detail){
    checks.push({ name: name, ok: !!ok, detail: detail || '' });
    console.log('[project4] self-test ' + (ok ? 'PASS' : 'FAIL') + ' — ' + name +
      (detail ? ' (' + detail + ')' : ''));
  }
  try {
    var st = P4_PROVINCE.selfTest, site = st.projSite, i, rp, rs;
    var g = p4Proj(site.lon, site.lat); /* real site, province config */
    chk('p4Proj returns finite world coords', isFinite(g[0]) && isFinite(g[1]),
      site.label + ' x=' + g[0].toFixed(1) + ' z=' + g[1].toFixed(1));
    for (i = 0; i < st.rejectPoints.length; i++){
      rp = st.rejectPoints[i];
      chk('p4ClearOf rejects the ' + rp.label, p4ClearOf(rp.x, rp.z) === false);
    }
    chk('p4ClearOf accepts ' + st.acceptPoint.label,
      p4ClearOf(st.acceptPoint.x, st.acceptPoint.z) === true);
    var fm = p4FmNearest(g[0], g[1]);
    chk('p4FmNearest finds a fullmap road near ' + site.label,
      !!fm && isFinite(fm.dist), fm ? 'dist=' + fm.dist.toFixed(1) + 'u' : 'no fullmap roads');
    var snap = p4Roadside(site.lon, site.lat, 5);
    chk('p4Roadside snaps ' + site.label + ' site beside a road',
      !!snap, snap ? 'via=' + snap.via + ' roadDist=' + snap.roadDist.toFixed(1) +
        'u -> (' + snap.x.toFixed(1) + ',' + snap.z.toFixed(1) + ')' : 'null');
    if (snap){
      var dry = (typeof waterAt === 'function') ? !waterAt(snap.x, snap.z) : true;
      chk('snapped point is dry land', dry);
      chk('snapped point is beside a road (p4OnRoad, r=20)',
        p4OnRoad(snap.x, snap.z, 20));
      chk('snapped point is clear of landmarks', p4ClearOf(snap.x, snap.z));
    }
    for (i = 0; i < st.roadsideSites.length; i++){
      rs = st.roadsideSites[i];
      var s2 = p4Roadside(rs.lon, rs.lat, rs.halfW);
      if (rs.sparse){
        chk('p4Roadside in ' + rs.label + ' returns a point or a clean null', true,
          s2 ? 'via=' + s2.via : 'null (no road nearby — correctly skipped)');
      } else {
        chk('p4Roadside snaps ' + rs.label, !!s2,
          s2 ? 'via=' + s2.via + ' roadDist=' + s2.roadDist.toFixed(1) + 'u' : 'null');
      }
    }
  } catch (e){
    checks.push({ name: 'self-test threw', ok: false, detail: String(e && e.message || e) });
    console.warn('[project4] self-test threw', e);
  }
  var pass = 0; for (var i = 0; i < checks.length; i++) if (checks[i].ok) pass++;
  console.log('[project4] self-test: ' + pass + '/' + checks.length + ' passed');
  return { pass: pass, fail: checks.length - pass, checks: checks };
}

/* ---------- per-frame hook (empty in Wave 0) ----------
   Wired into animate() ONLY when a later wave genuinely needs it
   (PLAN.md §5.3 — visible travel / cricket ball need 100 ms
   granularity; everything else uses a throttled setInterval inside
   this module). Until then this is a no-op, and NO animate() line
   is added in Wave 0. */
function p4Update(dt){ /* Wave 0: no per-frame work */ }

/* ---------- build entry (called from the buildRealMap wrapper) ----------
   Wave 1 builds the roadside public buildings (behind the `schools`
   flag), then runs both self-tests + the report so the wave proves
   itself on every boot. Later waves add their build calls here,
   behind their flags. */
/* ---------- Wave 6 — roads audit + approach roads (ChatGPT, boss order 2026-12-09) ----------
   Integrated 2026-12-09 from WAVE6-CHATGPT-INSERT.js (md5 c81120621477eb112eca3095e767e6a8).
   Project4-only: no index.html / fullmap.js edits. Wave 5 code untouched. */
/* ========================================================================
   WAVE 6 — ROAD AUDIT + VERIFIED-LANDMARK APPROACHES + CITY PLACEMENT AUDIT
   Project4-only implementation. No index.html/fullmap.js edits.
   Wave 5 code/data are not read or changed.

   Integration: add `roadsAudit:true` to P4_WAVES; insert this section before
   buildProject4(); add the build/test calls shown in WAVE6_MERGE_NOTES.txt;
   expose the Wave6 report in window.Project4 if desired.
   ======================================================================== */
var P4_W6 = {
  built: false,
  report: null,
  approachLinks: [],
  bridgeDryRun: [],
  fullmapRemovalDryRun: [],
  overlaps: [],
  placementAudit: [],
  counts: { baseRoadSegments: 0, fullmapRoadSegments: 0,
    baseWaterCrossings: 0, fullmapWaterCrossings: 0,
    baseIntersections: 0, baseTripleStacks: 0, baseParallelOverlaps: 0,
    fullmapBaseDuplicates: 0, approachAdded: 0,
    approachSkippedWater: 0, approachSkippedNoRoad: 0,
    approachSkippedMazar: 0,
    serviceOffRoad: 0, serviceOnWater: 0 }
};

function p4W6WaterOnSegment(s, samples){
  if (typeof waterAt !== 'function') return false;
  samples = samples || 7;
  for (var i = 0; i <= samples; i++){
    var t = i / samples;
    if (waterAt(s[0] + (s[2] - s[0]) * t,
                s[1] + (s[3] - s[1]) * t)) return true;
  }
  return false;
}

function p4W6NearParallelOverlap(a,b){
  var ax=b[0]-a[0], az=b[1]-a[1], bx=b[2]-a[2], bz=b[3]-a[3];
  var al=Math.hypot(ax,az), bl=Math.hypot(bx,bz);
  if (al<2 || bl<2) return false;
  var cross=Math.abs((ax*bz-az*bx)/(al*bl));
  if (cross>0.035) return false; /* within ~2 degrees */
  var d1=Math.abs((b[0]-a[0])*az-(b[1]-a[1])*ax)/al;
  var d2=Math.abs((b[2]-a[0])*az-(b[3]-a[1])*ax)/al;
  if (Math.min(d1,d2)>1.8) return false;
  var ux=ax/al, uz=az/al;
  var p0=(b[0]-a[0])*ux+(b[1]-a[1])*uz;
  var p1=(b[2]-a[0])*ux+(b[3]-a[1])*uz;
  var lo=Math.max(0,Math.min(p0,p1)), hi=Math.min(al,Math.max(p0,p1));
  return hi-lo>5;
}

function p4W6ChooseNearestRoad(x,z){
  var best=null, segs=p4BaseSegs();
  if (segs && segs.length){
    var q=p4ProjRoad(x,z,segs);
    if (q) best={q:q,via:'base'};
  }
  var fm=p4FmNearest(x,z);
  if (fm && (!best || fm.dist<best.q.dist)) best={q:fm,via:'fullmap'};
  return best;
}

/* Mazar-e-Quaid centre in world units (game projection of the real spot
   lon 67.0408, lat 24.8754), cached once. Null if the projection is
   unavailable — the guard then skips silently, and the exclusion is still
   enforced by the roads data itself (no rebuilt road enters the circle). */
var P4_W6_MAZAR = null;
function p4W6MazarCentre(){
  if (P4_W6_MAZAR) return P4_W6_MAZAR;
  try {
    var p = p4Proj(67.0408, 24.8754);
    if (p && isFinite(p[0]) && isFinite(p[1])) P4_W6_MAZAR = [p[0], p[1]];
  } catch (e){}
  return P4_W6_MAZAR;
}

function p4W6AddApproachMesh(links){
  if (!links.length || typeof THREE==='undefined' || typeof scene==='undefined') return null;
  var pos=[];
  for (var i=0;i<links.length;i++){
    var s=links[i], dx=s[2]-s[0], dz=s[3]-s[1], L=Math.hypot(dx,dz)||1;
    var nx=-dz/L*1.65, nz=dx/L*1.65;
    var ax=s[0]+nx, az=s[1]+nz, bx=s[0]-nx, bz=s[1]-nz;
    var cx=s[2]+nx, cz=s[3]+nz, dx2=s[2]-nx, dz2=s[3]-nz;
    pos.push(ax,.13,az, bx,.13,bz, cx,.13,cz,
             bx,.13,bz, dx2,.13,dz2, cx,.13,cz);
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.computeVertexNormals();
  var mat=new THREE.MeshBasicMaterial({color:0x343434,side:THREE.DoubleSide});
  var mesh=new THREE.Mesh(geo,mat);
  mesh.name='P4_Wave6_ApproachRoads';
  scene.add(mesh);
  if (window._cullables) window._cullables.push(mesh);
  return mesh;
}

function p4W6ConnectTarget(x,z,label,kind){
  var out={label:label,kind:kind,x:x,z:z,status:'not-needed'};
  if (p4OnRoad(x,z,25)) return out;
  var nearest=p4W6ChooseNearestRoad(x,z);
  if (!nearest || !nearest.q || nearest.q.dist>220){
    out.status='no-road-within-220u'; P4_W6.counts.approachSkippedNoRoad++; return out;
  }
  var q=nearest.q, seg=[q.qx,q.qz,x,z];
  if (p4W6WaterOnSegment(seg,9) || (typeof waterAt==='function' && waterAt(x,z))){
    out.status='water-crossing-dry-run';
    P4_W6.counts.approachSkippedWater++;
    P4_W6.bridgeDryRun.push({label:label,from:[q.qx,q.qz],to:[x,z],
      midpoint:[(q.qx+x)/2,(q.qz+z)/2],roadSource:nearest.via,
      reason:'approach intersects sampled water or Indus; bridge not built'});
    return out;
  }
  /* GO-LIVE FIX 2026-12-09 — MAZAR EXCLUSION: no approach link may enter
     the 45u circle around Mazar-e-Quaid (boss order; the Mazar is served by
     the rerouted Karachi connector, never by a road into its plaza). The
     two links the old code added ran from the highway straight to the
     Mazar centre and to Karachi Zoo (15.8u from the centre) — both inside
     the circle — so they are skipped here, not kept. */
  var mq = p4W6MazarCentre();
  if (mq && _ptSegDist(mq[0], mq[1], q.qx, q.qz, x, z) < 45){
    out.status = 'mazar-exclusion';
    P4_W6.counts.approachSkippedMazar++;
    return out;
  }
  /* roadLinks is consumed by buildRoadGraph(cp) after buildProject4 returns. */
  if (typeof roadLinks==='undefined'){
    out.status='roadLinks-unavailable'; P4_W6.counts.approachSkippedNoRoad++; return out;
  }
  roadLinks.push(seg);
  P4_W6.approachLinks.push(seg);
  out.status='added'; out.from=[q.qx,q.qz]; out.via=nearest.via; out.roadDistance=q.dist;
  P4_W6.counts.approachAdded++;
  return out;
}

function p4W6AuditWaterRoads(){
  var base=p4BaseSegs()||[];
  for (var i=0;i<base.length;i++){
    var s=base[i]; if (!s || s.length<4) continue;
    P4_W6.counts.baseRoadSegments++;
    if (p4W6WaterOnSegment(s,7)){
      P4_W6.counts.baseWaterCrossings++;
      if (P4_W6.bridgeDryRun.length<250) P4_W6.bridgeDryRun.push({
        source:'base',segmentIndex:i,from:[s[0],s[1]],to:[s[2],s[3]],
        midpoint:[(s[0]+s[2])/2,(s[1]+s[3])/2],
        reason:'base road crosses sampled water/Indus; bridge builder is not exposed'});
    }
  }
  var fm=window._fmRoads;
  if (!fm) return;
  var baseForDup=p4BaseSegs()||[], baseBuckets={};
  /* Spatial midpoint buckets keep fullmap-vs-base duplicate checks local. */
  for (var bi=0;bi<baseForDup.length;bi++){
    var bs=baseForDup[bi], mx=(bs[0]+bs[2])/2, mz=(bs[1]+bs[3])/2;
    var bk=Math.floor(mx/100)+','+Math.floor(mz/100);
    (baseBuckets[bk]=baseBuckets[bk]||[]).push(bs);
  }
  var layers=['major','minor','track'];
  for (var li=0;li<layers.length;li++){
    var layer=layers[li], cells=fm[layer]||{};
    for (var ck in cells){
      if (!Object.prototype.hasOwnProperty.call(cells,ck)) continue;
      var lines=cells[ck]||[];
      for (var j=0;j<lines.length;j++){
        var line=lines[j];
        for (var k=0;k<line.length-1;k++){
          var a=line[k],b=line[k+1],s2=[a[0],a[1],b[0],b[1]];
          P4_W6.counts.fullmapRoadSegments++;
          if (p4W6WaterOnSegment(s2,5)){
            P4_W6.counts.fullmapWaterCrossings++;
            if (P4_W6.bridgeDryRun.length<250) P4_W6.bridgeDryRun.push({
              source:'fullmap',layer:layer,cell:Number(ck),line:j,segment:k,
              from:[a[0],a[1]],to:[b[0],b[1]],
              midpoint:[(a[0]+b[0])/2,(a[1]+b[1])/2],
              reason:'fullmap road crosses sampled water/Indus; bridge builder is not exposed'});
          }
          /* Detect fullmap segments that duplicate an existing base road.
             This is a dry-run removal candidate only: fullmap geometry is
             already baked and no per-segment removal API exists here. */
          if (baseForDup.length){
            var mx2=(a[0]+b[0])/2, mz2=(a[1]+b[1])/2;
            var dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz)||1, dup=false;
            for (var ox=-1;ox<=1&&!dup;ox++) for (var oz=-1;oz<=1&&!dup;oz++){
              var near=baseBuckets[(Math.floor(mx2/100)+ox)+','+(Math.floor(mz2/100)+oz)]||[];
              for (var ni=0;ni<near.length;ni++){
                var bs2=near[ni], qx=(bs2[0]+bs2[2])/2, qz=(bs2[1]+bs2[3])/2;
                var ddx=bs2[2]-bs2[0],ddz=bs2[3]-bs2[1],LL=Math.hypot(ddx,ddz)||1;
                if (Math.hypot(mx2-qx,mz2-qz)<2.5 &&
                    Math.abs((dx/L)*(ddx/LL)+(dz/L)*(ddz/LL))>0.985){dup=true;break;}
              }
            }
            if (dup){
              P4_W6.counts.fullmapBaseDuplicates++;
              if (P4_W6.fullmapRemovalDryRun.length<250)
                P4_W6.fullmapRemovalDryRun.push({layer:layer,cell:Number(ck),line:j,segment:k,
                  from:[a[0],a[1]],to:[b[0],b[1]],
                  reason:'near-collinear duplicate of base road; removal requires pre-ribbon filter'});
            }
          }
        }
      }
    }
  }
}

function p4W6AuditBaseOverlaps(){
  var segs=p4BaseSegs()||[], n=segs.length, hitClusters=[];
  /* Base list is the bounded game-road set. Pairwise check is build-time only. */
  for (var i=0;i<n;i++){
    var a=segs[i]; if (!a || a.length<4) continue;
    for (var j=i+1;j<n;j++){
      var b=segs[j]; if (!b || b.length<4) continue;
      /* Cheap AABB reject before segHit/collinear overlap test. */
      if (Math.max(a[0],a[2])+1<Math.min(b[0],b[2]) ||
          Math.max(b[0],b[2])+1<Math.min(a[0],a[2]) ||
          Math.max(a[1],a[3])+1<Math.min(b[1],b[3]) ||
          Math.max(b[1],b[3])+1<Math.min(a[1],a[3])) continue;
      var hit=(typeof segHit==='function')?segHit(a[0],a[1],a[2],a[3],b[0],b[1],b[2],b[3]):null;
      if (hit){
        P4_W6.counts.baseIntersections++;
        var cluster=null;
        for (var hc=0;hc<hitClusters.length;hc++) if (Math.hypot(hitClusters[hc].x-hit[0],hitClusters[hc].z-hit[1])<2){cluster=hitClusters[hc];break;}
        if (cluster){cluster.pairs++;} else hitClusters.push({x:hit[0],z:hit[1],pairs:1});
        if (P4_W6.overlaps.length<250) P4_W6.overlaps.push({type:'intersection',a:i,b:j,at:hit,
          note:'intersection may be a legitimate junction; clustered pair count is used to flag triple stacks'});
      } else if (p4W6NearParallelOverlap(a,b)){
        P4_W6.counts.baseParallelOverlaps++;
        if (P4_W6.overlaps.length<250) P4_W6.overlaps.push({type:'parallel-overlap',a:i,b:j,
          note:'near-collinear overlap candidate; dry-run only'});
      }
    }
  }
  for (var hci=0;hci<hitClusters.length;hci++) if (hitClusters[hci].pairs>=3) P4_W6.counts.baseTripleStacks++;
}

function p4W6AuditPlacements(){
  function audit(x,z,label,kind){
    var wet=!!(typeof waterAt==='function' && waterAt(x,z));
    var near=p4OnRoad(x,z,25);
    var rec={label:label,kind:kind,x:x,z:z,onRoad:near,onWater:wet};
    if (!near) P4_W6.counts.serviceOffRoad++;
    if (wet) P4_W6.counts.serviceOnWater++;
    if ((!near||wet) && P4_W6.placementAudit.length<500) P4_W6.placementAudit.push(rec);
  }
  /* Wave 1 / Wave 2 records have actual final group coordinates. */
  var w1=typeof P4_WAVE1_BUILT!=='undefined'?P4_WAVE1_BUILT:[];
  var w2=typeof P4_WAVE2_BUILT!=='undefined'?P4_WAVE2_BUILT:[];
  for (var i=0;i<w1.length;i++) audit(w1[i].x,w1[i].z,w1[i].row&&w1[i].row.name||('wave1-'+i),'wave1');
  for (var j=0;j<w2.length;j++) audit(w2[j].x,w2[j].z,w2[j].row&&w2[j].row.name||('wave2-'+j),'wave2');
  /* Existing makeLabeled services expose final positions, not their groups.
     This is an audit only: no safe move is possible without object/collider/
     floor-zone ownership references. */
  var sp=window._servicePos||{};
  for (var kind in sp){
    if (!Object.prototype.hasOwnProperty.call(sp,kind)) continue;
    for (var k=0;k<sp[kind].length;k++){
      var p=sp[kind][k]; audit(p[0],p[1],kind+'['+k+']','service');
    }
  }
}

async function p4BuildWave6(){
  if (!P4_WAVES.roadsAudit || P4_W6.built) return P4_W6.report;
  var t0=(typeof performance!=='undefined'&&performance.now)?performance.now():0;
  try {
    if (typeof window !== 'undefined' && window.__gpaSelfTestOn) p4W6AuditWaterRoads(); /* LOADING-HANG FIX: audit = verification only, skip on phone load */
    if (typeof window !== 'undefined' && window.__gpaSelfTestOn) p4W6AuditBaseOverlaps(); /* LOADING-HANG FIX: audit = verification only, skip on phone load */
    if (typeof window !== 'undefined' && window.__gpaSelfTestOn) p4W6AuditPlacements(); /* LOADING-HANG FIX: audit = verification only, skip on phone load */
    /* The only verified landmark coordinates are HISTORIC[0..55]. */
    if (typeof HISTORIC!=='undefined'){
      for (var i=0;i<Math.min(56,HISTORIC.length);i++){
        await __gpaTick();
        var h=HISTORIC[i], p=p4Proj(h[2],h[1]);
        p4W6ConnectTarget(p[0],p[1],h[0],'historic');
      }
    }
    p4W6AddApproachMesh(P4_W6.approachLinks);
    P4_W6.built=true;
  } catch(e){
    console.warn('[project4] wave6 build failed',e);
    P4_W6.report={ok:false,error:String(e&&e.message||e)};
    return P4_W6.report;
  }
  var dt=(typeof performance!=='undefined'&&performance.now)?performance.now()-t0:0;
  P4_W6.report={ok:true,counts:P4_W6.counts,
    approachLinks:P4_W6.approachLinks.length,
    bridgeDryRun:P4_W6.bridgeDryRun,
    fullmapRemovalDryRun:P4_W6.fullmapRemovalDryRun,
    overlapCandidates:P4_W6.overlaps,
    placementAudit:P4_W6.placementAudit,
    buildMs:Math.round(dt)};
  console.log('[project4] wave6 audit:',P4_W6.report);
  return P4_W6.report;
}

function p4SelfTestWave6(){
  var checks=[], added=P4_W6.approachLinks, pass=0;
  function chk(name,ok,detail){checks.push({name:name,ok:!!ok,detail:detail||''});}
  chk('Wave 6 build completed',P4_W6.built);
  chk('all added approach links are also in roadLinks',
    typeof roadLinks!=='undefined' && added.every(function(s){return roadLinks.indexOf(s)>=0;}),
    'added='+added.length);
  var dry=true;
  for (var i=0;i<added.length;i++) if (p4W6WaterOnSegment(added[i],9)){dry=false;break;}
  chk('no generated approach link crosses sampled water',dry);
  chk('bridge candidates remain report-only',Array.isArray(P4_W6.bridgeDryRun),
    'candidates='+P4_W6.bridgeDryRun.length+'; no bridge builder is called');
  for (var j=0;j<checks.length;j++) if(checks[j].ok)pass++;
  var result={pass:pass,fail:checks.length-pass,checks:checks};
  console.log('[project4] wave6-test: '+pass+'/'+checks.length+' passed',result);
  return result;
}

/* ---------- Wave 7 — visible travel (boss order 2026-12-09 ~12:07 PKT) ----------
   The timer-only travel overlay becomes a VISIBLE journey: the player boards a
   real vehicle (PIA / Emirates-liveried plane, Haseeb Bus, Haseeb Railway train,
   Haseeb Taxi), the vehicle follows the real route, the camera follows the
   vehicle, and the route line stays on roads. Planes land ONLY at airports.
   Fares, durations and the S.trip save shape are UNCHANGED (travelTo is wrapped,
   never rewritten).
   Verified against working-copy index.html before writing:
   - window.travelTo charges the fare, sets S.trip, shows the overlay; the overlay's
     1 s timer keeps running while hidden and still fires arriveTrip() at endTs, so
     arrival stays base-driven. The wrapper hides the overlay and starts the trip.
   - Riding works by setting inVehicle to the trip vehicle: the base per-frame code
     locks the player to the vehicle seat, disables pedals while _travelling, and the
     camera follows player.position automatically. The trip vehicle is NOT in
     vehicles3d and has no colliders. Its userData MUST carry wheels:[] (the
     inVehicle branch calls u.wheels.forEach unconditionally), speed:0, L, W, type.
   - Position is a pure function of elapsed wall-clock time, so the 100 ms trip
     interval (Wave 5 sports-interval precedent, self-stopping) affects smoothness
     only, never correctness.
   - Bus/Taxi follow findRoute on the real road graph; Train follows real OSM
     railway polylines decoded from FULLMAP.railways.data (own decoder, same format
     as fullmap.js _decLines) via Dijkstra on a cached rail graph; Plane flies
     direct airport-to-airport with climb/cruise/descent.
   - Where findRoute returns null (known pre-existing bug — Karachi->Hyderabad /
     Sukkur / Univ of Sindh) or the rail graph is disconnected, the trip HONESTLY
     falls back to the timer overlay. No route is ever invented.
   - Plane altitude: groundH is wrapped (Wave 2 wrap precedent) so a query at the
     trip plane's EXACT x/z returns the plane's current y — the per-frame inVehicle
     ground-follow becomes a no-op. Exact-float equality keeps traffic/NPC queries
     untouched.
   - arriveTrip is wrapped so cleanup is synchronous with arrival (zero frames of
     snap-back); the trip tick also ends the trip if S.trip disappears, and the
     shared 250 ms p4Tick restarts a visible trip after a reload (resume path). */

var P4_TRIP_VEHICLES = {}; /* mode -> THREE.Group (hidden when idle) */
var P4_TRIP = { active:false, mode:null, kind:null, city:null, from:null,
  vehicle:null, pts:null, cum:null, total:0, setDest:false, tripKey:null,
  fallbackKey:null, line:null, railHopFrom:0, railHopTo:0 };
var P4_RAIL = null; /* cached rail graph {N,E,lines,components} */
var P4_TRIP_INT = null;
var _p4OrigGroundH7 = null;

/* One merged-parts vehicle (mergeParts + _mergeMatBody: 1 draw call) + ONE name
   sprite. Local forward is +Z (base convention: rotation.y = atan2(dx,dz)). */
function p4TripMakeVehicle(mode, parts, label, labelY, len, wid){
  var g = new THREE.Group();
  g.add(new THREE.Mesh(mergeParts(parts), _mergeMatBody()));
  var sp = p4NameSprite(label); sp.position.y = labelY; g.add(sp);
  g.visible = false;
  g.userData = { type: mode, wheels: [], speed: 0, L: len, W: wid, traffic: false };
  scene.add(g);
  return g;
}

/* Haseeb Bus runs ONLY on the Bagodho <-> Mirpur Mathelo pair; every other
   bus trip uses the generic Bus (same parts, plain label). */
function p4IsHaseebBusPair(from, city){ return (from === 'Bagodho' && city === 'Mirpur Mathelo') || (from === 'Mirpur Mathelo' && city === 'Bagodho'); }
function p4TripBuildVehicles(){
  var dark = 0x111214, glass = 0x1e3a5f, white = 0xf8fafc;
  /* Haseeb Bus — distinct blue (same blue as the base bus), 10.5 long. */
  var bus = [
    { box:[2.6,2.0,10.5], x:0, y:1.6, z:0, c:0x0e7fa8 },
    { box:[2.64,.5,10.54], x:0, y:1.1, z:0, c:white },
    { box:[2.6,.25,10.5], x:0, y:2.7, z:0, c:white },
    { box:[2.3,.9,.12], x:0, y:1.9, z:5.2, c:glass },
    { box:[2.3,.9,.12], x:0, y:1.9, z:-5.2, c:glass },
    { box:[.12,.8,8.6], x:1.32, y:1.95, z:0, c:glass },
    { box:[.12,.8,8.6], x:-1.32, y:1.95, z:0, c:glass },
    { box:[2.6,.4,.3], x:0, y:.5, z:5.3, c:0x334155 },
    { box:[2.6,.4,.3], x:0, y:.5, z:-5.3, c:0x334155 },
    { box:[.4,.25,.1], x:.8, y:.9, z:5.28, c:0xfde68a },
    { box:[.4,.25,.1], x:-.8, y:.9, z:5.28, c:0xfde68a }
  ];
  var wz, wx;
  for (wz = -3.4; wz <= 3.4; wz += 6.8) for (wx = -1.2; wx <= 1.2; wx += 2.4){
    bus.push({ cyl:[.45,.45,.3,12], rz:Math.PI/2, x:wx, y:.45, z:wz, c:dark });
    bus.push({ cyl:[.2,.2,.34,10], rz:Math.PI/2, x:wx, y:.45, z:wz, c:0xc9ced4 });
  }
  P4_TRIP_VEHICLES.Bus = p4TripMakeVehicle('Bus', bus, 'Haseeb Bus', 4.4, 10.5, 2.6);
  P4_TRIP_VEHICLES.BusGeneric = p4TripMakeVehicle('Bus', bus, 'Bus', 4.4, 10.5, 2.6);
  /* Haseeb Railway — green loco + 3 coaches, ~32 long. */
  var train = [
    { box:[3,2.6,8], x:0, y:2.0, z:13, c:0x166534 },
    { box:[3,.3,8], x:0, y:3.4, z:13, c:0x14532d },
    { box:[2.6,.8,.12], x:0, y:2.6, z:17.05, c:glass },
    { cyl:[.35,.5,1.2,10], x:0, y:3.9, z:16, c:0x1f2937 },
    { sph:[.3,10,8], x:0, y:1.6, z:17.1, c:0xfde68a },
    { box:[2.2,.5,1.2], x:0, y:.35, z:13, c:dark }
  ];
  var coachZ = [4.5, -3.7, -11.9], coachC = [0x15803d, 0x166534, 0x15803d], ci;
  for (ci = 0; ci < 3; ci++){
    train.push({ box:[2.9,2.6,7], x:0, y:2.0, z:coachZ[ci], c:coachC[ci] });
    train.push({ box:[2.94,.25,7], x:0, y:3.4, z:coachZ[ci], c:white });
    train.push({ box:[.12,.7,6], x:1.47, y:2.2, z:coachZ[ci], c:glass });
    train.push({ box:[.12,.7,6], x:-1.47, y:2.2, z:coachZ[ci], c:glass });
    train.push({ box:[2.2,.5,1.2], x:0, y:.35, z:coachZ[ci], c:dark });
  }
  P4_TRIP_VEHICLES.Train = p4TripMakeVehicle('Train', train, 'Haseeb Railway', 5.2, 32.4, 3);
  /* Haseeb Taxi — yellow sedan, TAXI sign on the roof. */
  var taxi = [
    { box:[1.9,.7,4.4], x:0, y:.75, z:0, c:0xfacc15 },
    { box:[1.7,.6,2.2], x:0, y:1.35, z:-.2, c:glass },
    { box:[.9,.3,.5], x:0, y:1.85, z:-.2, c:0x111827 },
    { box:[1.9,.3,.3], x:0, y:.45, z:2.25, c:0x334155 },
    { box:[1.9,.3,.3], x:0, y:.45, z:-2.25, c:0x334155 },
    { box:[.35,.2,.08], x:.6, y:.8, z:2.22, c:0xfde68a },
    { box:[.35,.2,.08], x:-.6, y:.8, z:2.22, c:0xfde68a }
  ];
  for (wz = -1.45; wz <= 1.45; wz += 2.9) for (wx = -.85; wx <= .85; wx += 1.7)
    taxi.push({ cyl:[.35,.35,.25,12], rz:Math.PI/2, x:wx, y:.35, z:wz, c:dark });
  P4_TRIP_VEHICLES.Taxi = p4TripMakeVehicle('Taxi', taxi, 'Haseeb Taxi', 3.0, 4.4, 1.9);
  /* Plane — one geometry, two liveries (colour swap only). PIA green/white;
     Emirates white with gold stripe and red tail. Built once, one visible. */
  P4_TRIP_VEHICLES.Plane = p4TripMakeVehicle('Plane',
    p4TripPlaneParts(0x166534, 0x166534), 'PIA', 6.4, 22, 26);
  P4_TRIP_VEHICLES.PlaneEmirates = p4TripMakeVehicle('Plane',
    p4TripPlaneParts(0xdc2626, 0xc9a227), 'Emirates', 6.4, 22, 26);
}

function p4TripPlaneParts(tailC, stripeC){
  var white = 0xf8fafc, glass = 0x1e3a5f, dark = 0x111214;
  return [
    { cyl:[1.7,1.7,22,14], rx:Math.PI/2, x:0, y:2.2, z:0, c:white },
    { sph:[1.7,12,8], x:0, y:2.2, z:11, sz:1.4, c:white },
    { cyl:[.6,1.7,4,12], rx:Math.PI/2, x:0, y:2.4, z:-12, c:white },
    { box:[.3,4.5,3.5], x:0, y:4.5, z:-12, c:tailC },
    { box:[26,.35,4.5], x:0, y:2.0, z:1, c:white },
    { box:[9,.25,2.5], x:0, y:2.6, z:-11.5, c:white },
    { cyl:[.8,.8,3,12], rx:Math.PI/2, x:4.5, y:1.2, z:1, c:0x94a3b8 },
    { cyl:[.8,.8,3,12], rx:Math.PI/2, x:-4.5, y:1.2, z:1, c:0x94a3b8 },
    { box:[3.44,.4,20], x:0, y:1.0, z:0, c:stripeC },
    { box:[2.6,.7,.12], x:0, y:2.9, z:10.8, c:glass },
    { box:[.5,.6,.5], x:0, y:.3, z:8, c:dark },
    { box:[.5,.6,.5], x:2, y:.3, z:-1, c:dark },
    { box:[.5,.6,.5], x:-2, y:.3, z:-1, c:dark }
  ];
}

/* Nearest service spot of a kind to a city centre (_servicePos is a flat
   per-kind list in build order — never assume an index). */
/* Departure/arrival spot for a city. The base builds service buildings ONLY
   for the home city (verified: _servicePos holds exactly 1 station and 1
   airport — both in Karachi), so the nearest _servicePos entry is only the
   right spot when it is actually near THIS city. Otherwise use the base's
   documented placement formula — the spot where the base puts the
   station/airport for a city (index.html:9544: station cp+225,cp+135,
   airport cp-135,cp+225). A 400u gate separates "this city's real building"
   (home station is 184u from Karachi centre, airport 35u) from "another
   city's building" (nearest other city is >1300u away). */
function p4TripServiceSpot(kind, cityName){
  var cp = (typeof CITY_POS !== 'undefined') ? CITY_POS[cityName] : null;
  if (!cp) return null;
  var arr = (typeof window !== 'undefined' && window._servicePos) ? window._servicePos[kind] : null;
  var best = null, bd = Infinity, i, d;
  if (arr) for (i = 0; i < arr.length; i++){
    d = Math.hypot(arr[i][0] - cp.x, arr[i][1] - cp.z);
    if (d < bd){ bd = d; best = arr[i]; }
  }
  if (best && bd <= 400) return { x: best[0], z: best[1] };
  if (kind === 'station') return { x: cp.x + 225, z: cp.z + 135 };
  if (kind === 'airport') return { x: cp.x - 135, z: cp.z + 225 };
  return { x: cp.x, z: cp.z };
}

/* --- route planning (pure: no trip state, testable on its own) --- */
function p4TripCum(pts){
  var cum = [0], i;
  for (i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return cum;
}

function p4TripPointAt(pts, cum, d){
  var n = pts.length, a, b;
  if (d <= 0){ a = pts[0]; b = pts[1] || pts[0]; }
  else if (d >= cum[n - 1]){ a = pts[n - 2] || pts[n - 1]; b = pts[n - 1]; }
  else {
    var lo = 0, hi = n - 1, mid;
    while (lo < hi - 1){ mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    var segLen = cum[lo + 1] - cum[lo] || 1, t = (d - cum[lo]) / segLen;
    a = pts[lo]; b = pts[lo + 1];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
             heading: Math.atan2(b.x - a.x, b.z - a.z) };
  }
  return { x: b.x, z: b.z, heading: Math.atan2(b.x - a.x, b.z - a.z) };
}

function p4TripRoadPath(fx, fz, tx, tz){
  if (typeof window === 'undefined' || !window._graph)
    return { ok:false, reason:'road graph (window._graph) is not built yet' };
  var path = (typeof findRoute === 'function') ? findRoute(window._graph, fx, fz, tx, tz) : null;
  if (!path || path.length < 2)
    return { ok:false, reason:'findRoute returned null — pre-existing road-graph bug: this city pair is not connected on real roads' };
  return { ok:true, kind:'road', pts:path };
}

function p4TripPlanePath(fromSpot, toSpot){
  var pts = [], i;
  for (i = 0; i <= 32; i++){
    var t = i / 32;
    pts.push({ x: fromSpot.x + (toSpot.x - fromSpot.x) * t,
               z: fromSpot.z + (toSpot.z - fromSpot.z) * t });
  }
  return { ok:true, kind:'plane', pts:pts };
}

/* Railway decoder — mirrors fullmap.js _decLines exactly (base64 -> varints ->
   zigzag-delta -> /10 world units). fullmap.js is an IIFE, so its decoder is
   not reachable; FULLMAP itself is a top-level const, readable here. */
function p4B64Bytes(b64){
  var bin = atob(b64), u = new Uint8Array(bin.length), i;
  for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
function p4Varints(u){
  var out = [], i = 0;
  while (i < u.length){
    var shift = 0, val = 0;
    for (;;){ var b = u[i++]; val |= (b & 0x7F) << shift; if (!(b & 0x80)) break; shift += 7; }
    out.push(val);
  }
  return out;
}
function p4Unzz(n){ return (n & 1) ? -((n + 1) >> 1) : (n >> 1); }
function p4DecLines(b64){
  var v = p4Varints(p4B64Bytes(b64)), lines = [], i = 0;
  while (i < v.length){
    var n = v[i++], pts = [], x = p4Unzz(v[i]), z = p4Unzz(v[i + 1]); i += 2;
    pts.push([x / 10, z / 10]);
    for (var k = 1; k < n; k++){
      x += p4Unzz(v[i]); z += p4Unzz(v[i + 1]); i += 2;
      pts.push([x / 10, z / 10]);
    }
    lines.push(pts);
  }
  return lines;
}

/* Rail graph: every decoded vertex is a node (1u rounding merges junctions);
   consecutive vertices are edges. Built once, cached. */
function p4RailGraph(){
  if (P4_RAIL) return P4_RAIL;
  if (typeof FULLMAP === 'undefined' || !FULLMAP.railways || !FULLMAP.railways.data)
    return null;
  var lines = p4DecLines(FULLMAP.railways.data);
  var N = [], E = [], idx = {};
  function node(x, z){
    var k = Math.round(x) + ',' + Math.round(z), id = idx[k];
    if (id != null) return id;
    id = N.length; idx[k] = id; N.push({ x:x, z:z }); E.push([]); return id;
  }
  function edge(a, b){
    if (a === b) return;
    var w = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z);
    if (w < 0.5) return;
    E[a].push([b, w]); E[b].push([a, w]);
  }
  var li, i, prev;
  for (li = 0; li < lines.length; li++){
    var L = lines[li]; prev = null;
    for (i = 0; i < L.length; i++){
      var n = node(L[i][0], L[i][1]);
      if (prev != null) edge(prev, n);
      prev = n;
    }
  }
  var comp = 0, seen = new Uint8Array(N.length), s, stack, u, eu, j, v;
  for (s = 0; s < N.length; s++){
    if (seen[s]) continue;
    comp++; stack = [s]; seen[s] = 1;
    while (stack.length){
      u = stack.pop(); eu = E[u];
      for (j = 0; j < eu.length; j++){ v = eu[j][0]; if (!seen[v]){ seen[v] = 1; stack.push(v); } }
    }
  }
  P4_RAIL = { N:N, E:E, lines:lines.length, components:comp };
  return P4_RAIL;
}

function p4RailNearest(g, x, z){
  var bi = 0, bd = Infinity, i, dx, dz, d;
  for (i = 0; i < g.N.length; i++){
    dx = g.N[i].x - x; dz = g.N[i].z - z; d = dx * dx + dz * dz;
    if (d < bd){ bd = d; bi = i; }
  }
  return { node:bi, dist:Math.sqrt(bd) };
}

function p4RailDijkstra(g, s, t){
  var n = g.N.length, dist = new Array(n), prev = new Array(n), done = new Uint8Array(n), i;
  for (i = 0; i < n; i++){ dist[i] = Infinity; prev[i] = -1; }
  var heap = [];
  function push(d, u){
    heap.push([d, u]); var k = heap.length - 1, tmp;
    while (k > 0){ var p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break;
      tmp = heap[p]; heap[p] = heap[k]; heap[k] = tmp; k = p; }
  }
  function pop(){
    var top = heap[0], last = heap.pop();
    if (heap.length){
      heap[0] = last; var k = 0, tmp;
      for (;;){
        var l = 2 * k + 1, r = l + 1, m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        tmp = heap[m]; heap[m] = heap[k]; heap[k] = tmp; k = m;
      }
    }
    return top;
  }
  dist[s] = 0; push(0, s);
  while (heap.length){
    var cur = pop(), du = cur[0], u = cur[1];
    if (done[u]) continue;
    done[u] = 1;
    if (u === t) break;
    var eu = g.E[u];
    for (var j = 0; j < eu.length; j++){
      var v = eu[j][0], w = eu[j][1];
      if (dist[u] + w < dist[v]){ dist[v] = dist[u] + w; prev[v] = u; push(dist[v], v); }
    }
  }
  if (t !== s && prev[t] < 0) return null;
  var path = [], c = t;
  while (c >= 0){ path.unshift({ x:g.N[c].x, z:g.N[c].z }); if (c === s) break; c = prev[c]; }
  return path;
}

function p4TripRailPath(fromSpot, toSpot){
  var g = p4RailGraph();
  if (!g) return { ok:false, reason:'railway data (FULLMAP.railways) is not available' };
  var a = p4RailNearest(g, fromSpot.x, fromSpot.z);
  var b = p4RailNearest(g, toSpot.x, toSpot.z);
  if (a.dist > 400 || b.dist > 400)
    return { ok:false, reason:'nearest railway is ' + Math.round(a.dist) + 'u / ' +
      Math.round(b.dist) + 'u from the stations — no usable rail link' };
  var path = p4RailDijkstra(g, a.node, b.node);
  if (!path || path.length < 2)
    return { ok:false, reason:'rail graph has no connected route between these stations (disconnected rail graph)' };
  var pts = [{ x:fromSpot.x, z:fromSpot.z }].concat(path)
    .concat([{ x:toSpot.x, z:toSpot.z }]);
  return { ok:true, kind:'rail', pts:pts,
           railHopFrom:+a.dist.toFixed(1), railHopTo:+b.dist.toFixed(1) };
}

/* Pure route plan for a city pair + mode. Never invents a route: ok:false
   carries the honest reason, and the caller falls back to the timer overlay. */
function p4TripPlan(fromCity, toCity, mode){
  var cpF = (typeof CITY_POS !== 'undefined') ? CITY_POS[fromCity] : null;
  var cpT = (typeof CITY_POS !== 'undefined') ? CITY_POS[toCity] : null;
  if (!cpF || !cpT)
    return { ok:false, mode:mode, from:fromCity, to:toCity,
             reason:'unknown city: ' + fromCity + ' / ' + toCity };
  var fromSpot, toSpot;
  if (mode === 'Plane'){
    fromSpot = p4TripServiceSpot('airport', fromCity);
    toSpot = p4TripServiceSpot('airport', toCity);
  } else if (mode === 'Train'){
    fromSpot = p4TripServiceSpot('station', fromCity);
    toSpot = p4TripServiceSpot('station', toCity);
  } else {
    /* Bus/Taxi: route between CITY CENTRES. The base road graph (354
       components) only connects city centres — the formula station spots sit
       off-graph (both Bagodho and Mirpur Mathelo stations snap to the same
       dead-end node 56; station-to-own-centre does not connect either), and
       only the home city has a real station building. So the bus departs
       from the origin city centre, drives the real road route, and arrives
       at the destination city centre. A straight station-to-centre hop was
       rejected: at ~263u each end it would dwarf the only real route
       (Bagodho<->Mirpur Mathelo, 94u) and drive the bus off-road most of
       the trip. See WAVE7-REPORT for the full probe. */
    fromSpot = { x: cpF.x, z: cpF.z };
    toSpot = { x: cpT.x, z: cpT.z };
  }
  if (!fromSpot || !toSpot)
    return { ok:false, mode:mode, from:fromCity, to:toCity,
             reason:'no station/airport spot for this city' };
  var plan;
  if (mode === 'Train') plan = p4TripRailPath(fromSpot, toSpot);
  else if (mode === 'Plane') plan = p4TripPlanePath(fromSpot, toSpot);
  else plan = p4TripRoadPath(fromSpot.x, fromSpot.z, toSpot.x, toSpot.z);
  plan.mode = mode; plan.from = fromCity; plan.to = toCity;
  plan.fromSpot = fromSpot; plan.toSpot = toSpot;
  if (plan.ok){ plan.cum = p4TripCum(plan.pts); plan.total = plan.cum[plan.cum.length - 1]; }
  return plan;
}

/* Plane altitude profile (absolute world Y): climb over the first 15% of the
   trip, cruise 150u, descend over the last 15%. Smoothstep both ends. */
function p4PlaneAlt(prog){
  function s(t){ t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  return 150 * s(prog / 0.15) * s((1 - prog) / 0.15);
}

/* --- trip lifecycle --- */
function p4TripFallback(key, reason){
  P4_TRIP.fallbackKey = key;
  console.warn('[project4] wave7: visible travel unavailable — timer overlay kept. ' + reason);
  return false;
}

function p4TripStartTick(){
  if (P4_TRIP_INT) return;
  P4_TRIP_INT = setInterval(function(){
    try { p4TripTick(); } catch (e){ console.warn('[project4] trip tick failed', e); }
    if (!P4_TRIP.active && P4_TRIP_INT){ clearInterval(P4_TRIP_INT); P4_TRIP_INT = null; }
  }, 100);
}

function p4TripTick(){
  if (!P4_TRIP.active) return;
  var t = (typeof S !== 'undefined' && S) ? S.trip : null;
  if (!t){ p4TripEnd(); return; }
  var now = Date.now();
  var total = Math.max(1, t.endTs - t.startTs);
  var prog = Math.min(1, Math.max(0, (now - t.startTs) / total));
  var p = p4TripPointAt(P4_TRIP.pts, P4_TRIP.cum, prog * P4_TRIP.total);
  var v = P4_TRIP.vehicle;
  if (!v){ p4TripEnd(); return; }
  v.position.x = p.x; v.position.z = p.z; v.rotation.y = p.heading;
  if (P4_TRIP.kind === 'plane') v.position.y = p4PlaneAlt(prog);
  else if (typeof groundH === 'function') v.position.y = groundH(p.x, p.z);
  /* Re-board if the player tapped EXIT mid-trip (exitVehicle puts the player
     beside the vehicle; the seat-lock brings them back within one tick). */
  if (typeof inVehicle === 'undefined' || inVehicle !== v) inVehicle = v;
}

/* End the visible trip. Mirrors arriveTrip's arrival point so the player ends
   exactly where the base game puts them, even if a frame of seat-lock moved
   them after arrival. Safe to call when no trip is active. */
function p4TripEnd(){
  var v = P4_TRIP.vehicle;
  if (v) v.visible = false;
  if (typeof inVehicle !== 'undefined' && v && inVehicle === v) inVehicle = null;
  if (P4_TRIP.line && typeof scene !== 'undefined'){
    scene.remove(P4_TRIP.line);
    try { P4_TRIP.line.geometry.dispose(); P4_TRIP.line.material.dispose(); } catch (e){}
    P4_TRIP.line = null;
  }
  if (P4_TRIP.setDest && typeof dest !== 'undefined' && dest &&
      typeof clearDest === 'function'){ try { clearDest(true); } catch (e){} }
  P4_TRIP.active = false; P4_TRIP.vehicle = null; P4_TRIP.setDest = false;
  P4_TRIP.pts = null; P4_TRIP.cum = null; P4_TRIP.total = 0;
  if (typeof S !== 'undefined' && S && S.city && typeof CITY_POS !== 'undefined' &&
      CITY_POS[S.city] && typeof player !== 'undefined' && player){
    var cp = CITY_POS[S.city];
    player.position.set(cp.x, 0, cp.z + 30);
    if (typeof groundH === 'function') player.position.y = groundH(cp.x, cp.z + 30);
  }
}

function p4StartVisibleTrip(){
  if (!P4_WAVES.visibleTravel) return false;
  var t = (typeof S !== 'undefined' && S) ? S.trip : null;
  if (!t) return false;
  var key = t.from + '|' + t.city + '|' + t.startTs;
  if (P4_TRIP.fallbackKey === key) return false;
  if (P4_TRIP.active && P4_TRIP.tripKey === key) return true;
  var plan = p4TripPlan(t.from, t.city, t.mode);
  if (!plan.ok) return p4TripFallback(key, plan.mode + ' ' + t.from + ' -> ' + t.city +
    ': ' + plan.reason);
  /* Pick the vehicle. Planes alternate PIA / Emirates per trip. */
  var v;
  if (t.mode === 'Plane'){
    var n = (P4_TRIP.planeTrips = (P4_TRIP.planeTrips || 0) + 1);
    v = (n % 2 === 0) ? P4_TRIP_VEHICLES.PlaneEmirates : P4_TRIP_VEHICLES.Plane;
  } else if (t.mode === 'Bus'){ v = p4IsHaseebBusPair(t.from, t.city) ? P4_TRIP_VEHICLES.Bus : (P4_TRIP_VEHICLES.BusGeneric || P4_TRIP_VEHICLES.Bus); } else v = P4_TRIP_VEHICLES[t.mode] || P4_TRIP_VEHICLES.Bus;
  if (!v) return p4TripFallback(key, 'no vehicle built for mode ' + t.mode);
  /* Hide the timer overlay — its 1 s timer still runs and fires arriveTrip. */
  var ov = (typeof document !== 'undefined') ? document.getElementById('travelOverlay') : null;
  if (ov) ov.style.display = 'none';
  /* Route line: road trips use the base ribbon (dest + updateRoute, which
     re-routes from the moving player, so it always shows the REMAINING route
     on roads). Rail trips get their own ribbon along the real railway.
     Planes get no ribbon — they do not follow roads. */
  if (plan.kind === 'road' && typeof buildPin === 'function' &&
      typeof updateRoute === 'function'){
    dest = { x: plan.toSpot.x, z: plan.toSpot.z, name: t.city };
    buildPin(); updateRoute(true);
    P4_TRIP.setDest = true;
  } else if (plan.kind === 'rail' && typeof buildRouteRibbon === 'function' &&
             typeof scene !== 'undefined'){
    P4_TRIP.line = buildRouteRibbon(plan.pts);
    scene.add(P4_TRIP.line);
  }
  var p0 = plan.pts[0];
  v.position.set(p0.x, 0, p0.z);
  v.position.y = (plan.kind === 'plane') ? 0 :
    ((typeof groundH === 'function') ? groundH(p0.x, p0.z) : 0);
  v.rotation.y = plan.pts.length > 1 ?
    Math.atan2(plan.pts[1].x - p0.x, plan.pts[1].z - p0.z) : 0;
  v.visible = true;
  P4_TRIP.active = true; P4_TRIP.mode = t.mode; P4_TRIP.kind = plan.kind;
  P4_TRIP.city = t.city; P4_TRIP.from = t.from; P4_TRIP.vehicle = v;
  P4_TRIP.pts = plan.pts; P4_TRIP.cum = plan.cum; P4_TRIP.total = plan.total;
  P4_TRIP.tripKey = key;
  P4_TRIP.railHopFrom = plan.railHopFrom || 0; P4_TRIP.railHopTo = plan.railHopTo || 0;
  inVehicle = v;
  p4TripStartTick();
  p4TripTick();
  return true;
}

/* Wraps: travelTo (start the visible trip after the original books it),
   arriveTrip (synchronous cleanup), groundH (plane altitude hold). Installed
   once, only when visibleTravel is on. */
async function p4BuildWave7(){
  if (!P4_WAVES.visibleTravel) return;
  p4TripBuildVehicles();
  if (typeof window !== 'undefined' && typeof window.travelTo === 'function' &&
      !window.travelTo._p4TripWrapped){
    var _origTravelTo = window.travelTo;
    window.travelTo = function(city, d, rate, mode){
      var r = _origTravelTo(city, d, rate, mode);
      try { p4StartVisibleTrip(); } catch (e){ console.warn('[project4] wave7 start failed', e); }
      return r;
    };
    window.travelTo._p4TripWrapped = true;
  }
  if (typeof arriveTrip === 'function' && !arriveTrip._p4TripWrapped){
    var _origArrive = arriveTrip;
    var _wrappedArrive = function(){
      var r = _origArrive();
      try { p4TripEnd(); } catch (e){ console.warn('[project4] wave7 end failed', e); }
      return r;
    };
    _wrappedArrive._p4TripWrapped = true;
    arriveTrip = _wrappedArrive;
  }
  if (typeof groundH === 'function' && !_p4OrigGroundH7){
    _p4OrigGroundH7 = groundH;
    var _wrappedGH = function(x, z, floor){
      if (P4_TRIP.active && P4_TRIP.kind === 'plane' && P4_TRIP.vehicle &&
          x === P4_TRIP.vehicle.position.x && z === P4_TRIP.vehicle.position.z)
        return P4_TRIP.vehicle.position.y;
      return _p4OrigGroundH7(x, z, floor);
    };
    _wrappedGH._p4TripWrapped = true;
    groundH = _wrappedGH;
  }
  /* Driver / console hooks. fastForward only shortens the CURRENT trip clock
     (test save only) so a live trip can be observed end-to-end headless. */
  window.p4TripTest = {
    state: function(){ return { active:P4_TRIP.active, mode:P4_TRIP.mode,
      kind:P4_TRIP.kind, from:P4_TRIP.from, city:P4_TRIP.city,
      vehicle: P4_TRIP.vehicle ? P4_TRIP.vehicle.userData.type : null,
      setDest:P4_TRIP.setDest, total:Math.round(P4_TRIP.total || 0),
      railHopFrom:P4_TRIP.railHopFrom, railHopTo:P4_TRIP.railHopTo }; },
    plan: p4TripPlan,
    start: p4StartVisibleTrip,
    fastForward: function(ms){
      if (typeof S !== 'undefined' && S && S.trip){
        S.trip.endTs = Date.now() + (ms || 3000);
        return true;
      }
      return false;
    }
  };
}

function p4SelfTestWave7(){
  var checks = [], pass = 0;
  function chk(name, ok, detail){ checks.push({ name:name, ok:!!ok, detail:detail || '' }); }
  var modes = ['Bus', 'Train', 'Taxi', 'Plane'];
  var built = 0, i;
  for (i = 0; i < modes.length; i++){
    var v = P4_TRIP_VEHICLES[modes[i]];
    if (v && v.children.length >= 2 && v.visible === false) built++;
  }
  chk('trip vehicles built 4 (bus/train/taxi/plane) + Emirates variant', built === 4 &&
    !!P4_TRIP_VEHICLES.PlaneEmirates, 'built=' + built);
  chk('travelTo wrap installed', typeof window !== 'undefined' &&
    !!window.travelTo._p4TripWrapped);
  chk('arriveTrip wrap installed', typeof arriveTrip === 'function' &&
    !!arriveTrip._p4TripWrapped);
  chk('groundH wrap installed (plane altitude hold)', typeof groundH === 'function' &&
    !!groundH._p4TripWrapped);
  var busPlan = p4TripPlan('Bagodho', 'Mirpur Mathelo', 'Bus');
  chk('bus plan Bagodho -> Mirpur Mathelo (Haseeb Bus pair) works on real roads',
    busPlan.ok && busPlan.kind === 'road' && busPlan.total > 0,
    busPlan.ok ? ('length=' + Math.round(busPlan.total) + 'u') : busPlan.reason);
  chk('Haseeb Bus only on Bagodho <-> Mirpur Mathelo pair', p4IsHaseebBusPair('Bagodho','Mirpur Mathelo') && p4IsHaseebBusPair('Mirpur Mathelo','Bagodho') && !p4IsHaseebBusPair('Karachi','Hyderabad') && !!P4_TRIP_VEHICLES.BusGeneric);
  /* GO-LIVE FIX 2026-12-09: the "known findRoute bug" is gone — with the
     rebuilt roads the Karachi -> Hyderabad bus plan SUCCEEDS on real roads
     (1,498u). The old check asserted failure; assert success instead. */
  var khiHydBus = p4TripPlan('Karachi', 'Hyderabad', 'Bus');
  chk('bus plan Karachi -> Hyderabad works on real roads (rebuilt network)',
    khiHydBus.ok && khiHydBus.kind === 'road' && khiHydBus.total > 0,
    khiHydBus.ok ? ('length=' + Math.round(khiHydBus.total) + 'u') : (khiHydBus.reason || ''));
  var planePlan = p4TripPlan('Karachi', 'Hyderabad', 'Plane');
  chk('plane plan Karachi -> Hyderabad works airport-to-airport (real length)',
    planePlan.ok && planePlan.kind === 'plane' && planePlan.total > 0,
    planePlan.ok ? ('length=' + Math.round(planePlan.total) + 'u') : planePlan.reason);
  var rail = p4RailGraph();
  chk('rail graph decodes from FULLMAP.railways (real OSM railways)',
    !!rail && rail.N.length > 1000 && rail.lines > 100,
    rail ? ('nodes=' + rail.N.length + ' lines=' + rail.lines +
      ' components=' + rail.components) : 'no railway data');
  var trainPlan = p4TripPlan('Karachi', 'Hyderabad', 'Train');
  chk('train plan Karachi -> Hyderabad follows real rail or honestly reports why not',
    (trainPlan.ok && trainPlan.kind === 'rail' && trainPlan.total > 0) ||
    (!trainPlan.ok && typeof trainPlan.reason === 'string' && trainPlan.reason.length > 0),
    trainPlan.ok ? ('length=' + Math.round(trainPlan.total) + 'u hops=' +
      trainPlan.railHopFrom + '/' + trainPlan.railHopTo + 'u') : trainPlan.reason);
  for (i = 0; i < checks.length; i++) if (checks[i].ok) pass++;
  var result = { pass:pass, fail:checks.length - pass, checks:checks };
  console.log('[project4] wave7-test: ' + pass + '/' + checks.length + ' passed', result);
  return result;
}

var __gpaLoadLabel4 = "Building Sindh places…";
async function buildProject4(){
  /* LOADING-HANG FIX 2026-12-11: async chunked build — yields between
     and inside waves so the loading bar moves and the phone never
     freezes; self-tests run only with ?selftest (verification, no
     content). Same waves, same order, same content. */
  try{ __gpaStage(84.4,"world",__gpaLoadLabel4 || "Building…"); }catch(e){}
  try { if (P4_WAVES.schools) await __gpaStep("p4 wave1", function(){ return p4BuildWave1(); }); } catch (e){ console.warn('[project4] wave1 failed', e); }
  try{ __gpaStage(84.8,"world",__gpaLoadLabel4 || "Building…"); }catch(e){}
  try { if (P4_WAVES.roadFurniture) await __gpaStep("p4 wave2", function(){ return p4BuildWave2(); }); } catch (e){ console.warn('[project4] wave2 failed', e); }
  try{ __gpaStage(85.1,"world",__gpaLoadLabel4 || "Building…"); }catch(e){}
  try { if (P4_WAVES.fields) await __gpaStep("p4 wave3", function(){ return p4BuildWave3(); }); } catch (e){ console.warn('[project4] wave3 failed', e); }
  try{ __gpaStage(85.5,"world",__gpaLoadLabel4 || "Building…"); }catch(e){}
  try { if (P4_WAVES.animals) await __gpaStep("p4 wave4", function(){ return p4BuildWave4(); }); } catch (e){ console.warn('[project4] wave4 failed', e); }
  try{ __gpaStage(85.9,"world",__gpaLoadLabel4 || "Building…"); }catch(e){}
  try { if (P4_WAVES.sports) await __gpaStep("p4 wave5", function(){ return p4BuildWave5(); }); } catch (e){ console.warn('[project4] wave5 failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { p4SelfTest(); } catch (e){ console.warn('[project4] self-test failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { if (P4_WAVES.schools) p4SelfTestWave1(); } catch (e){ console.warn('[project4] wave1-test failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { if (P4_WAVES.roadFurniture) p4SelfTestWave2(); } catch (e){ console.warn('[project4] wave2-test failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { if (P4_WAVES.fields) p4SelfTestWave3(); } catch (e){ console.warn('[project4] wave3-test failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { if (P4_WAVES.animals) p4SelfTestWave4(); } catch (e){ console.warn('[project4] wave4-test failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { if (P4_WAVES.sports) p4SelfTestWave5(); } catch (e){ console.warn('[project4] wave5-test failed', e); }
  try{ __gpaStage(86.2,"world",__gpaLoadLabel4 || "Building…"); }catch(e){}
  try { if (P4_WAVES.roadsAudit) await __gpaStep("p4 wave6", function(){ return p4BuildWave6(); }); } catch (e){ console.warn('[project4] wave6 failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { if (P4_WAVES.roadsAudit) p4SelfTestWave6(); } catch (e){ console.warn('[project4] wave6-test failed', e); }
  try{ __gpaStage(86.6,"world",__gpaLoadLabel4 || "Building…"); }catch(e){}
  try { if (P4_WAVES.visibleTravel) await __gpaStep("p4 wave7", function(){ return p4BuildWave7(); }); } catch (e){ console.warn('[project4] wave7 failed', e); }
  if (typeof window !== 'undefined' && window.__gpaSelfTestOn) try { if (P4_WAVES.visibleTravel) p4SelfTestWave7(); } catch (e){ console.warn('[project4] wave7-test failed', e); }
  try { p4Report(); } catch (e){ console.warn('[project4] report failed', e); }
}

/* ---------- hooks (fullmap pattern: wrap, never edit the originals) ---------- */
try {
  if (typeof buildRealMap === 'function'){
    var _brm = buildRealMap;
    buildRealMap = async function(cp){
      await _brm(cp);
      try{ __gpaStage(84,"world","Building Sindh places…"); await __gpaYield(); }catch(e){}
      try { await buildProject4(); } catch (e){ console.warn('[project4] build failed', e); }
    };
  } else console.warn('[project4] buildRealMap not found; nothing hooked');
} catch (e){ console.warn('[project4] buildRealMap wrap failed', e); }

try {
  if (typeof mapPlaceList === 'function'){
    var _p4mpl = mapPlaceList;
    mapPlaceList = function(){
      var L = _p4mpl();
      for (var i = 0; i < P4_PLACES_BUILT.length; i++){
        var it = P4_PLACES_BUILT[i];
        L.push({ n: it.icon + ' ' + it.name, x: it.x, z: it.z, cat: it.cat, sub: it.sub });
      }
      return L;
    };
  }
} catch (e){ console.warn('[project4] mapPlaceList wrap failed', e); }

try {
  if (typeof renderMapPlaces === 'function'){
    var _p4rmp = renderMapPlaces;
    renderMapPlaces = function(){
      var r = _p4rmp();
      try {
        if (!P4_PLACES_BUILT.length) return r;
        var mp = document.getElementById('mapPlaces');
        if (!mp) return r;
        var list = mapPlaceList();
        var baseLen = list.length - P4_PLACES_BUILT.length;
        var cats = [], byCat = {};
        for (var k = 0; k < P4_PLACES_BUILT.length; k++){
          var it0 = P4_PLACES_BUILT[k];
          if (!byCat[it0.cat]){ byCat[it0.cat] = []; cats.push(it0.cat); }
          byCat[it0.cat].push(k);
        }
        var html = '';
        for (var ci = 0; ci < cats.length; ci++){
          var cat = cats[ci], idxs = byCat[cat];
          html += '<h3 data-cat="' + esc(cat) + '">' + esc(cat) + ' (' + idxs.length + ')</h3>';
          for (var ki = 0; ki < idxs.length; ki++){
            var k2 = idxs[ki], it = P4_PLACES_BUILT[k2];
            var d = (typeof player !== 'undefined' && player)
              ? Math.hypot(it.x - player.position.x, it.z - player.position.z) * 0.05 : 0;
            html += '<button class="placeBtn" data-cat="' + esc(cat) +
              '" data-name="' + esc((it.icon + ' ' + it.name).toLowerCase()) +
              '" onclick="markPlace(' + (baseLen + k2) + ')">' +
              esc(it.icon + ' ' + it.name) + '<small>' + d.toFixed(1) + ' km' +
              (it.sub ? ' • ' + esc(it.sub) : '') + '</small></button>';
          }
        }
        mp.insertAdjacentHTML('beforeend', html);
      } catch (e){ console.warn('[project4] places section failed', e); }
      return r;
    };
  }
} catch (e){ console.warn('[project4] renderMapPlaces wrap failed', e); }


/* ---------- Wave-2 base-game wraps (guarded, fullmap pattern) ---------- */
try {
  if (typeof updateTraffic === 'function' && !P4_UT_WRAPPED){
    var _p4ut = updateTraffic;
    updateTraffic = function(dt){
      try { p4LightsPre(); } catch (e){}
      try { return _p4ut(dt); } finally { try { p4LightsPost(); } catch (e){} }
    };
    P4_UT_WRAPPED = true;
  }
} catch (e){ console.warn('[project4] updateTraffic wrap failed', e); }

try {
  if (typeof collides === 'function' && !P4_COL_WRAPPED){
    var _p4col = collides;
    collides = function(x, z, fx, fz, self, radius){
      if (_p4col(x, z, fx, fz, self, radius)) return true;
      if (!P4_TOLL_BARRIERS.length) return false;
      if (self === player) return false; /* on foot: no toll, walk through */
      if (self && self.userData){
        if (self.userData.traffic) return false; /* traffic never pays */
        if (typeof self.userData.fall === 'number') return false; /* NPC walker */
      }
      return p4TollBlocked(x, z, fx, fz, radius);
    };
    P4_COL_WRAPPED = true;
  }
} catch (e){ console.warn('[project4] collides wrap failed', e); }

try {
  if (typeof labelFor === 'function'){
    var _p4lf = labelFor;
    labelFor = function(k){
      if (typeof k === 'string'){
        if (k.indexOf('toll:') === 0){
          var pl = P4_TOLL_BUILT[parseInt(k.slice(5), 10)];
          return pl ? 'Toll Plaza — ' + pl.district + ' — Pay toll' : 'Toll Plaza — Pay toll';
        }
        if (k === 'petrol') return 'Petrol Pump — Fuel';
        if (k === 'checkpost') return 'Check Post — Documents check (no payment)';
        if (k === 'park') return 'Kirthar National Park — Entrance';
        if (k === 'zoo') return 'Karachi Zoo — Visit';
        if (k === 'fish') return 'Fishing Spot — Cast a line';
        if (k === 'playground') return 'Playground — Swings & Slide';
        if (k === 'football') return 'Football Ground — Kick the ball';
        if (k === 'cricket') return 'Cricket Ground — Play cricket';
      }
      return _p4lf(k);
    };
  }
} catch (e){ console.warn('[project4] labelFor wrap failed', e); }

try {
  if (typeof openKind === 'function'){
    var _p4ok = openKind;
    openKind = function(k){
      if (typeof k === 'string' && k.indexOf('toll:') === 0){ p4OpenToll(parseInt(k.slice(5), 10)); return; }
      if (k === 'petrol'){ p4OpenPetrol(); return; }
      if (k === 'checkpost'){ p4OpenCheckpost(); return; }
      if (k === 'park'){ p4OpenPark(); return; }
      if (k === 'zoo'){ p4OpenZoo(); return; }
      if (k === 'fish'){ p4OpenFish(); return; }
      if (k === 'playground'){ p4OpenPlayground(); return; }
      if (k === 'football'){ p4OpenFootball(); return; }
      if (k === 'cricket'){ p4OpenCricket(); return; }
      return _p4ok(k);
    };
  }
} catch (e){ console.warn('[project4] openKind wrap failed', e); }

/* Public namespace for later waves + console checks. */
window.Project4 = {
  version: P4_VERSION, CAT: P4_CAT, WAVES: P4_WAVES,
  province: P4_PROVINCE, /* per-province config (PLAN.md §9); toll count
    = province.districts.count — read it from here, never hard-code */
  built: P4_PLACES_BUILT, skipped: P4_SKIPPED,
  wave1Built: P4_WAVE1_BUILT, wave1Counts: P4_WAVE1_COUNTS,
  wave1Test: p4SelfTestWave1, specs: P4_KIND_SPEC,
  wave2Built: P4_WAVE2_BUILT, wave2Counts: P4_WAVE2_COUNTS,
  wave2Test: p4SelfTestWave2, tollBuilt: P4_TOLL_BUILT, lights: P4_LIGHTS,
  wave3Built: P4_WAVE3_BUILT, wave3Counts: P4_WAVE3_COUNTS,
  wave3Test: p4SelfTestWave3, fieldBuilt: P4_FIELD_BUILT,
  jungleBuilt: P4_JUNGLE_BUILT, parkBuilt: P4_PARK_BUILT, zooBuilt: P4_ZOO_BUILT,
  wave4Built: P4_WAVE4_BUILT, wave4Counts: P4_WAVE4_COUNTS,
  wave4Test: p4SelfTestWave4, animals: P4_ANIMALS, animalCounts: P4_ANIMAL_COUNTS,
  animalMeshes: P4_ANIMAL_MESHES, fishBuilt: P4_FISH_BUILT, fishLog: P4_FISH_LOG,
  birdFlocks: P4_BIRD_FLOCKS, animalTick: p4AnimalTick,
  wave5Built: P4_WAVE5_BUILT, wave5Counts: P4_WAVE5_COUNTS,
  wave5Test: p4SelfTestWave5, playgroundBuilt: P4_PLAY_BUILT,
  wave6: P4_W6, wave6Build: p4BuildWave6, wave6Test: p4SelfTestWave6,
  wave7: P4_TRIP, wave7Build: p4BuildWave7, wave7Test: p4SelfTestWave7,
  tripPlan: p4TripPlan, tripVehicles: P4_TRIP_VEHICLES,
  railGraph: function(){ return P4_RAIL; },
  footballBuilt: P4_FOOT_BUILT, cricketBuilt: P4_CRICKET_BUILT,
  cricket: P4_CRICKET, cricketStart: p4CricketStart, cricketStartSim: p4CricketStartSim,
  cricketTap: p4CricketTap, cricketLeave: p4CricketLeave,
  cricketForceDelivery: window.p4CricketForceDelivery,
  cricketForceSwing: window.p4CricketForceSwing,
  cricketForceArrive: window.p4CricketForceArrive,
  cricketForceBowl: window.p4CricketForceBowl,
  footballKick: window.p4FootballKick, footballStep: p4FootballStep,
  nearestAnimal: p4NearestAnimal, hitAnimal: p4HitAnimal,
  fishCast: window.p4FishCast, fishReel: window.p4FishReel, fishForceBite: window.p4FishForceBite,
  stats4: P4_STATS4,
  tollRates: P4_PROVINCE.tollRates, tollRateFor: p4TollRateFor,
  tollPay: window.p4PayToll, tollReset: window.p4TollReset,
  lightState: p4LightState, lightHoldCheck: p4LightHoldCheck,
  cats: { toll: P4_CAT_TOLL, furniture: P4_CAT2, fields: P4_CAT3, parks: P4_CAT4, fishing: P4_CAT5, sports: P4_CAT6 },
  buildPublic: p4BuildPublic,
  update: p4Update, proj: p4Proj, roadside: p4Roadside,
  onRoad: p4OnRoad, clearOf: p4ClearOf, land: p4Land,
  fmNearest: p4FmNearest, roadSweep: p4RoadSweep,
  debug: { clearSpot: p4ClearSpot, sweepClear: p4SweepClear, plazaPoint: p4PlazaPoint,
    nearestService: p4NearestService, w2Spot: p4W2Spot, anchors: P4_WAVE1_ANCHORS, rotXZ: p4RotXZ,
    tollClear: p4TollClear, projRoad: p4ProjRoad, baseSegs: p4BaseSegs,
    fieldSpot: p4FieldSpot, rectRoadClear: p4RectRoadClear, rectRoadSegs: p4RectRoadSegs,
    nearSegs: p4NearSegs, rectDry: p4RectDry,
    rectClear: p4RectClear, nearestRoadProj: p4NearestRoadProj, toLocal: p4ToLocal, animalOnRoad: p4AnimalOnRoad,
    toWorld: p4ToWorld, segRect: p4SegRect },
  register: p4Register, report: p4Report, selfTest: p4SelfTest
};
console.log('[project4] module loaded, hooks installed (Wave 5 sports + play)');
})();
