# Official BG:VOZ timetable audit — 13 December 2026

## Status / decision

The 2026/2027 timetable takes effect on 13.12.2026 and is officially stated to remain valid through 11.12.2027. The user has authorized publishing the available data despite incomplete annual verification. The app now bundles a **provisional** 2026/2027 sample (`src/bgvoz-2026-2027-timetable.json`) with 102 runs and 1,279 timed stops, sampled from 36 of 364 dates; it is not a complete or fully verified year timetable. The former 2025/2026 bundle remains in `src/bgvoz-2025-2026-timetable.json` and is selected only for its own validity through 12.12.2026. Official direct queries for Saturday 12.12.2026 confirmed 76 runs across the three BG:VOZ corridors; only those trains receive a one-date `additionalServiceDates` entry. The 2027 calendar assumptions and an anomalous final-day board observation remain unresolved and visibly provisional. The Lazarevac lookup is resolved: the correct Srbija Voz station ID is `15209`, not the previously tested `15171`. Focused row-level reconciliations are documented below; full annual coverage is still not established.

Current implementation details: schedule lookup, including the tracked-trips screen, resolves the bundle by the local service date; the 12/13 December boundary is covered by tests. Offline timetable downloads are accepted only when they keep the active provisional bundle's start date and do not shorten its validity, so they cannot shadow the 2025/2026 archive or erase supported dates. `parseOfficialWordPressNews` now tolerates Cyrillic-transliterated JSON keys and date separators. The client, Cloudflare Worker, and Node server request `rstr_script=lat` (Cookie plus query where available) and fall back from the REST API to the official RSS feed `/feed/`; unit tests cover transliterated keys, RSS parsing, and fallback behavior. Local verification: typecheck and lint pass; app Jest passes 51/51, server tests 8/8, and `git diff --check` passes. These local changes are not deployed; the published Worker and EAS app have not been updated.

This is the current status. Earlier entries in the audit are retained as chronological checkpoints and may describe the implementation before the later extraction and authorized provisional release.

## Official references

- New timetable notice (valid 13.12.2026–11.12.2027): <https://srbijavoz.rs/novi-red-voznje-srbijavoza-stupa-na-snagu/>
- Srbija Voz timetable instructions: <https://w3.srbvoz.rs/redvoznje/info/sr>
- Official live notices: <https://w3.srbvoz.rs/redvoznje/sr>

All four page chunks of the official notice have now been retrieved from the corrected official slug. Chunk 3 (the final chunk) contains general contact and FAQ/footer material, not additional timetable detail. The notice names BG:VOZ lines Batajnica–Ovča–Batajnica, Resnik–Ovča–Resnik, Lazarevac–Resnik–Ovča–Resnik–Lazarevac, and Lazarevac–Resnik–Zemun–Resnik–Lazarevac; it does not publish a complete stop-by-stop BG:VOZ timetable. It says some 2025/2026 BG:VOZ departures could not be carried over because of Expo 2027 track capacity and explicitly says no BG:VOZ service to Mladenovac is planned.

The separate official sales notice dated 10.12.2026 says transfer of the timetable database from Infrastruktura železnice Srbije was still in its final stage and ticket sales for the new schedule would begin after that transfer: <https://srbijavoz.rs/obavestenje-o-pocetku-prodaje-voznih-karata-za-novi-red-voznje-2026-2027/>. Searches of the official site did not locate a standalone, complete BG:VOZ PDF for 2026/2027; the date-specific station/direct query pages are the available official evidence used here. Do not substitute older PDFs whose validity ends 12.12.2026.

## Operational notices are not the planned annual timetable

The official live-notice feed includes several **11.12.2026-only** BG:VOZ cancellations/partial disruptions—for example trains 7100, 7103, 7105/7106 and 8311/8312/8207, among others. They must not be treated as cancellations in the new annual schedule. For comparison, the 13.12 planned direct query shows 7103 OVČA→LAZAREVAC at 05:25 and 7105 at 07:42; the 11.12 live notices refer to different times (05:50 and 07:48) and a different operating date. Train 7100's 11.12 cancellation also does not remove the planned 13.12 05:40 LAZAREVAC→OVČA service. These feed items report operational changes on their stated date; they do not validate or invalidate the new timetable.

- Official live notices: <https://w3.srbvoz.rs/redvoznje/sr>
- Planned 13.12 LAZAREVAC→OVČA: <https://w3.srbvoz.rs/redvoznje//direktni/LAZAREVAC/15209/OV%C4%8CA/16007/13.12.2026/0000/sr>
- Planned 13.12 OVČA→LAZAREVAC: <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/LAZAREVAC/15209/13.12.2026/0000/sr>

## Critical query-format correction

The official instructions say to choose **Polazak** or **Dolazak**. The corresponding station-board path segment is singular:

- departures: `/polazak/`
- arrivals: `/dolazak/`

Do not use the plural `/polasci/` or `/dolasci/` paths. They produce misleading results: `/dolasci/` pages can still be headed “Polasci iz stanice”, and the Ovča `/polasci/` response has 34 rows that match the proper `/dolazak/` arrival response, not the proper 36-row `/polazak/` departures. This wrong mode caused the apparent BATAJNICA/OVČA direction/count conflict in earlier notes.

### Correct 13.12.2026 station departure boards

All pages below were queried with the official singular `/polazak/` mode; all chunks were retrieved.

| Station | ID used | Departures | Chunks | URL |
|---|---:|---:|---:|---|
| BATAJNICA | 16204 | 66 | 5 | <https://w3.srbvoz.rs/redvoznje//stanicni/BATAJNICA/16204/13.12.2026/0000/polazak/999/sr> |
| OVČA | 16007 | 36 | 2 | <https://w3.srbvoz.rs/redvoznje//stanicni/OV%C4%8CA/16007/13.12.2026/0000/polazak/999/sr> |
| RESNIK | 15501 | 43 | 3 | <https://w3.srbvoz.rs/redvoznje//stanicni/RESNIK/15501/13.12.2026/0000/polazak/999/sr> |
| KNEŽEVAC | 16102 | 42 | 2 | <https://w3.srbvoz.rs/redvoznje//stanicni/KNE%C5%BDEVAC/16102/13.12.2026/0000/polazak/999/sr> |
| VUKOV SPOMENIK | 16054 | 78 | 4 | <https://w3.srbvoz.rs/redvoznje//stanicni/VUKOV%20SPOMENIK/16054/13.12.2026/0000/polazak/999/sr> |

