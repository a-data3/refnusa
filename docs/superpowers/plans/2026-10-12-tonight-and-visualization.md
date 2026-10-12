# Tonight's build and the visualization concept (planned 2026-10-12, operator)

## Tonight's build

The operator said: "Go for kbli, food prices. Publish and deploy all data that passed reviewer."

1. **Sonnet builder.** Each dataset gets an API route, an MCP tool, tests, a docs section and a
   changelog entry.
   - **`kbli`:** KBLI 2020, from the BPS PDF (Peraturan BPS 2/2020). The five levels:
     kategori, golongan pokok, golongan, subgolongan, kelompok. Code, title and description,
     searchable.
   - **`food_prices`:** PIHPS per province, as a monthly snapshot of the main commodities (beras,
     cabai, bawang, gula, minyak goreng, daging, telur), refreshed monthly from the PIHPS JSON
     endpoint.
   - **Small confirmed tables:**
     - PPN 12% (PMK 131/2024);
     - bea meterai Rp10.000 (UU 10/2020 Pasal 5);
     - cukai hasil tembakau 2025 (PMK 97/2024);
     - ojol zone tariffs (KP 667/2022);
     - zakat 2026 (SK BAZNAS 14 and 15/2026);
     - beras HET (Perbadan 5/2024);
     - LPG 3 kg HET for Jatim (Kepgub 801/2024).
2. **Sonnet verifier** on every figure, from the saved documents.
3. **Opus review**, then deploy and push.

## Visualization concept

The operator's idea:
- a full-screen map of Indonesia;
- a dataset dropdown;
- hovering a province shows its value above it;
- non-location data gets its own chart instead of the map;
- a period menu, for example UMP 2020.

### What we have now

| Dataset | Map level | Years in the database today |
|---|---|---|
| UMP | province | 2026 only (29 of 38) |
| UMK | kabupaten/kota | 2026 only (123 of 514) |
| Prayer times | kabupaten/kota | any date (computed) |
| Food prices (tonight) | province | from the first snapshot on |
| Holidays | none, a calendar | 2026, 2027 |
| PPh 21 TER, PTKP | none, a step chart | current |
| BPJS, fuel, passport, bank codes | none, a bar chart or table | current |
| Postal codes, wilayah | kabupaten/kota, a drill-down | current |

**History is missing.** UMP 2020 to 2025 needs gathering. BPS publishes a UMP table by province
and year, which is one source for every year; each year's governor decrees are the stricter
source.

### What the map needs

- **Boundaries:** a 38-province GeoJSON for 2023 on, and the 34 provinces for 2020 to 2022 (Papua
  was split in 2022). Kabupaten/kota boundaries for UMK and prayer times. Sources to gather: BIG
  (Ina-Geoportal), geoBoundaries, the BPS map.
- **Size:** simplify at build time (the mapshaper method) and pre-render SVG paths into the page.
  No map library at runtime; this keeps zero dependencies and the CSP `script-src 'self'`. Targets:
  about 150 KB for provinces, about 600 KB for kabupaten/kota.
- **Phones:** hover becomes tap, a bottom sheet shows the value, and a sorted list sits under the
  map.
- **Accessibility:** regions focusable by keyboard, and a data table toggle next to every map.
- **Gaps visible:** regions with no confirmed value are grey and say "not yet sourced".

### Traffic levers, which matter more than the map itself

1. **One indexable page per dataset, year and region**, built statically:
   - "UMP 2026 Jawa Barat";
   - "Jadwal sholat Bandung hari ini" (514 cities; a daily search);
   - "Kode pos <kelurahan>" (83k);
   - "Libur nasional 2026".

   Each page carries the map or chart, the figure, the decree, and the API call.
2. **Calculators from data we already have:**
   - gaji bersih: UMK, BPJS, PPh 21 TER and PTKP together;
   - PPh 21;
   - BPJS contributions.

   People search these every payday.
3. **Embeddable widgets:** a prayer times widget and a UMP map that sites can embed, each with a
   link back.
4. **Listing day:** the MCP registry, Smithery and Glama (waiting on the operator).

## Order proposed

1. Tonight: the build above, plus Haiku gathers for UMP history 2020 to 2025 and for the
   boundary files.
2. Next: a local prototype of the map page (UMP and prayer times first), reviewed with renders,
   then deployed.
3. Then the per-region pages and the gaji bersih calculator.

## The operator's decisions (2026-10-12, later)

- **Scope:** all three traffic ideas (per-region pages, calculators, widgets) are added to the
  map concept. Both maps: the whole of Indonesia, and per-region maps.
- **History:** go as far back as records exist (UMR or UMP from the 1980s if found; UMK history
  too). Keep a local SQLite archive in `_local_state/archive/` as a backup before publishing.
- **Sources:** BPS yearly tables are accepted as the source for historical UMP.
- **Order:** the map first, then the per-region pages.
- **Running now:** Haiku gathers for data-visualization knowledge, UMP history, UMK history and
  boundary files. Hand-overs go to `_local_state/sources/HANDOVER/`.
