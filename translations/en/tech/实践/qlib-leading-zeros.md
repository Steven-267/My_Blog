---
slug: qlib-leading-zeros
title: "How Qlib lost the zeros in 000001"
description: "A two-row CSV explains why converting to text after import is too late. Follow a Qlib update all the way to the price file on disk."
coverAlt: "Two ticker tapes marked 000001 and 1 carry separate price histories."
---

`000001` and `1` can identify different securities. Once a reader turns both into the same integer, how can it tell which one needs the zeros back?

While investigating [a report about importing data into Qlib](https://github.com/microsoft/qlib/issues/1256#issuecomment-1471241656), I hit an exception at `.lower()`. Converting the value to a string first looked tempting. I wanted to check whether the original symbol still existed by the time execution reached that line.

## Put both symbols in one column

All you need for this example is pandas. I gave the two rows different closing prices so they’re easy to tell apart.

```python
from io import StringIO
import pandas as pd

csv = "ticker,close\n000001,10\n1,11\n"
inferred = pd.read_csv(StringIO(csv))
late = inferred["ticker"].astype(str)
early = pd.read_csv(StringIO(csv), dtype={"ticker": str})

assert inferred["ticker"].tolist() == [1, 1]
assert late.tolist() == ["1", "1"]
assert early["ticker"].tolist() == ["000001", "1"]
assert early["close"].sum() == 21
```

All four assertions passed with pandas 2.3.3 and 3.1.2. Switch between the three readings below to see when the symbols collide. The display uses the observed results from the example above.

<SymbolDemo />

Type inference turns both values into the integer `1`. Calling `astype(str)` afterwards produces two copies of `"1"`. Even `zfill(6)` would give both rows the same symbol, `"000001"`.

When we specify `dtype` at read time, pandas still has the original characters. The instruction applies only to `ticker`, so `close` still sums as a number.

## Why the fix needs two reads

An incremental Qlib import has to match new prices with old records. It reads the date range of each existing instrument from `instruments/all.txt`, then reads the incoming CSV files and groups the prices by symbol.

Suppose the historical list keeps `"000001"` but the incoming prices are grouped under `"1"`. A lookup misses the series we meant to extend. The reverse fails too. Preserving the incoming ticker cannot repair a key already damaged when reading the instrument list.

[The patch](https://github.com/microsoft/qlib/pull/2474/files) uses the configured `symbol_field_name` at both boundaries. The regression test deliberately calls the column `ticker` to catch an implementation that hardcodes `symbol`. The shared reader also filters keyword arguments, so I added `dtype` to the options allowed for CSV files. Parquet keeps its existing read path.

## Two versions, two failure sites

I ran the same regression test against [the same upstream revision](https://github.com/microsoft/qlib/blob/8a165037314818e6d6b93dc165841e5582063a74/scripts/dump_bin.py) in both environments.

| Environment | First failure | Value at that point |
| --- | --- | --- |
| pandas 2.3.3 | Calling `x.lower()` while saving instruments | An integer |
| pandas 3.1.2 | Checking the date column with `np.issubdtype` | A pandas string extension dtype |

In the second environment, the program stopped before it could save the list. I switched the date check to [`is_datetime64_any_dtype`](https://pandas.pydata.org/docs/reference/api/pandas.api.types.is_datetime64_any_dtype.html). Columns that need conversion still go through `pd.to_datetime`. Both environments can now reach the price write.

## Where to put the last assertion

The regression test imports a closing price of 10 for January 2, then appends a price of 11 for January 3. I check two files at the end.

- `instruments/all.txt` contains one row. The symbol remains `000001` and its date range runs from 2024-01-02 to 2024-01-03.
- Reading `features/000001/close.day.bin` as little-endian, single-precision floats gives `[0, 10, 11]`. The zero is the starting index in the trading calendar. The two numbers that follow are the prices.

In a separate local check I loaded `000001`, `1`, `600010`, `SZ000001` and `001235` together and replayed the same update twice. With both versions of pandas, the storage API returned five distinct series with exactly two prices each. That check would also catch a duplicate append.

At publication, [Qlib #2474](https://github.com/microsoft/qlib/pull/2474) was open for review. The patch covers the CSV import path. Passing an integer directly to the storage API still fails.

Next time an identifier loses its leading zeros, I’ll put a neighbor named `1` in the test. With only `000001`, a padding trick can look convincing.