Correct `/dolazak/` pages were also sampled for BATAJNICA, OVČA, RESNIK and KNEŽEVAC. The timetable instructions explicitly describe this as the arrival/departure selector.

## Directional cross-check now resolved: BATAJNICA ↔ OVČA

- Correct BATAJNICA departures to OVČA and the direct BATAJNICA→OVČA result agree: 15 trains, including 8001 05:39, 8005 06:40, 8009 07:46, 8013 09:40, 8017 10:15, 8019 11:11, 8021 11:44, 8023 13:11, 8025 13:42, 8029 15:11, 8033 16:11, 8037 17:27, 8039 18:12, 8041 18:47, 8045 20:14.
- Correct OVČA departures to BATAJNICA and direct OVČA→BATAJNICA agree: 12 trains, including 8002 06:42, 8010 08:40, 8014 10:21, 8016 10:56, 8022 13:11, 8024 13:51, 8026 14:41, 8030 15:52, 8034 16:42, 8040 18:56, 8044 19:41, 8046 20:25.

Thus the prior “15 versus 12” mismatch came from comparing the wrong plural-mode page against a direct route. It is not evidence that either direction's direct query is wrong.

## Additional direct-route cross-checks

The correctly constructed 13.12.2026 direct queries also agree with the singular-mode station boards on the other audited corridors:

- KNEŽEVAC→VUKOV SPOMENIK returns 17 trains; reverse returns 18. Train numbers and intermediate timings line up with the KNEŽEVAC and VUKOV SPOMENIK departure boards. For example, 8301 departs KNEŽEVAC at 05:45, the direct query gives VUKOV SPOMENIK arrival 06:00, and the station board gives its next departure at 06:01; this is a one-minute scheduled dwell, not a mismatch.
- OVČA→RESNIK returns 18 trains; RESNIK→OVČA returns 17. Examples align with both station boards: train 7103 leaves OVČA at 05:25 and reaches RESNIK at 06:03; train 8301 leaves RESNIK at 05:40 and reaches OVČA at 06:15.

### Comparison with the bundled timetable (13.12.2026 queries)

The bundle contains 104 runs and is valid only through 12.12.2026. Comparing four official direct-route results for 13.12 against that old bundle by train number, segment and times produced:

| Direct route | Official result count | Exact time matches in old bundle |
|---|---:|---:|
| KNEŽEVAC→VUKOV SPOMENIK | 17 | 0/17 (all numbers and segments were present in the old JSON) |
| VUKOV SPOMENIK→KNEŽEVAC | 18 | 0/18 |
| OVČA→RESNIK | 18 | 3/18 (8302, 8304, 8326); 15 differ |
| RESNIK→OVČA | 17 | 0/17 |

Because the old bundle expires the day before these queries, the time differences alone are not evidence of a defect. They do show why the old data must not be extended or treated as the new schedule. This four-route comparison is not a complete validation of every train or stop in the new annual timetable.

### Additional direct-query counts for 14.12.2026

Official direct-query result counts (all train categories) were also sampled for the first weekday under the new timetable. Counts below are totals from the official direct-query pages; row-level reconciliations for BATAJNICA↔OVČA, OVČA↔RESNIK, KNEŽEVAC↔VUKOV SPOMENIK, LAZAREVAC↔RESNIK, LAZAREVAC↔BEOGRAD CENTAR, and RESNIK↔BEOGRAD CENTAR are documented below (LAZAREVAC↔OVČA is documented in its separate section). The other sampled pairs remain count-only:

| Route pair | Direction 1 | Reverse direction |
|---|---:|---:|
| BATAJNICA↔OVČA | BATAJNICA→OVČA 22 | OVČA→BATAJNICA 21 |
| KNEŽEVAC↔VUKOV SPOMENIK | KNEŽEVAC→VUKOV SPOMENIK 20 | VUKOV SPOMENIK→KNEŽEVAC 21 |
| OVČA↔RESNIK | OVČA→RESNIK 21 | RESNIK→OVČA 20 |
| LAZAREVAC↔OVČA | LAZAREVAC→OVČA 5 | OVČA→LAZAREVAC 5 |
| LAZAREVAC↔RESNIK | LAZAREVAC→RESNIK 13 | RESNIK→LAZAREVAC 12 |
| LAZAREVAC↔BEOGRAD CENTAR | LAZAREVAC→BEOGRAD CENTAR 11 | BEOGRAD CENTAR→LAZAREVAC 10 |
| RESNIK↔BEOGRAD CENTAR | RESNIK→BEOGRAD CENTAR 15 | BEOGRAD CENTAR→RESNIK 14 |
| RESNIK↔ZEMUN | RESNIK→ZEMUN 0 | ZEMUN→RESNIK 3 |
| OVČA↔ZEMUN | OVČA→ZEMUN 15 | ZEMUN→OVČA 15 |
| OVČA↔BEOGRAD CENTAR | OVČA→BEOGRAD CENTAR 26 | BEOGRAD CENTAR→OVČA 24 |

Official source pages for the BATAJNICA↔OVČA and OVČA↔RESNIK checks:
- Direct BATAJNICA→OVČA: <https://w3.srbvoz.rs/redvoznje//direktni/BATAJNICA/16204/OV%C4%8CA/16007/14.12.2026/0000/sr>
- Direct OVČA→BATAJNICA: <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/BATAJNICA/16204/14.12.2026/0000/sr>
- Direct OVČA→RESNIK: <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/RESNIK/15501/14.12.2026/0000/sr>
- Direct RESNIK→OVČA: <https://w3.srbvoz.rs/redvoznje//direktni/RESNIK/15501/OV%C4%8CA/16007/14.12.2026/0000/sr>
- Direct RESNIK→BEOGRAD CENTAR: <https://w3.srbvoz.rs/redvoznje//direktni/RESNIK/15501/BEOGRAD%20CENTAR/16052/14.12.2026/0000/sr>
- Direct BEOGRAD CENTAR→RESNIK: <https://w3.srbvoz.rs/redvoznje//direktni/BEOGRAD%20CENTAR/16052/RESNIK/15501/14.12.2026/0000/sr>
- BATAJNICA departures: <https://w3.srbvoz.rs/redvoznje//stanicni/BATAJNICA/16204/14.12.2026/0000/polazak/999/sr>
- BATAJNICA arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/BATAJNICA/16204/14.12.2026/0000/dolazak/999/sr>
- OVČA departures: <https://w3.srbvoz.rs/redvoznje//stanicni/OV%C4%8CA/16007/14.12.2026/0000/polazak/999/sr>
- OVČA arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/OV%C4%8CA/16007/14.12.2026/0000/dolazak/999/sr>
- RESNIK departures: <https://w3.srbvoz.rs/redvoznje//stanicni/RESNIK/15501/14.12.2026/0000/polazak/999/sr>
- RESNIK arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/RESNIK/15501/14.12.2026/0000/dolazak/999/sr>

