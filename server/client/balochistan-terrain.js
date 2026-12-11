/* Balochistan terrain colouring data — Wave 3 (project6.js p6BuildGround).
   Sand: OSM natural=sand / landuse=desert polygons in Balochistan
   (balochistan_wave3_land.geojson, area 1..500 km2), as bboxes, largest
   first — plus one box around the verified Kharan Desert point
   (28.583N, 65.417E, near Kharan town): OSM sand is mapped as one giant
   14,234 km2 'Kharan Desert' polygon whose bbox would paint half the
   province, so the box marks the dune-field area, not a surveyed
   polygon (P5 Cholistan precedent). The giant Kharan (14,234 km2) and
   Registan (2,820 km2) polygons are recorded in tools/wave3-osm.json,
   not bbox-painted.
   Forest: OSM landuse=forest / natural=wood polygons (area >= 5 km2),
   as bboxes, largest first. The Ziarat juniper forest is mapped as
   scattered unnamed wood polygons (largest 83.53 km2, relation
   17896123); no single named 'Ziarat Juniper Forest' polygon exists.
   Mountains: authored boxes around real named ranges — Sulaiman Range
   (NE border) and Ziarat hills — approximations, not surveyed
   boundaries. Coast: authored Makran coastal strip box — approximation.
   All boxes are [lonMin, lonMax, latMin, latMax]. Priority in
   p6GroundColor: forest > sand > mountains > coast > plains. */
window._p6Terrain = {
  sand: [[65.15, 65.7, 28.35, 28.8], [66.1116, 66.5266, 25.4046, 25.5434], [66.3311, 66.4252, 25.6167, 25.6715], [61.8841, 62.0801, 25.103, 25.1268], [65.4606, 65.5248, 25.3897, 25.4138], [62.4697, 62.5206, 25.2855, 25.3132], [65.1261, 65.1604, 27.416, 27.4553], [66.6698, 66.7042, 25.2592, 25.2904], [66.3061, 66.3316, 25.6186, 25.6559], [63.4482, 63.486, 25.2265, 25.2515], [64.0941, 64.1814, 25.3259, 25.3367], [66.2981, 66.3212, 25.6314, 25.6624], [66.0437, 66.0778, 25.4308, 25.4506], [66.4253, 66.4472, 25.5973, 25.6132], [66.4818, 66.5093, 25.484, 25.4966], [65.9751, 65.993, 29.5894, 29.6062], [62.4804, 62.5023, 25.2841, 25.2969], [64.6276, 64.6397, 25.2371, 25.2505]],
  forest: [[67.6413, 67.8121, 30.3026, 30.4182], [69.8788, 69.9914, 31.3644, 31.5375], [69.4874, 69.7885, 29.7, 29.9918], [69.9049, 69.9499, 31.5317, 31.6896], [67.7928, 67.9366, 30.3618, 30.4272], [67.6058, 67.6607, 30.3529, 30.44], [70.0393, 70.0914, 30.9884, 31.1228], [70.0541, 70.1068, 31.2168, 31.3366], [67.7901, 67.8608, 30.3505, 30.3981], [70.0877, 70.1684, 30.7361, 30.7979], [67.4168, 67.5, 30.4052, 30.4384], [69.6422, 69.7193, 29.9021, 29.9562], [69.6302, 69.6674, 31.4287, 31.4915], [70.028, 70.0698, 31.129, 31.2068], [69.9177, 69.9513, 31.6894, 31.7574], [69.915, 69.9414, 31.7452, 31.8387], [67.974, 68.0634, 30.2591, 30.3081], [69.6995, 69.749, 31.578, 31.6341], [70.0092, 70.0434, 31.2801, 31.3665], [70.0288, 70.0767, 30.5678, 30.607], [67.8535, 67.9298, 30.3524, 30.3765], [69.8152, 69.8457, 31.3288, 31.3999]],
  mountains: [[69.3, 70.3, 29.0, 32.1], [67.55, 67.95, 30.25, 30.55]],
  ziarat: [67.55, 67.95, 30.25, 30.55], /* Wave 9 cold zone: Ziarat town
    (30.39833, 67.73333) + juniper hills — same box as the Ziarat
    mountains box above; read by p6InZiarat (project6.js). */
  coast: [60.88, 66.95, 24.89, 25.35]
};
