#!/usr/bin/env python3
"""Extract BG:VOZ station boards and full stop timings from Srbija Voz's timetable.

Requires Python 3.10+ and beautifulsoup4. The script only reads public official pages; it
never writes to a remote service. By default it covers every service date in the
2026/2027 validity period (364 days). Use --sample-dates for the smaller 36-date audit
sample (boundary weeks, listed holidays, and seasonal spot checks). Successful requests
are checkpointed to the cache files, so an interrupted full-year run resumes without
starting over.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

try:
    from bs4 import BeautifulSoup
except ImportError:  # pragma: no cover - local data extraction utility
    BeautifulSoup = None  # type: ignore[assignment,misc]

BASE = "https://w3.srbvoz.rs/redvoznje"
USER_AGENT = "Mozilla/5.0 (compatible; SrbijaVozKoncept/0.1.0; timetable-audit)"
VALID_FROM = date(2026, 12, 13)
VALID_TO = date(2027, 12, 11)
HUBS = [
    ("BATAJNICA", 16204),
    ("OVČA", 16007),
    ("RESNIK", 15501),
    ("LAZAREVAC", 15209),
    ("ZEMUN", 16002),
    ("BEOGRAD CENTAR", 16052),
]


def date_range(first: date, last: date) -> list[str]:
    days: list[str] = []
    day = first
    while day <= last:
        days.append(day.isoformat())
        day += timedelta(days=1)
    return days


def schedule_dates() -> list[str]:
    """Every service date in the 2026/2027 validity period (364 dates)."""
    return date_range(VALID_FROM, VALID_TO)


def sample_schedule_dates() -> list[str]:
    """The original 36-date audit sample: boundary weeks, holidays, and spot checks."""
    dates: set[str] = set()
    for first, last in [
        (date(2026, 12, 13), date(2026, 12, 19)),
        (date(2027, 5, 10), date(2027, 5, 16)),
        (date(2027, 12, 6), date(2027, 12, 11)),
    ]:
        dates.update(date_range(first, last))
    # Public holidays explicitly mentioned in the official notes, plus seasonal spot checks.
    dates.update({
        "2027-01-01", "2027-01-02", "2027-01-07",
        "2027-02-15", "2027-02-16",
        "2027-04-30", "2027-05-01", "2027-05-02", "2027-05-03", "2027-05-04",
        "2027-06-16", "2027-07-17", "2027-08-18", "2027-09-18", "2027-10-13",
        "2027-11-11",
    })
    return sorted(dates)


def fetch(url: str, accept: str = "text/html", ajax: bool = False) -> bytes:
    last_error: Exception | None = None
    for attempt in range(4):
        headers = {"User-Agent": USER_AGENT, "Accept": accept}
        if ajax:
            headers.update({"Referer": f"{BASE}/sr", "X-Requested-With": "XMLHttpRequest"})
        request = Request(url, headers=headers)
        try:
            with urlopen(request, timeout=35) as response:
                if response.status != 200:
                    raise RuntimeError(f"HTTP {response.status}: {url}")
                return response.read()
        except HTTPError as exc:
            last_error = exc
            if attempt < 3:
                retry_after = exc.headers.get("Retry-After")
                try:
                    delay = max(5.0, float(retry_after)) if retry_after else (10.0 * (attempt + 1) if exc.code == 429 else 1.0 + attempt)
                except ValueError:
                    delay = 10.0 * (attempt + 1)
                time.sleep(delay)
        except (URLError, TimeoutError, RuntimeError) as exc:
            last_error = exc
            if attempt < 3:
                time.sleep(1.0 + attempt)
    raise RuntimeError(f"Failed to fetch {url}: {last_error}")


def date_display(value: str) -> str:
    return date.fromisoformat(value).strftime("%d.%m.%Y")


MONTHS_SR = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "maj": 5, "jun": 6,
    "jul": 7, "avg": 8, "sep": 9, "okt": 10, "nov": 11, "dec": 12,
}
MONTH_TOKEN = re.compile(r"\b(" + "|".join(MONTHS_SR) + r")\b", re.IGNORECASE)


def calendar_rule_for_notes(notes: list[str]) -> dict[str, Any] | None:
    """Interpret only the exact official non-operation note format we have verified.

    An empty note is not proof of a seven-day calendar. Unknown or conflicting notes are
    retained as unparsed rather than converted into assumed service dates.
    """
    unique = sorted({note.strip() for note in notes if note and note.strip()})
    if not unique:
        return None
    if len(unique) != 1:
        return {"kind": "conflicting-notes", "sourceNotes": unique}

    note = unique[0]
    prefix = "Ne saob. sub, ned i "
    if not note.lower().startswith(prefix.lower()):
        return {"kind": "unparsed-note", "sourceNote": note}

    holiday_text = note[len(prefix):]
    year_match = re.search(r"\b(20\d{2})\b", holiday_text)
    month_matches = list(MONTH_TOKEN.finditer(holiday_text))
    if not year_match or not month_matches:
        return {"kind": "unparsed-note", "sourceNote": note}
    year = int(year_match.group(1))

    excluded_dates: list[str] = []
    cursor = 0
    try:
        for month_match in month_matches:
            days = [int(value) for value in re.findall(r"\d+", holiday_text[cursor:month_match.start()])]
            if not days:
                return {"kind": "unparsed-note", "sourceNote": note}
            month = MONTHS_SR[month_match.group(1).lower()]
            excluded_dates.extend(date(year, month, day).isoformat() for day in days)
            cursor = month_match.end()
    except ValueError:
        return {"kind": "unparsed-note", "sourceNote": note}

    return {
        "kind": "exclude-weekdays-and-dates",
        "notOperatingWeekdays": [5, 6],  # Python weekday numbering: Saturday=5, Sunday=6.
        "notOperatingDates": sorted(set(excluded_dates)),
        "sourceNote": note,
    }


def sample_service_dates(observed_dates: list[str], rule: dict[str, Any] | None) -> list[str]:
    """Return only observed sample dates consistent with the parsed official calendar note."""
    if rule is None:
        return sorted(set(observed_dates))
    if rule.get("kind") != "exclude-weekdays-and-dates":
        return []
    excluded_weekdays = set(rule["notOperatingWeekdays"])
    excluded_dates = set(rule["notOperatingDates"])
    return sorted({
        day for day in observed_dates
        if date.fromisoformat(day).weekday() not in excluded_weekdays and day not in excluded_dates
    })


def parse_board(job: tuple[str, str, int, str]) -> dict[str, Any]:
    if BeautifulSoup is None:
        raise SystemExit("Install beautifulsoup4 first: python -m pip install beautifulsoup4")
    station_name, station_id, service_date, mode = job
    shown_date = date_display(service_date)
    url = (
        f"{BASE}//stanicni/{quote(station_name, safe='')}/{station_id}/"
        f"{shown_date}/0000/{mode}/999/sr"
    )
    soup = BeautifulSoup(fetch(url), "html.parser")
    rows: list[dict[str, Any]] = []
    for row in soup.select("table.tabela tr.tsmall"):
        button = row.select_one("button.dajdetalje")
        if not button or not row.select_one('img[title="BG:VOZ"]'):
            continue
        train_text = str(button.get("data-brojvoza", "")).strip()
        train_match = re.search(r"\d+", train_text)
        train_id = str(button.get("data-idvoza", "")).strip()
        if not train_match or not train_id:
            continue
        rows.append({
            "trainNumber": int(train_match.group()),
            "trainId": train_id,
            "note": str(button.get("data-napomena", "")).strip(),
            "sourceParams": {
                "date": str(button.get("data-datum", "")),
                "fromStationId": str(button.get("data-stod", "")),
                "toStationId": str(button.get("data-stdo", "")),
            },
        })
    return {"date": service_date, "station": station_name, "mode": mode, "url": url, "rows": rows}


def parse_clock(value: Any) -> int | None:
    text = str(value or "").strip()
    match = re.fullmatch(r"(\d{1,2}):(\d{2})", text)
    if not match:
        return None
    hours, minutes = map(int, match.groups())
    if minutes > 59 or hours > 47:
        return None
    return hours * 60 + minutes


def board_cache_key(job: tuple[str, str, str, str]) -> str:
    return "|".join(str(part) for part in job)


def detail_cache_key(key: tuple[str, int], source: dict[str, Any]) -> str:
    params = source.get("sourceParams", {})
    return "|".join((
        key[0], str(key[1]), str(params.get("date", "")),
        str(params.get("fromStationId", "")), str(params.get("toStationId", "")),
    ))


def write_json_atomic(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temporary.replace(path)


def fetch_details(key: tuple[str, int], source: dict[str, Any], interval: float) -> dict[str, Any]:
    train_id, number = key
    params = {
        "idvoza": train_id,
        "brojvoza": str(number),
        "datum": source["sourceParams"]["date"],
        "stanicaod": source["sourceParams"]["fromStationId"],
        "stanicado": source["sourceParams"]["toStationId"],
    }
    url = f"{BASE}/api/vozdetalji1?{urlencode(params)}"
    if interval > 0:
        time.sleep(interval)
    payload = json.loads(fetch(url, "application/json, text/javascript, */*; q=0.01", ajax=True).decode("utf-8", "replace"))
    if not isinstance(payload, list) or not payload or not isinstance(payload[0], dict):
        raise RuntimeError(f"No detail payload for train {number}: {url}")
    record = payload[0]
    stops: list[dict[str, Any]] = []
    for stop in record.get("stanicavoza", []):
        if not isinstance(stop, dict):
            continue
        arrival = parse_clock(stop.get("DOLAZAK"))
        departure = parse_clock(stop.get("POLAZAK"))
        if arrival is None:
            arrival = departure
        if arrival is None:
            continue
        item: dict[str, Any] = {
            "stationCode": stop.get("Sifra"),
            "officialName": str(stop.get("NAZIV", "")).strip(),
            "time": arrival,
        }
        if departure is not None and departure != arrival:
            item["departureTime"] = departure
        stops.append(item)
    if len(stops) < 2:
        raise RuntimeError(f"Fewer than two timed stops for train {number}: {url}")
    return {
        "trainId": train_id,
        "trainNumber": number,
        "sourceUrl": url,
        "rang": str(record.get("RANG", "")).strip(),
        "stops": stops,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default="data/raw/bgvoz-2026-2027-official-extract.json")
    parser.add_argument("--dates", nargs="*", help="ISO dates (default: every service date from 2026-12-13 through 2027-12-11)")
    parser.add_argument("--sample-dates", action="store_true", help="use the smaller 36-date audit sample instead of the full service year")
    parser.add_argument("--workers", type=int, default=5, help="concurrent station-board page requests")
    parser.add_argument("--detail-workers", type=int, default=1, help="concurrent official train-detail API requests (keep low)")
    parser.add_argument("--detail-interval", type=float, default=2.5, help="minimum seconds between detail API requests")
    parser.add_argument("--detail-cache", help="resume successful detail requests from this JSON cache (default: beside output)")
    parser.add_argument("--board-cache", help="resume successful station-board requests from this JSON cache (default: beside output)")
    args = parser.parse_args()
    default_dates = sample_schedule_dates() if args.sample_dates else schedule_dates()
    dates = sorted(set(args.dates or default_dates))
    if any(date.fromisoformat(day).isoformat() != day for day in dates):
        raise SystemExit("All dates must be valid ISO YYYY-MM-DD values")
    if not dates:
        raise SystemExit("At least one service date is required")
    full_coverage = len(dates) == len(schedule_dates()) and dates[0] == VALID_FROM.isoformat() and dates[-1] == VALID_TO.isoformat()
    coverage_status = (
        "complete service-year date coverage (364 of 364 dates)"
        if full_coverage
        else f"partial/sampled date coverage ({len(dates)} dates); not a complete service-year calendar"
    )

    output = Path(args.output)
    board_cache_path = Path(args.board_cache) if args.board_cache else output.with_suffix(".board-cache.json")
    jobs = [
        (station_name, station_id, service_date, mode)
        for service_date in dates
        for station_name, station_id in HUBS
        for mode in ("polazak", "dolazak")
    ]
    board_cache: dict[str, dict[str, Any]] = {}
    if board_cache_path.exists():
        try:
            cache_payload = json.loads(board_cache_path.read_text(encoding="utf-8"))
            raw_boards = cache_payload.get("boards", {}) if isinstance(cache_payload, dict) else {}
            if isinstance(raw_boards, dict):
                board_cache = {
                    str(cache_key): board for cache_key, board in raw_boards.items()
                    if isinstance(board, dict) and isinstance(board.get("rows"), list)
                }
        except (OSError, json.JSONDecodeError):
            print(f"Ignoring unreadable station-board cache: {board_cache_path}", file=sys.stderr)

    boards: list[dict[str, Any]] = []
    pending_jobs: list[tuple[str, str, str, str]] = []
    for job in jobs:
        cached = board_cache.get(board_cache_key(job))
        if cached is not None:
            boards.append(cached)
        else:
            pending_jobs.append(job)

    errors: list[str] = []
    print(f"Station boards across {len(dates)} dates: {len(boards)} cached, fetching {len(pending_jobs)}...", file=sys.stderr, flush=True)
    with ThreadPoolExecutor(max_workers=max(1, min(args.workers, 8))) as executor:
        futures = {executor.submit(parse_board, job): job for job in pending_jobs}
        for future in as_completed(futures):
            job = futures[future]
            try:
                board = future.result()
                boards.append(board)
                board_cache[board_cache_key(job)] = board
                write_json_atomic(board_cache_path, {"boards": board_cache})
                print(f"Fetched station board {len(boards)}/{len(jobs)}: {job[0]} {job[2]} {job[3]}", file=sys.stderr, flush=True)
            except Exception as exc:  # successful pages remain checkpointed for the next run
                errors.append(f"{job}: {exc}")
    if errors:
        raise SystemExit("Station-board fetch failures (successful pages are checkpointed in " + str(board_cache_path) + "):\n" + "\n".join(errors[:20]))
    boards.sort(key=lambda board: (board["date"], board["station"], board["mode"]))

    runs: dict[tuple[str, int], dict[str, Any]] = {}
    for board in boards:
        for row in board["rows"]:
            key = (row["trainId"], row["trainNumber"])
            run = runs.setdefault(key, {
                "trainId": row["trainId"],
                "trainNumber": row["trainNumber"],
                "boardObservedDates": [],
                "sampleServiceDates": [],
                "calendarRule": None,
                "notes": [],
                "sourceParams": row["sourceParams"],
                "sourceBoard": board["url"],
                "sourceMode": board["mode"],
            })
            if board["date"] not in run["boardObservedDates"]:
                run["boardObservedDates"].append(board["date"])
            # Train details are directional; prefer a station departure row, whose selected
            # station is the start of the highlighted segment. Arrival boards can reverse it.
            if board["mode"] == "polazak" and run["sourceMode"] != "polazak":
                run["sourceParams"] = row["sourceParams"]
                run["sourceBoard"] = board["url"]
                run["sourceMode"] = board["mode"]
            if row["note"] and row["note"] not in run["notes"]:
                run["notes"].append(row["note"])

    for run in runs.values():
        run["boardObservedDates"].sort()
        run["calendarRule"] = calendar_rule_for_notes(run["notes"])
        run["sampleServiceDates"] = sample_service_dates(run["boardObservedDates"], run["calendarRule"])

    detail_cache_path = Path(args.detail_cache) if args.detail_cache else output.with_suffix(".detail-cache.json")
    cached_details: dict[str, dict[str, Any]] = {}
    if detail_cache_path.exists():
        try:
            cache_payload = json.loads(detail_cache_path.read_text(encoding="utf-8"))
            raw_details = cache_payload.get("details", {}) if isinstance(cache_payload, dict) else {}
            if isinstance(raw_details, dict):
                cached_details = {
                    str(cache_key): detail for cache_key, detail in raw_details.items()
                    if isinstance(detail, dict) and isinstance(detail.get("stops"), list)
                }
        except (OSError, json.JSONDecodeError):
            print(f"Ignoring unreadable detail cache: {detail_cache_path}", file=sys.stderr)

    detail_by_key: dict[tuple[str, int], dict[str, Any]] = {}
    pending: list[tuple[tuple[str, int], dict[str, Any]]] = []
    for key, run in runs.items():
        cache_key = detail_cache_key(key, run)
        cached = cached_details.get(cache_key)
        if cached is not None:
            detail_by_key[key] = cached
        else:
            pending.append((key, run))

    print(f"Found {len(runs)} unique official BG:VOZ train records; {len(detail_by_key)} cached, fetching {len(pending)} detail rows...", file=sys.stderr, flush=True)
    detail_errors: list[str] = []
    completed = len(detail_by_key)
    with ThreadPoolExecutor(max_workers=max(1, min(args.detail_workers, 8))) as executor:
        futures = {
            executor.submit(fetch_details, key, run, max(0.0, args.detail_interval)): (key, run)
            for key, run in pending
        }
        for future in as_completed(futures):
            key, run = futures[future]
            try:
                detail = future.result()
                detail_by_key[key] = detail
                cached_details[detail_cache_key(key, run)] = detail
                write_json_atomic(detail_cache_path, {"details": cached_details})
                completed += 1
                print(f"Fetched train details {completed}/{len(runs)}: {key[1]} ({key[0]})", file=sys.stderr, flush=True)
            except Exception as exc:
                detail_errors.append(f"{key}: {exc}")
    if detail_errors:
        raise SystemExit("Train-detail fetch failures (successful rows are checkpointed in " + str(detail_cache_path) + "):\n" + "\n".join(detail_errors[:30]))

    result_runs: list[dict[str, Any]] = []
    for key, run in sorted(runs.items(), key=lambda item: (item[0][1], item[0][0])):
        detail = detail_by_key[key]
        result_runs.append({**run, **detail})

    payload = {
        "version": "2026/2027 BG:VOZ official source extract",
        "validFrom": VALID_FROM.isoformat(),
        "validTo": VALID_TO.isoformat(),
        "retrievedAt": date.today().isoformat(),
        "source": "https://w3.srbvoz.rs/redvoznje/",
        "coverageStatus": coverage_status,
        "coverageDates": dates,
        "coverageStations": [name for name, _ in HUBS],
        "calendarSemantics": {
            "boardObservedDates": "dates a train row appeared on at least one sampled official station board",
            "sampleServiceDates": "observed dates after applying a recognized official non-operation note; full-year when all 364 dates were fetched",
            "calendarRule": "parsed only for the verified 'Ne saob. sub, ned i ...' note; blank notes are not treated as an all-days rule",
        },
        "stationBoards": boards,
        "runs": result_runs,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    unknown_codes = sorted({
        (stop.get("stationCode"), stop.get("officialName"))
        for run in result_runs for stop in run["stops"]
        if not isinstance(stop.get("stationCode"), int)
    })
    print(f"Saved {len(result_runs)} train records to {output}", file=sys.stderr)
    if unknown_codes:
        print(f"Unexpected/unmapped official station codes: {unknown_codes}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