A row-level reconciliation is now complete for **BATAJNICA↔OVČA on 14.12.2026**: both direct results are complete (2 chunks each), as are all four endpoint boards—BATAJNICA departures 75/5 chunks and arrivals 71/5; OVČA departures 50/3 and arrivals 46/3. All 22 BATAJNICA→OVČA and 21 OVČA→BATAJNICA direct rows match the train numbers and times on the corresponding departure and arrival boards at both endpoints.

The Sunday-to-Monday change is also explained by official run-day notes. Compared with 13.12 Sunday, Monday 14.12 adds seven BATAJNICA→OVČA trains (8003, 8007, 8015, 8027, 8031, 8035, 8043) and nine OVČA→BATAJNICA trains (8000, 8004, 8008, 8012, 8020, 8028, 8032, 8036, 8048). These additional runs appear on the Monday station boards with notes that they do not operate Saturdays, Sundays and specified holidays; they are absent from the Sunday direct results. This accounts for the 15→22 and 12→21 count changes. It confirms that a blanket “no service on weekends” rule is incompatible with the official BG:VOZ timetable: other trains do run on Sunday, while only selected trains are weekday/holiday restricted.

Complete 14.12 direct-result rows for this corridor (departure–arrival):

| Direction | Train | Scheduled times |
|---|---:|---:|
| BATAJNICA→OVČA | 8001 | 05:39–06:28 |
| BATAJNICA→OVČA | 8003 | 06:12–07:01 |
| BATAJNICA→OVČA | 8005 | 06:40–07:32 |
| BATAJNICA→OVČA | 8007 | 07:12–08:01 |
| BATAJNICA→OVČA | 8009 | 07:46–08:33 |
| BATAJNICA→OVČA | 8013 | 09:40–10:29 |
| BATAJNICA→OVČA | 8015 | 09:56–10:45 |
| BATAJNICA→OVČA | 8017 | 10:15–11:03 |
| BATAJNICA→OVČA | 8019 | 11:11–12:00 |
| BATAJNICA→OVČA | 8021 | 11:44–12:34 |
| BATAJNICA→OVČA | 8023 | 13:11–14:01 |
| BATAJNICA→OVČA | 8025 | 13:42–14:31 |
| BATAJNICA→OVČA | 8027 | 14:41–15:29 |
| BATAJNICA→OVČA | 8029 | 15:11–16:00 |
| BATAJNICA→OVČA | 8031 | 15:42–16:31 |
| BATAJNICA→OVČA | 8033 | 16:11–16:59 |
| BATAJNICA→OVČA | 8035 | 16:44–17:33 |
| BATAJNICA→OVČA | 8037 | 17:27–18:13 |
| BATAJNICA→OVČA | 8039 | 18:12–19:00 |
| BATAJNICA→OVČA | 8041 | 18:47–19:33 |
| BATAJNICA→OVČA | 8043 | 19:11–20:00 |
| BATAJNICA→OVČA | 8045 | 20:14–21:03 |
| OVČA→BATAJNICA | 8000 | 05:42–06:29 |
| OVČA→BATAJNICA | 8002 | 06:42–07:28 |
| OVČA→BATAJNICA | 8004 | 07:10–07:58 |
| OVČA→BATAJNICA | 8008 | 08:25–09:13 |
| OVČA→BATAJNICA | 8010 | 08:40–09:28 |
| OVČA→BATAJNICA | 8012 | 09:52–10:40 |
| OVČA→BATAJNICA | 8014 | 10:21–11:09 |
| OVČA→BATAJNICA | 8016 | 10:56–11:43 |
| OVČA→BATAJNICA | 8020 | 12:23–13:11 |
| OVČA→BATAJNICA | 8022 | 13:11–13:59 |
| OVČA→BATAJNICA | 8024 | 13:51–14:39 |
| OVČA→BATAJNICA | 8026 | 14:41–15:28 |
| OVČA→BATAJNICA | 8028 | 15:10–15:58 |
| OVČA→BATAJNICA | 8030 | 15:52–16:39 |
| OVČA→BATAJNICA | 8032 | 16:26–17:13 |
| OVČA→BATAJNICA | 8034 | 16:42–17:27 |
| OVČA→BATAJNICA | 8036 | 17:12–17:58 |
| OVČA→BATAJNICA | 8040 | 18:56–19:43 |
| OVČA→BATAJNICA | 8044 | 19:41–20:28 |
| OVČA→BATAJNICA | 8046 | 20:25–21:13 |
| OVČA→BATAJNICA | 8048 | 21:25–22:13 |

A second row-level reconciliation is complete for **OVČA↔RESNIK on 14.12.2026**. All page chunks were retrieved: OVČA→RESNIK direct result 21 trains/2 chunks; RESNIK→OVČA 20/2; OVČA boards 50 departures/3 and 46 arrivals/3; RESNIK boards 52 departures/4 and 53 arrivals/4. Every direct-result train number and segment time below matches the relevant origin departure and destination arrival board rows. For trains that continue beyond RESNIK toward LAZAREVAC (7103, 7105, 7107, 7111 and 7115), the direct result and RESNIK arrival board give the intermediate arrival at RESNIK, not the later LAZAREVAC arrival.

