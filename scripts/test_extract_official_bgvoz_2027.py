"""Unit tests for the official BG:VOZ extractor's calendar-note handling."""
from __future__ import annotations

import unittest
from datetime import date, timedelta

from scripts.extract_official_bgvoz_2027 import (
    calendar_rule_for_notes,
    sample_schedule_dates,
    sample_service_dates,
    schedule_dates,
)


OFFICIAL_NOTE = (
    "Ne saob. sub, ned i 1, 2 i 7 jan, 15 i 16 feb, 30 apr, "
    "1, 2, 3 i 4 maj, 11 nov 2027"
)


class ServiceCalendarTests(unittest.TestCase):
    def test_default_dates_cover_the_complete_364_day_service_year(self) -> None:
        dates = schedule_dates()
        self.assertEqual(len(dates), 364)
        self.assertEqual(len(set(dates)), 364)
        self.assertEqual(dates, sorted(dates))
        self.assertEqual(dates[0], "2026-12-13")
        self.assertEqual(dates[-1], "2027-12-11")
        self.assertEqual(date.fromisoformat(dates[-1]) - date.fromisoformat(dates[0]), timedelta(days=363))

    def test_sample_dates_still_include_boundary_weeks_holidays_and_spot_checks(self) -> None:
        dates = sample_schedule_dates()
        self.assertEqual(len(dates), 36)
        self.assertEqual(dates, sorted(set(dates)))
        self.assertIn("2027-07-17", dates)
        self.assertIn("2027-09-18", dates)
        self.assertIn("2027-12-11", dates)
        self.assertTrue(set(dates).issubset(set(schedule_dates())))

    def test_parses_official_weekend_and_holiday_exclusions(self) -> None:
        rule = calendar_rule_for_notes([OFFICIAL_NOTE])
        self.assertIsNotNone(rule)
        assert rule is not None
        self.assertEqual(rule["kind"], "exclude-weekdays-and-dates")
        self.assertEqual(rule["notOperatingWeekdays"], [5, 6])
        self.assertEqual(rule["notOperatingDates"], [
            "2027-01-01", "2027-01-02", "2027-01-07",
            "2027-02-15", "2027-02-16", "2027-04-30",
            "2027-05-01", "2027-05-02", "2027-05-03", "2027-05-04",
            "2027-11-11",
        ])

    def test_note_overrules_anomalous_final_saturday_board_row(self) -> None:
        rule = calendar_rule_for_notes([OFFICIAL_NOTE])
        observed = ["2027-12-10", "2027-12-11"]
        self.assertEqual(sample_service_dates(observed, rule), ["2027-12-10"])

    def test_holiday_is_excluded_even_when_it_is_a_weekday(self) -> None:
        rule = calendar_rule_for_notes([OFFICIAL_NOTE])
        observed = ["2027-04-29", "2027-04-30", "2027-05-05"]
        self.assertEqual(sample_service_dates(observed, rule), ["2027-04-29", "2027-05-05"])

    def test_blank_note_does_not_invent_a_restriction(self) -> None:
        rule = calendar_rule_for_notes([])
        observed = ["2027-07-17", "2027-07-18"]
        self.assertIsNone(rule)
        self.assertEqual(sample_service_dates(observed, rule), observed)

    def test_unknown_note_is_not_silently_treated_as_a_calendar(self) -> None:
        rule = calendar_rule_for_notes(["Ne saob. samo 11 nov 2027"])
        self.assertIsNotNone(rule)
        assert rule is not None
        self.assertEqual(rule["kind"], "unparsed-note")
        self.assertEqual(sample_service_dates(["2027-11-12"], rule), [])

    def test_conflicting_notes_are_not_silently_merged(self) -> None:
        rule = calendar_rule_for_notes([OFFICIAL_NOTE, "Ne saob. ned 11 nov 2027"])
        self.assertIsNotNone(rule)
        assert rule is not None
        self.assertEqual(rule["kind"], "conflicting-notes")
        self.assertEqual(sample_service_dates(["2027-11-12"], rule), [])


if __name__ == "__main__":
    unittest.main()
