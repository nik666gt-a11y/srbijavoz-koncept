#!/usr/bin/env python3
"""Build the explicitly provisional in-app 2026/2027 BG:VOZ timetable from the cached official extract."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "data/raw/bgvoz-2026-2027-official-extract.json"
OUTPUT = ROOT / "src/bgvoz-2026-2027-timetable.json"

# Serbian Voz station codes -> the app's stable station IDs.
STATION_ID_BY_CODE = {
    1016: "kamendin",
    1017: "altina",
    15201: "belareka",
    15203: "barajevo",
    15204: "barajevocentar",
    15205: "velikiborak",
    15206: "leskovackolubarski",
    15207: "stepojevac",
    15209: "lazarevac",
    15250: "vreoci",
    15501: "resnik",
    16001: "zemunpolje",
    16002: "zemun",
    16006: "sebes",
    16007: "ovca",
    16012: "tosinbunar",
    16013: "pancevackimost",
    16015: "krnjaca",
    16016: "krnjacamost",
    16052: "beograd",
    16053: "karadjordjevpark",
    16054: "vukovspomenik",
    16101: "kijevo",
    16102: "knezevac",
    16103: "rakovica",
    16204: "batajnica",
}
ALL_WEEKDAYS_JS = [0, 1, 2, 3, 4, 5, 6]
WEEKDAYS_JS = [1, 2, 3, 4, 5]


def convert_run(raw: dict[str, Any]) -> dict[str, Any]:
    stops: list[dict[str, Any]] = []
    for stop in raw.get("stops", []):
        code = stop.get("stationCode")
        if code not in STATION_ID_BY_CODE:
            raise ValueError(f"Unmapped official station code {code} on train {raw.get('trainNumber')}")
        item: dict[str, Any] = {
            "stationId": STATION_ID_BY_CODE[code],
            "time": stop["time"],
        }
        if "departureTime" in stop:
            item["departureTime"] = stop["departureTime"]
        stops.append(item)

    if len(stops) < 2:
        raise ValueError(f"Train {raw.get('trainNumber')} has fewer than two stops")
    for previous, current in zip(stops, stops[1:]):
        if current["time"] < previous["time"]:
            raise ValueError(f"Train {raw.get('trainNumber')} has decreasing stop times")

    notes = raw.get("notes", [])
    rule = raw.get("calendarRule")
    if notes:
        if len(notes) != 1 or not isinstance(rule, dict) or rule.get("kind") != "exclude-weekdays-and-dates":
            raise ValueError(f"Unparsed or conflicting service note on train {raw.get('trainNumber')}: {notes}")
        weekdays = WEEKDAYS_JS
        no_service_dates = rule["notOperatingDates"]
        official_note = notes[0]
    else:
        # The official board sample showed these unnoted runs on weekdays, weekends and listed
        # holidays. This extrapolation is deliberately labelled provisional in the bundle.
        weekdays = ALL_WEEKDAYS_JS
        no_service_dates = []
        official_note = None

    start_id, end_id = stops[0]["stationId"], stops[-1]["stationId"]
    run: dict[str, Any] = {
        "number": raw["trainNumber"],
        "officialTrainId": str(raw["trainId"]),
        "group": f"{start_id}-{end_id}",
        "stops": stops,
        "weekdays": weekdays,
    }
    if no_service_dates:
        run["noServiceDates"] = no_service_dates
    if official_note:
        run["officialNote"] = official_note
    return run


def main() -> None:
    extract = json.loads(INPUT.read_text(encoding="utf-8"))
    runs = [convert_run(run) for run in extract["runs"]]
    numbers = [run["number"] for run in runs]
    if len(numbers) != len(set(numbers)):
        raise ValueError("Duplicate train numbers in official extract")
    if len(runs) != 102:
        raise ValueError(f"Expected the current 102-run extract, got {len(runs)}")
    if sum("officialNote" in run for run in runs) != 26:
        raise ValueError("Expected 26 runs with the recognized official non-operation note")

    coverage_dates = extract.get("coverageDates") or []
    if not coverage_dates:
        raise ValueError("Official extract has no coverageDates")
    coverage_label = "364-date extract" if len(coverage_dates) == 364 else f"{len(coverage_dates)}-date sample"
    bundle = {
        "version": f"2026/2027 BG:VOZ · provisional {coverage_label}",
        "validFrom": extract["validFrom"],
        "validTo": extract["validTo"],
        "sourceUrl": extract["source"],
        "noServiceDates": [],
        "runs": runs,
    }
    OUTPUT.write_text(json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(runs)} provisional official BG:VOZ records ({len(coverage_dates)} coverage dates) to {OUTPUT}")


if __name__ == "__main__":
    main()