| Direction | Train | Scheduled segment (departure–arrival) |
|---|---:|---:|
| OVČA→RESNIK | 7103 | 05:25–06:03 |
| OVČA→RESNIK | 8300 | 05:54–06:32 |
| OVČA→RESNIK | 8302 | 07:35–08:13 |
| OVČA→RESNIK | 7105 | 07:42–08:21 |
| OVČA→RESNIK | 8304 | 08:20–08:58 |
| OVČA→RESNIK | 8308 | 09:10–09:48 |
| OVČA→RESNIK | 8312 | 11:02–11:40 |
| OVČA→RESNIK | 7107 | 11:55–12:33 |
| OVČA→RESNIK | 8314 | 12:40–13:18 |
| OVČA→RESNIK | 8318 | 14:00–14:38 |
| OVČA→RESNIK | 8320 | 14:22–15:00 |
| OVČA→RESNIK | 7111 | 15:21–16:01 |
| OVČA→RESNIK | 7903 | 16:12–16:50 |
| OVČA→RESNIK | 8324 | 16:36–17:14 |
| OVČA→RESNIK | 8326 | 17:30–18:08 |
| OVČA→RESNIK | 8328 | 18:05–18:43 |
| OVČA→RESNIK | 7115 | 18:29–19:07 |
| OVČA→RESNIK | 8332 | 19:05–19:43 |
| OVČA→RESNIK | 8334 | 19:58–20:36 |
| OVČA→RESNIK | 8336 | 20:20–20:58 |
| OVČA→RESNIK | 8338 | 22:20–22:58 |
| RESNIK→OVČA | 8301 | 05:40–06:15 |
| RESNIK→OVČA | 7100 | 06:26–07:07 |
| RESNIK→OVČA | 7102 | 06:40–07:14 |
| RESNIK→OVČA | 8303 | 07:18–07:53 |
| RESNIK→OVČA | 7104 | 08:43–09:17 |
| RESNIK→OVČA | 8305 | 09:15–09:50 |
| RESNIK→OVČA | 8313 | 11:40–12:15 |
| RESNIK→OVČA | 7106 | 12:21–12:58 |
| RESNIK→OVČA | 8317 | 12:50–13:25 |
| RESNIK→OVČA | 8321 | 14:10–14:45 |
| RESNIK→OVČA | 8323 | 14:30–15:05 |
| RESNIK→OVČA | 8325 | 15:15–15:50 |
| RESNIK→OVČA | 8327 | 15:30–16:05 |
| RESNIK→OVČA | 8331 | 17:05–17:40 |
| RESNIK→OVČA | 8333 | 17:30–18:05 |
| RESNIK→OVČA | 7112 | 18:14–18:48 |
| RESNIK→OVČA | 8335 | 18:45–19:20 |
| RESNIK→OVČA | 7904 | 19:10–19:45 |
| RESNIK→OVČA | 8337 | 21:10–21:45 |
| RESNIK→OVČA | 8339 | 21:36–22:11 |

### KNEŽEVAC↔VUKOV SPOMENIK — row-level check for 14.12.2026

Official source pages:
- Direct KNEŽEVAC→VUKOV SPOMENIK: <https://w3.srbvoz.rs/redvoznje//direktni/KNE%C5%BDEVAC/16102/VUKOV%20SPOMENIK/16054/14.12.2026/0000/sr>
- Direct VUKOV SPOMENIK→KNEŽEVAC: <https://w3.srbvoz.rs/redvoznje//direktni/VUKOV%20SPOMENIK/16054/KNE%C5%BDEVAC/16102/14.12.2026/0000/sr>
- KNEŽEVAC departures: <https://w3.srbvoz.rs/redvoznje//stanicni/KNE%C5%BDEVAC/16102/14.12.2026/0000/polazak/999/sr>
- KNEŽEVAC arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/KNE%C5%BDEVAC/16102/14.12.2026/0000/dolazak/999/sr>
- VUKOV SPOMENIK departures: <https://w3.srbvoz.rs/redvoznje//stanicni/VUKOV%20SPOMENIK/16054/14.12.2026/0000/polazak/999/sr>
- VUKOV SPOMENIK arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/VUKOV%20SPOMENIK/16054/14.12.2026/0000/dolazak/999/sr>

All page chunks were retrieved: KNEŽEVAC→VUKOV SPOMENIK direct result 20 trains/2 chunks; reverse 21/2; KNEŽEVAC boards 50 departures/3 and 50 arrivals/3; VUKOV SPOMENIK boards 102 departures/5 and 102 arrivals/5. The direct rows match train numbers and segment times on the origin departure and destination arrival boards. For trains continuing past an endpoint (for example, 7103 and 7105 toward LAZAREVAC), compare the local segment arrival shown in the direct result and arrival board, not the later final arrival.

