---
slug: webvtt-hour-boundary
title: "The half-second subtitle that vanished at one hour"
description: "Adding a zero-hour field to a start time brings a missing subtitle back. Scrub the timeline to see how xgplayer parsed the same cues before and after the fix."
coverAlt: "A subtitle timeline over a mountain lake at sunset. The orange cue runs from 3599.750 to 3600.250 seconds, crossing the one-hour mark."
---

Pause the video at exactly one hour and you should see a B. Rewind 251 milliseconds and there it is, trailing A, with its timestamp on screen too.

I reproduced this while testing subtitles in xgplayer. It took just three WebVTT cues. Here’s the entire file.

```text
WEBVTT

59:58.000 --> 59:59.750
A

59:59.750 --> 01:00:00.250
B

01:00:00.250 --> 01:00:02.000
C
```

The first 250 milliseconds of B fall in the first hour. The next 250 fall in the second. Change the start time from `59:59.750` to `00:59:59.750` and the old parser suddenly picks up B again, even though the cue starts and ends at precisely the same times.

## Scrub through one second to find B

Drag the slider left until you reach A, then move it back to the hour mark. Check the box to add a zero-hour field to the start time and watch how many cues each version finds. The demo uses the parser’s matching rules to replay this second. The colored bars show the three intervals in the file.

<CueBoundary />

I passed the same file to the parser [before the merge](https://github.com/bytedance/xgplayer/blob/3700d6818206bf49158a468e196fcd754285278a/packages/xgplayer-subtitles/src/parser.js) and [after it](https://github.com/bytedance/xgplayer/blob/8d85106ac375156f50e7a66e0fcafb2bf1ce7b89/packages/xgplayer-subtitles/src/parser.js), then looked up the active cue at each playback position. Here’s what each version returned for the original file, where B’s start time omits the zero-hour field.

| Playback position (seconds) | Before | After |
| --- | --- | --- |
| 3599.749 | A, followed by the timing line and B | A |
| 3599.750 | None | B |
| 3600.000 | None | B |
| 3600.249 | None | B |
| 3600.250 | C | C |

How did A gain two lines while B disappeared? For each line, the [parsing loop](https://github.com/bytedance/xgplayer/blob/8d85106ac375156f50e7a66e0fcafb2bf1ce7b89/packages/xgplayer-subtitles/src/parser.js#L289-L340) first checks whether it contains a time range. A match starts a new cue. If the match fails and there’s a previous cue, the parser appends the line to that cue’s text.

Both B’s timing line and the letter B ended up in A. A still ended at 3599.750 seconds. Once it was over, the next cue with a time range of its own was C. Remove A and C and test B alone, and the parser returns an empty list. There’s no previous cue to absorb those two lines.

## Which timestamp gets the hours field?

The [WebVTT timestamp specification](https://www.w3.org/TR/webvtt1/#webvtt-timestamp) lets you omit the hours field when its value is zero. The start and end of a cue each have their own timestamp, so each can make that choice independently.

The old code recognized two pairs of formats. One required hours at both ends, the other omitted hours at both ends. Running the patterns separately makes the problem visible. You can paste this example into a browser console.

```js
const short = /\d{1,3}:\d{2}\.\d{1,3}/.source
const long = /\d{1,3}:\d{2}:\d{2}\.\d{1,3}/.source
const either = /\d{1,3}:(?:\d{2}:)?\d{2}\.\d{1,3}/.source
const pair = part => new RegExp(part + '-->' + part)

for (const line of [
  '59:59.750 --> 01:00:00.250',
  '00:59:59.750 --> 01:00:00.250',
  '00:01.230 --> 00:00:02.450',
  '00:00:01.230 --> 00:02.450',
]) {
  const input = line.replace(/\s+/g, '')
  const before = pair(long).exec(input) ?? pair(short).exec(input)
  const after = pair(either).exec(input)
  console.log(line, before?.[0], after?.[0])
}
```

The third example covers just over two seconds at the start of the video, and the old parser misses it too. **The hour mark just happens to be the place where the two timestamps are most likely to use different formats.** That was a good reason to look at the parser’s input before investigating the precision of the player’s clock.

There’s one more trap in the last example. The old code finds `00:01.230-->00:02.450`. Look closely and you’ll see that it skipped the leading `00:`. The regular expression can start matching partway through the string. The discarded hours happen to be zero, so the result in seconds happens to be correct. A boolean from `test()` would have hidden that clue. That’s why the example prints the text returned by `exec()`.

## Choose a regression case that can fail

[The patch](https://github.com/bytedance/xgplayer/pull/1990/files) extracts the pattern for a single timestamp and uses it once on either side of the arrow. Each side can now match with or without hours. The next step, `parseVttTime`, already converted the two timestamps to seconds separately, so it stayed as it was. The expression also keeps the old parser’s flexibility about the number of digits. It’s too permissive for strict WebVTT validation.

I added [three test cases](https://github.com/bytedance/xgplayer/blob/8d85106ac375156f50e7a66e0fcafb2bf1ce7b89/packages/xgplayer-subtitles/__tests__/parser.spec.ts#L81-L105). One omits hours on both sides, one only at the start, and one only at the end. I ran the tests against the old implementation first. Of 36 tests, only the one crossing the hour mark failed. With the fix in place, all 36 tests in the subtitle package passed, as did all 555 tests across 77 suites in the repository. On December 22, [xgplayer #1990](https://github.com/bytedance/xgplayer/pull/1990) landed on the main branch.

A single cue was enough to isolate the failed match. Putting all three together explained where B went. It also exposed an easy assertion to miss. The outer `list` holds groups, and these three cues fit in a single group in both versions. To count the cues, look one level deeper at `list[0].list`. That’s where the count went from two to three.
