---
date: 2026-12-15
series: 编程实验
reviewMonth: "2026-09"
column: 后端开发
art: java
title: 九月有多少小时？用 Java 查出月报里多算的那一小时
description: 以奥克兰的九月为例，验证半开区间、跨时区日期和夏令时。用同一条事件检查它应该进入九月报表还是十月报表。
category:
  - 后端
tag:
  - 编程实验
  - Java
  - 时区
  - 数据统计
author: Steven267
isOriginal: true
---

九月有 30 天。统计月报时，从月初零点往后推 720 小时，正好走到十月一日零点吗？

对 2026 年的奥克兰来说，这样会走到十月一日**凌晨一点**。如果十月报表又老老实实从本地零点开始算，头一个小时的订单就进了两份月报。

## 先决定谁的九月

看同一条事件，时间戳是 `2026-09-30T11:00:00Z`。最后的 `Z` 表示 UTC 零偏移。

| 报表采用的时区 | 事件发生时的当地时间 | 应计入 |
| --- | --- | --- |
| Asia/Shanghai | 9 月 30 日 19:00 | 九月 |
| Pacific/Auckland | 10 月 1 日 00:00 | 十月 |

如果需求写的是“按门店当地日期统计”，只看时间戳开头的 `2026-09-30` 就会把奥克兰这笔算错。先确定报表时区，再把这个时区里的两个日期分别转换成时间点，边界就清楚了。

## 把月初、月底和换季那天一起跑一遍

将代码保存为 `MonthRange.java`，使用 JDK 11 或 17 执行 `java MonthRange.java`。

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

输出里的 719 来自两个真实时间点之间的时长。根据[新西兰政府公布的夏令时安排](https://www.govt.nz/browse/recreation-and-the-environment/daylight-saving/)，当地在 2026 年 9 月 27 日凌晨两点把时钟拨快一小时。9 月 26 日的两个相邻日界线相隔 24 小时，到了 27 日就只隔了 23 小时。

这也解释了一个看上去很别扭的细节。奥克兰九月的开始落在 UTC 的八月底，结束落在 UTC 的九月底。起点的偏移是 UTC+12，终点的偏移已经变成 UTC+13。即便在月初查到了正确的时差，拿它套用整个月也会算错。

## 月底为什么不用 23:59:59？

如果把月底最后一秒当作上限，发生在这一秒中间的事件怎么办？把上限改成 `23:59:59.999`，毫秒精度的数据可以覆盖，微秒或纳秒精度的记录却依然可能落在外面。

更直接的办法是用半开区间 `[from, until)`。从本月第一天的开始算起，遇到下个月的开始就停。对应到代码就是下面两项条件同时成立。

- 事件不早于 `from`，恰好在本月起点的那条也算。
- 事件严格早于 `until`，恰好在下月起点的那条留给下月。

实验在两个边界各取了一个时间点，再各往前挪一纳秒。四行结果依次是 `false、true、true、false`。这里用纳秒是为了检查 [Instant](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/time/Instant.html) 上的比较逻辑，落到数据库时还要按实际字段精度再测一遍。

## 日期的加减放在哪一步？

顺序很重要。先用 `LocalDate` 表达报表上的日期，对月初做 `plusMonths(1)` 得到下月月初，再分别调用 [atStartOfDay(zone)](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/time/LocalDate.html#atStartOfDay(java.time.ZoneId))。它会按该地区的时区规则选择这一天最早的有效时间。最后再调用 `toInstant()`，得到可直接比较的两个时间点。

我还把运行程序的默认时区分别切到 UTC、上海和洛杉矶，三次的输出完全一样。程序里每个日期都配了明确的时区，运行它的服务器放在哪儿，就不再决定订单该进哪一个月。

日期选择器如果允许用户选“9 月 1 日至 9 月 30 日”，结束日期通常也包括在内。这时就先把 9 月 30 日这个日期加一天，再取当地一天的开始。这样九月的上限正好等于十月的下限，无论中间那个月实际经过了多少小时。