| Direction | Train | Scheduled segment (departure–arrival) |
|---|---:|---:|
| KNEŽEVAC→VUKOV SPOMENIK | 8301 | 05:45–06:00 |
| KNEŽEVAC→VUKOV SPOMENIK | 7100 | 06:33–06:51 |
| KNEŽEVAC→VUKOV SPOMENIK | 7102 | 06:45–07:00 |
| KNEŽEVAC→VUKOV SPOMENIK | 8303 | 07:23–07:39 |
| KNEŽEVAC→VUKOV SPOMENIK | 7104 | 08:47–09:03 |
| KNEŽEVAC→VUKOV SPOMENIK | 8305 | 09:20–09:35 |
| KNEŽEVAC→VUKOV SPOMENIK | 8313 | 11:44–12:00 |
| KNEŽEVAC→VUKOV SPOMENIK | 7106 | 12:26–12:43 |
| KNEŽEVAC→VUKOV SPOMENIK | 8317 | 12:55–13:10 |
| KNEŽEVAC→VUKOV SPOMENIK | 8321 | 14:15–14:30 |
| KNEŽEVAC→VUKOV SPOMENIK | 8323 | 14:35–14:50 |
| KNEŽEVAC→VUKOV SPOMENIK | 8325 | 15:20–15:35 |
| KNEŽEVAC→VUKOV SPOMENIK | 8327 | 15:35–15:50 |
| KNEŽEVAC→VUKOV SPOMENIK | 8331 | 17:10–17:25 |
| KNEŽEVAC→VUKOV SPOMENIK | 8333 | 17:35–17:50 |
| KNEŽEVAC→VUKOV SPOMENIK | 7112 | 18:19–18:34 |
| KNEŽEVAC→VUKOV SPOMENIK | 8335 | 18:50–19:05 |
| KNEŽEVAC→VUKOV SPOMENIK | 7904 | 19:15–19:30 |
| KNEŽEVAC→VUKOV SPOMENIK | 8337 | 21:15–21:30 |
| KNEŽEVAC→VUKOV SPOMENIK | 8339 | 21:41–21:56 |
| VUKOV SPOMENIK→KNEŽEVAC | 7103 | 05:41–05:57 |
| VUKOV SPOMENIK→KNEŽEVAC | 8300 | 06:10–06:26 |
| VUKOV SPOMENIK→KNEŽEVAC | 8302 | 07:51–08:08 |
| VUKOV SPOMENIK→KNEŽEVAC | 7105 | 07:59–08:16 |
| VUKOV SPOMENIK→KNEŽEVAC | 8304 | 08:36–08:52 |
| VUKOV SPOMENIK→KNEŽEVAC | 8308 | 09:26–09:42 |
| VUKOV SPOMENIK→KNEŽEVAC | 8312 | 11:18–11:34 |
| VUKOV SPOMENIK→KNEŽEVAC | 7107 | 12:11–12:27 |
| VUKOV SPOMENIK→KNEŽEVAC | 8314 | 12:56–13:12 |
| VUKOV SPOMENIK→KNEŽEVAC | 8318 | 14:16–14:32 |
| VUKOV SPOMENIK→KNEŽEVAC | 8320 | 14:38–14:54 |
| VUKOV SPOMENIK→KNEŽEVAC | 7111 | 15:38–15:55 |
| VUKOV SPOMENIK→KNEŽEVAC | 7903 | 16:28–16:44 |
| VUKOV SPOMENIK→KNEŽEVAC | 8324 | 16:52–17:08 |
| VUKOV SPOMENIK→KNEŽEVAC | 8326 | 17:46–18:02 |
| VUKOV SPOMENIK→KNEŽEVAC | 8328 | 18:21–18:37 |
| VUKOV SPOMENIK→KNEŽEVAC | 7115 | 18:46–19:02 |
| VUKOV SPOMENIK→KNEŽEVAC | 8332 | 19:21–19:37 |
| VUKOV SPOMENIK→KNEŽEVAC | 8334 | 20:14–20:30 |
| VUKOV SPOMENIK→KNEŽEVAC | 8336 | 20:36–20:53 |
| VUKOV SPOMENIK→KNEŽEVAC | 8338 | 22:36–22:52 |

These per-run calendar rules still need to be represented correctly in any new bundle. The RESNIK↔ZEMUN count is asymmetric in this sampled output and should not be generalized into a claim that the connection or line does not exist. The remaining pairs in the table are still count-only checks and need row-level station-board and service-pattern reconciliation before the new bundle can be approved.

## Lazarevac lookup — corrected

The earlier `15171` test was using the wrong station ID. It returned zero and must not be used to infer that Lazarevac has no service. The correct Srbija Voz ID is `15209`:

- An independent station-code lookup on PlanPlus route 54 lists LAZAREVAC as `#15209`: <https://www.planplus.rs/en/lazarevac/rail/route-54-lazarevac-resnik-ovca/528>.
- With `LAZAREVAC/15209`, official station boards for 13.12.2026 return 20 departures and 19 arrivals. A page heading alone is not sufficient ID validation (the diagnostic ID `0` also rendered a LAZAREVAC heading); the non-zero results, correct station name and matching official direct services provide the validation.
- Official direct results for 13.12.2026 return five trains each way between LAZAREVAC and OVČA and agree with the corresponding OVČA station-board entries:
  - OVČA→LAZAREVAC: 7103 05:25–07:20; 7105 07:42–09:21; 7107 11:55–13:22; 7111 15:21–16:54; 7115 18:29–20:01.
  - LAZAREVAC→OVČA: 7100 05:40–07:07; 7102 05:55–07:14; 7104 07:50–09:17; 7106 11:25–12:58; 7112 17:10–18:48.
- On 14.12.2026, the direct results again return the same five trains each way. The complete LAZAREVAC station boards for that date (all chunks; 24 departures and 23 arrivals) were checked against the direct results; all ten LAZAREVAC↔OVČA train numbers, endpoints and times match. The corresponding OVČA board rows were also found in the retrieved chunks. This completes a row-level check for this corridor on 14.12 only—not a full comparison of every corridor, every station-board row, or the entire annual timetable.
- These are planned timetable rows, not proof that each train will operate; same-day operational notices must be checked separately. `data/schedule-station-map.json` uses OSM IDs and is not the source of Srbija Voz URL IDs.

Official LAZAREVAC station-board URLs for 13.12.2026:
- Departures: <https://w3.srbvoz.rs/redvoznje//stanicni/LAZAREVAC/15209/13.12.2026/0000/polazak/999/sr>
- Arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/LAZAREVAC/15209/13.12.2026/0000/dolazak/999/sr>

Official direct-route URLs for 13.12.2026:
- LAZAREVAC→OVČA: <https://w3.srbvoz.rs/redvoznje//direktni/LAZAREVAC/15209/OV%C4%8CA/16007/13.12.2026/0000/sr>
- OVČA→LAZAREVAC: <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/LAZAREVAC/15209/13.12.2026/0000/sr>

Selected official direct-route URLs for 14.12.2026:
- LAZAREVAC→OVČA: <https://w3.srbvoz.rs/redvoznje//direktni/LAZAREVAC/15209/OV%C4%8CA/16007/14.12.2026/0000/sr>
- OVČA→LAZAREVAC: <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/LAZAREVAC/15209/14.12.2026/0000/sr>
- LAZAREVAC→RESNIK: <https://w3.srbvoz.rs/redvoznje//direktni/LAZAREVAC/15209/RESNIK/15501/14.12.2026/0000/sr>
- RESNIK→LAZAREVAC: <https://w3.srbvoz.rs/redvoznje//direktni/RESNIK/15501/LAZAREVAC/15209/14.12.2026/0000/sr>
- LAZAREVAC→BEOGRAD CENTAR: <https://w3.srbvoz.rs/redvoznje//direktni/LAZAREVAC/15209/BEOGRAD%20CENTAR/16052/14.12.2026/0000/sr>
- BEOGRAD CENTAR→LAZAREVAC: <https://w3.srbvoz.rs/redvoznje//direktni/BEOGRAD%20CENTAR/16052/LAZAREVAC/15209/14.12.2026/0000/sr>

