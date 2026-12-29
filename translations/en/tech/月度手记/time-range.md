---
slug: time-range
title: "How many hours are in September? Finding an extra hour in a monthly report with Java"
description: "Use September in Auckland to test half-open intervals, local dates and daylight saving time. Follow a single event into the September or October report in two different time zones."
---

September has 30 days. If we start at midnight on the first and move forward 720 hours, do we land at midnight on October 1?

In Auckland in 2026, we land at **1 a.m. on October 1**. If the October report starts at local midnight as usual, the first hour’s orders appear in both reports.

## Whose September are we reporting on?

Consider a single event with the timestamp `2026-09-30T11:00:00Z`. The final `Z` denotes a zero offset from UTC.

| Report time zone | Local time of the event | Report month |
| --- | --- | --- |
| Asia/Shanghai | September 30, 19:00 | September |
| Pacific/Auckland | October 1, 00:00 | October |

If the requirement says “use the store’s local date”, reading only the `2026-09-30` prefix would put the Auckland event in the wrong month. Choose the reporting time zone first, then convert the two boundary dates in that zone to instants.

## Test the start, the end and the clock change together

Save the code as `MonthRange.java` and run `java MonthRange.java` with JDK 11 or 17.

```java
import java.time.*;

public class MonthRange {
    static Instant start(LocalDate date, ZoneId zone) {
        return date.atStartOfDay(zone).toInstant();
    }

    static boolean contains(Instant t, Instant from, Instant until) {
        return !t.isBefore(from) && t.isBefore(until);
    }

    public static void main(String[] args) {
        var zone = ZoneId.of("Pacific/Auckland");
        var first = LocalDate.of(2026, 9, 1);
        var from = start(first, zone);
        var until = start(first.plusMonths(1), zone);
        System.out.println(from + " -> " + until);
        System.out.println(Duration.between(from, until).toHours());

        for (int day : new int[]{26, 27}) {
            var d = first.withDayOfMonth(day);
            var elapsed = Duration.between(start(d, zone), start(d.plusDays(1), zone));
            System.out.println(d + " " + elapsed.toHours() + "h");
        }

        for (var t : new Instant[]{from.minusNanos(1), from, until.minusNanos(1), until}) {
            System.out.println(t + " " + contains(t, from, until));
        }
        System.out.println(until.atZone(zone).toLocalDateTime());
        System.out.println(until.atZone(ZoneId.of("Asia/Shanghai")).toLocalDateTime());
    }
}
```

```text
2026-08-31T12:00:00Z -> 2026-09-30T11:00:00Z
719
2026-09-26 24h
2026-09-27 23h
2026-08-31T11:59:59.999999999Z false
2026-08-31T12:00:00Z true
2026-09-30T10:59:59.999999999Z true
2026-09-30T11:00:00Z false
2026-10-01T00:00
2026-09-30T19:00
```

The 719 in the output is the elapsed time in hours between two instants. According to [New Zealand’s daylight saving schedule](https://www.govt.nz/browse/recreation-and-the-environment/daylight-saving/), clocks moved forward one hour at 2 a.m. local time on September 27, 2026. The boundaries of September 26 were 24 hours apart. On September 27 they were only 23 hours apart.

That also explains a detail that might look odd. Auckland’s September begins in late August in UTC and ends in late September in UTC. The starting offset is UTC+12. By the end it’s UTC+13. Even if we looked up the correct offset at the start of the month, applying it to the entire month would give us the wrong answer.

## Why avoid 23:59:59 as the end of the month?

If the upper bound is the start of the month’s last second, what happens to events midway through that second? Changing the bound to `23:59:59.999` covers data with millisecond precision, but records with microsecond or nanosecond precision could still fall outside.

A simpler approach is a half-open interval, `[from, until)`. Start at the beginning of the first day of this month and stop at the beginning of next month. Both conditions must hold.

- The event is at or after `from`. An event exactly at the start of this month counts.
- The event is strictly before `until`. An event exactly at the start of next month belongs to next month.

The experiment tests each boundary and the instant one nanosecond before it. The four answers in order are `false`, `true`, `true` and `false`. Nanoseconds let us check the comparisons on [Instant](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/time/Instant.html). When you move the query to a database, test it again at the actual precision of the column.

## When should we do the date arithmetic?

Order matters. Represent the report dates with `LocalDate` first. Apply `plusMonths(1)` to the first day of the month to get the first day of the next month. Then call [atStartOfDay(zone)](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/time/LocalDate.html#atStartOfDay(java.time.ZoneId)) on each date. It chooses the earliest valid time that day under the region’s time zone rules. Finally, use `toInstant()` to get two instants we can compare directly.

I also changed the program’s default time zone to UTC, Shanghai and Los Angeles in turn. All three runs produced identical output. Each date in the program has an explicit time zone, so the location of the server no longer decides which month gets the order.

When a date picker lets the user select “September 1 through September 30”, the end date is usually inclusive. Add one day to the date September 30 before finding the start of that local day. The upper bound of September then matches the lower bound of October exactly, however many hours actually elapsed during the month.