Official LAZAREVAC station-board URLs for 14.12.2026 (all chunks retrieved; 24 departures/2 chunks and 23 arrivals/2):
- Departures: <https://w3.srbvoz.rs/redvoznje//stanicni/LAZAREVAC/15209/14.12.2026/0000/polazak/999/sr>
- Arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/LAZAREVAC/15209/14.12.2026/0000/dolazak/999/sr>

Official BEOGRAD CENTAR station-board URLs for 14.12.2026 (Srbija Voz ID 16052; all chunks retrieved; 106 departures/7 chunks and 112 arrivals/8):
- Departures: <https://w3.srbvoz.rs/redvoznje//stanicni/BEOGRAD%20CENTAR/16052/14.12.2026/0000/polazak/999/sr>
- Arrivals: <https://w3.srbvoz.rs/redvoznje//stanicni/BEOGRAD%20CENTAR/16052/14.12.2026/0000/dolazak/999/sr>

### Separate LAZAREVAC↔RESNIK row-level check — 14.12.2026

All page chunks were retrieved: LAZAREVAC→RESNIK direct results 13 trains/2 chunks and RESNIK→LAZAREVAC 12/1; the complete LAZAREVAC boards show 24 departures and 23 arrivals, and the complete RESNIK boards show 52 departures and 53 arrivals. All direct-result train numbers and segment times match the corresponding departure and arrival rows at both endpoints.

**Count correction:** this supersedes the earlier sampled 11/10 counts in the table. The complete 14.12 pages show 13/12; the additional weekday-restricted Regio Express trains are 710 and 712 toward RESNIK and 711 and 713 toward LAZAREVAC. Their official notes exclude Saturdays, Sundays and specified holidays, so they operate on this Monday date.

| Direction | Train | Scheduled segment (departure–arrival) |
|---|---:|---:|
| LAZAREVAC→RESNIK | 7100 | 05:40–06:24 |
| LAZAREVAC→RESNIK | 7102 | 05:55–06:40 |
| LAZAREVAC→RESNIK | 710 | 06:34–07:12 |
| LAZAREVAC→RESNIK | 7104 | 07:50–08:42 |
| LAZAREVAC→RESNIK | 2100 | 08:51–09:28 |
| LAZAREVAC→RESNIK | 7106 | 11:25–12:20 |
| LAZAREVAC→RESNIK | 2102 | 11:44–12:36 |
| LAZAREVAC→RESNIK | 7108 | 14:07–14:49 |
| LAZAREVAC→RESNIK | 712 | 15:46–16:23 |
| LAZAREVAC→RESNIK | 2104 | 17:03–17:45 |
| LAZAREVAC→RESNIK | 7112 | 17:10–18:13 |
| LAZAREVAC→RESNIK | 7114 | 19:02–19:50 |
| LAZAREVAC→RESNIK | 7116 | 20:30–21:19 |
| RESNIK→LAZAREVAC | 711 | 04:20–04:55 |
| RESNIK→LAZAREVAC | 7101 | 04:40–05:22 |
| RESNIK→LAZAREVAC | 7103 | 06:04–07:20 |
| RESNIK→LAZAREVAC | 2121 | 07:21–08:07 |
| RESNIK→LAZAREVAC | 7105 | 08:22–09:21 |
| RESNIK→LAZAREVAC | 713 | 11:14–11:50 |
| RESNIK→LAZAREVAC | 7107 | 12:38–13:22 |
| RESNIK→LAZAREVAC | 2101 | 13:28–14:03 |
| RESNIK→LAZAREVAC | 2103 | 15:51–16:33 |
| RESNIK→LAZAREVAC | 7111 | 16:02–16:54 |
| RESNIK→LAZAREVAC | 7113 | 16:39–17:26 |
| RESNIK→LAZAREVAC | 7115 | 19:08–20:01 |

### RESNIK↔BEOGRAD CENTAR — row-level check for 14.12.2026

All direct-query chunks were retrieved: RESNIK→BEOGRAD CENTAR 15 trains/2 chunks and reverse 14/2. Complete RESNIK station boards contain 52 departures/4 chunks and 53 arrivals/4; complete BEOGRAD CENTAR boards contain 106 departures/7 and 112 arrivals/8. All direct-result train numbers and segment times match the origin departure and destination arrival rows at both ends. The direct source pages and RESNIK board URLs are listed above; the BEOGRAD CENTAR board URLs and ID `16052` are documented in the adjacent LAZAREVAC↔BEOGRAD CENTAR source section.

14.12.2026 is Monday. The weekday/holiday restrictions shown for trains including 710, 712, 711, 713, 8307 and 8205 are consistent with service on this date; train 2121's seasonal note also permits it. This single-day sample does not validate the full-year calendar.

| Direction | Train | Scheduled segment (departure–arrival) |
|---|---:|---:|
| RESNIK→BEOGRAD CENTAR | 2990 | 06:34–06:53 |
| RESNIK→BEOGRAD CENTAR | 710 | 07:13–07:29 |
| RESNIK→BEOGRAD CENTAR | 2100 | 09:30–09:48 |
| RESNIK→BEOGRAD CENTAR | 8307 | 10:00–10:18 |
| RESNIK→BEOGRAD CENTAR | 690 | 10:09–10:25 |
| RESNIK→BEOGRAD CENTAR | 8311 | 11:07–11:25 |
| RESNIK→BEOGRAD CENTAR | 2102 | 12:37–12:56 |
| RESNIK→BEOGRAD CENTAR | 2900 | 13:17–13:34 |
| RESNIK→BEOGRAD CENTAR | 7108 | 14:50–15:10 |
| RESNIK→BEOGRAD CENTAR | 712 | 16:24–16:41 |
| RESNIK→BEOGRAD CENTAR | 2104 | 17:47–18:07 |
| RESNIK→BEOGRAD CENTAR | 2902 | 18:36–18:53 |
| RESNIK→BEOGRAD CENTAR | 7114 | 19:51–20:11 |
| RESNIK→BEOGRAD CENTAR | 7116 | 21:20–21:39 |
| RESNIK→BEOGRAD CENTAR | 2904 | 21:49–22:06 |
| BEOGRAD CENTAR→RESNIK | 2901 | 03:23–03:39 |
| BEOGRAD CENTAR→RESNIK | 711 | 04:02–04:19 |
| BEOGRAD CENTAR→RESNIK | 7101 | 04:20–04:39 |
| BEOGRAD CENTAR→RESNIK | 2121 | 07:03–07:20 |
| BEOGRAD CENTAR→RESNIK | 2903 | 07:34–07:50 |
| BEOGRAD CENTAR→RESNIK | 8205 | 10:32–10:51 |
| BEOGRAD CENTAR→RESNIK | 713 | 10:57–11:13 |
| BEOGRAD CENTAR→RESNIK | 8207 | 11:42–12:01 |
| BEOGRAD CENTAR→RESNIK | 2101 | 13:11–13:27 |
| BEOGRAD CENTAR→RESNIK | 2905 | 13:50–14:06 |
| BEOGRAD CENTAR→RESNIK | 2103 | 15:34–15:50 |
| BEOGRAD CENTAR→RESNIK | 7113 | 16:20–16:38 |
| BEOGRAD CENTAR→RESNIK | 691 | 17:29–17:46 |
| BEOGRAD CENTAR→RESNIK | 2991 | 19:40–19:56 |

### LAZAREVAC↔BEOGRAD CENTAR — row-level check for 14.12.2026

All chunks were retrieved: LAZAREVAC→BEOGRAD CENTAR direct results 11 trains/2 chunks and BEOGRAD CENTAR→LAZAREVAC 10/2; the complete LAZAREVAC boards contain 24 departures/2 chunks and 23 arrivals/2; the BEOGRAD CENTAR boards contain 106 departures/7 chunks and 112 arrivals/8. Srbija Voz station ID `16052` returned the correctly headed, non-zero BEOGRAD CENTAR boards and matching direct results. All 11 LAZAREVAC→BEOGRAD CENTAR train numbers and segment times match LAZAREVAC departure and BEOGRAD CENTAR arrival rows; all 10 reverse-direction rows match BEOGRAD CENTAR departures and LAZAREVAC arrivals. For trains continuing beyond an endpoint, the station board may show the train's later final destination; the local endpoint time in the direct result was checked against the destination's arrival row.

The 14.12 date is Monday. The weekday/holiday-restricted Regio Express trains 710 and 712 toward BEOGRAD CENTAR and 711 and 713 toward LAZAREVAC are therefore expected in these results. Seasonal notes on trains 615, 616, 2120 and 2121 also permit service on this December 2026 date; this single-day check does not validate the complete annual calendar.

| Direction | Train | Scheduled segment (departure–arrival) |
|---|---:|---:|
| LAZAREVAC→BEOGRAD CENTAR | 432 | 06:17–07:17 |
| LAZAREVAC→BEOGRAD CENTAR | 710 | 06:34–07:29 |
| LAZAREVAC→BEOGRAD CENTAR | 2100 | 08:51–09:48 |
| LAZAREVAC→BEOGRAD CENTAR | 2102 | 11:44–12:56 |
| LAZAREVAC→BEOGRAD CENTAR | 7108 | 14:07–15:10 |
| LAZAREVAC→BEOGRAD CENTAR | 712 | 15:46–16:41 |
| LAZAREVAC→BEOGRAD CENTAR | 2104 | 17:03–18:07 |
| LAZAREVAC→BEOGRAD CENTAR | 616 | 18:50–19:46 |
| LAZAREVAC→BEOGRAD CENTAR | 7114 | 19:02–20:11 |
| LAZAREVAC→BEOGRAD CENTAR | 2120 | 20:20–21:21 |
| LAZAREVAC→BEOGRAD CENTAR | 7116 | 20:30–21:39 |
| BEOGRAD CENTAR→LAZAREVAC | 711 | 04:02–04:55 |
| BEOGRAD CENTAR→LAZAREVAC | 7101 | 04:20–05:22 |
| BEOGRAD CENTAR→LAZAREVAC | 2121 | 07:03–08:07 |
| BEOGRAD CENTAR→LAZAREVAC | 615 | 09:54–10:47 |
| BEOGRAD CENTAR→LAZAREVAC | 713 | 10:57–11:50 |
| BEOGRAD CENTAR→LAZAREVAC | 2101 | 13:11–14:03 |
| BEOGRAD CENTAR→LAZAREVAC | 2103 | 15:34–16:33 |
| BEOGRAD CENTAR→LAZAREVAC | 7113 | 16:20–17:26 |
| BEOGRAD CENTAR→LAZAREVAC | 2133 | 19:18–20:11 |
| BEOGRAD CENTAR→LAZAREVAC | 433 | 20:09–21:11 |

## 12.12 control date

`15171` returning zero on 12.12.2026 was a false lead caused by the wrong station ID, not evidence of absent service. Official date-specific direct results on the correct station IDs confirm 76 BG:VOZ runs on Saturday 12.12.2026:

| Direction | Official result count | Direct result |
|---|---:|---|
| BATAJNICA→OVČA | 15 | <https://w3.srbvoz.rs/redvoznje//direktni/BATAJNICA/16204/OV%C4%8CA/16007/12.12.2026/0000/sr> |
| OVČA→BATAJNICA | 16 | <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/BATAJNICA/16204/12.12.2026/0000/sr> |
| OVČA→RESNIK | 23 | <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/RESNIK/15501/12.12.2026/0000/sr> |
| RESNIK→OVČA | 22 | <https://w3.srbvoz.rs/redvoznje//direktni/RESNIK/15501/OV%C4%8CA/16007/12.12.2026/0000/sr> |
| LAZAREVAC→OVČA | 5 | <https://w3.srbvoz.rs/redvoznje//direktni/LAZAREVAC/15209/OV%C4%8CA/16007/12.12.2026/0000/sr> |
| OVČA→LAZAREVAC | 5 | <https://w3.srbvoz.rs/redvoznje//direktni/OV%C4%8CA/16007/LAZAREVAC/15209/12.12.2026/0000/sr> |

The 5+5 Lazarevac movements are included within the OVČA↔RESNIK results, not additional trains. The app keeps the old 104-run bundle date-bounded through 12.12.2026 and adds `additionalServiceDates: ["2026-12-12"]` only to the 76 matching run numbers. This is a date-specific exception, not a claim that all old runs operate on Saturdays.

## App status / implementation blockers

- The old bundle `src/bgvoz-2025-2026-timetable.json` contains 104 runs, valid 09.09.2026–12.12.2026. The new bundle `src/bgvoz-2026-2027-timetable.json` contains 102 provisional runs, valid 13.12.2026–11.12.2027.
- The user has authorized release of the new bundle before full-year verification. The 36/364-date coverage limitation and provisional calendar assumptions are disclosed in the app and README; remaining row-level reconciliations and the final-day 11.12.2027 anomaly are still open.
- Weekend handling now supports explicit per-run `weekdays` and date-specific `additionalServiceDates`. Official 13.12.2026 Sunday results (BATAJNICA↔OVČA: 15/12; LAZAREVAC↔OVČA: 5/5) are kept separate from the old bundle's exact 12.12.2026 service exceptions.
- `SRBIJAVOZ_FEED_URL` / a verified live status feed is still unset; real-time delays/cancellations and their push alerts remain unavailable. Worker deployment and Expo push end-to-end validation are also outstanding.

## Historical checkpoint — implementation and bounded extraction check (12.12.2026)

- The 13–14.12 smoke extraction read 24 official station boards and found 102 unique train records, then exceeded the 900-second limit while fetching detail rows. The expected smoke JSON was not present afterward. The process had stopped; no details batch was restarted.
- A bounded follow-up requested only train 8001 for 14.12.2026 (`idvoza=856`, `brojvoza=8001`, BATAJNICA 16204 → OVČA 16007), with a three-second pause and the official AJAX headers. It returned all 14 timed stops successfully. This validates a single detail request, but does not identify why the 102-record batch timed out or validate a year-long service calendar.
- `scripts/extract_official_bgvoz_2027.py` now writes each successful detail response to an atomic sidecar cache and reuses it on a rerun, so another timeout will not discard completed requests.
- At this checkpoint no 2026/2027 rows were yet promoted. This statement was superseded by the later 36-date extraction and the user's subsequent authorization to publish a provisional sample; the 2025/2026 archive and current 2026/2027 bundle are described in the status section above.
- The current Worker source removes demo-delay generation and simulated status pushes and returns `available: false` for live status. The deployed Worker has not been updated and was observed returning `liveMode: "simulation"`; the client rejects legacy sample-marked responses. No verified real feed is configured, so live delays and cancellations must continue to be reported unavailable.

## Addendum — resumed 36-date extract and service-calendar validation (12.12.2026)

### Scope and result

The resumable extractor completed using the existing board/detail caches; this rerun fetched no remote pages. The current extract is `data/raw/bgvoz-2026-2027-official-extract.json`, with board/detail checkpoints in the corresponding `.board-cache.json` and `.detail-cache.json` files.

- It samples **36 of the 364 calendar dates** in the announced 13.12.2026–11.12.2027 period: the start week (13–19 Dec 2026), the mid-period week (10–16 May 2027), the final six dates (6–11 Dec 2027), the 11 dates explicitly named in the service note, and five additional seasonal spot checks (16 Jun, 17 Jul, 18 Aug, 18 Sep and 13 Oct 2027).
- For each sample date it queried departure and arrival boards at six hubs: BATAJNICA, OVČA, RESNIK, LAZAREVAC, ZEMUN and BEOGRAD CENTAR. This produced 432 cached board pages and 12,970 BG:VOZ row appearances. The official detail API returned 102 unique train records with timed stop sequences.
- The sample contains 76 records without a note and 26 records with the same weekday/holiday restriction. These are useful research results, not a complete daily timetable: only 9.9% of the period's dates were sampled, and the official announcement itself does not publish the complete stop-by-stop annual schedule.

### Official day-of-operation note: ordinary sample dates agree, final-date board does not

The 26 restricted records carry this note: `Ne saob. sub, ned i 1, 2 i 7 jan, 15 i 16 feb, 30 apr, 1, 2, 3 i 4 maj, 11 nov 2027` (“does not run Saturdays, Sundays, and 1, 2 and 7 January; 15 and 16 February; 30 April; 1–4 May; and 11 November 2027”). This is per-train, not a blanket BG:VOZ weekend shutdown.

Across the sample, all 26 appear on the 18 sampled ordinary weekdays that are not listed exceptions. The other 18 sample dates are non-operating under the note; on 17 of those the 26 are absent and 76 unnoted records remain. This agrees with the note and with the existing 13–14.12.2026 Sunday/Monday direct-query reconciliation. **One boundary anomaly remains:** on Saturday **11.12.2027**, the final date of the published timetable period, all 12 sampled endpoint boards show 102 records, including these same 26 note-restricted trains. That conflicts with “does not run Saturdays.” The cause is not established; the row's explicit official restriction takes precedence over this anomalous board presence, so 11.12.2027 is not treated as an operating date for those trains.

The extractor now preserves both facts separately:

- `boardObservedDates` records dates on which a row appeared in at least one sampled board (19 dates for each restricted record, including the anomalous 11.12.2027 result).
- `calendarRule` holds the parsed, verbatim official restriction for the 26 noted records. Blank or unfamiliar notes are not guessed into a seven-day rule.
- `sampleServiceDates` is limited to observed sample dates that do not contradict a recognized restriction (18 dates for each of the 26 noted records; 11.12.2027 and the listed holidays are excluded). It is **not** a full-year calendar.

The extract explicitly marks its coverage as “sampled dates only; not a complete daily timetable or calendar.” No `activeDates` field is derived by equating board presence with operation. The new note-parser has six passing unit tests, including the 11.12.2027 Saturday boundary case, listed weekday holidays, blank notes, and unknown/conflicting notes.

### Release decision at the time, and subsequent update

At the time this 36-date extract was completed, the audit recommended blocking release until complete daily coverage, remaining row-level reconciliations and operating calendars were established. The user later explicitly authorized a provisional release despite that incompleteness. The current bundle uses the extract as a **36/364-date provisional sample**; it does not claim that the annual timetable or every operating day has been verified. The original recommendation remains relevant as a quality caveat, not as the current release gate. Reuse the extractor's cache checkpoints for any future date collection.
