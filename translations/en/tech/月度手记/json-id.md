---
slug: json-id
title: "Two rows, one Map entry: what happened to the long IDs in JSON?"
description: "Two IDs that differ by 1 overwrite each other in a JavaScript Map. Find the safe integer boundary, see when to use BigInt and follow a string ID through the rest of the application."
---

Suppose an API returns two records. The frontend indexes them in a `Map` by ID so a click on a list row can open the details. The array has length 2. The index has just one entry. Here’s a minimal reproduction.

```js
const raw = '[{"id":9007199254740992,"name":"Alpha"},{"id":9007199254740993,"name":"Beta"}]'
const rows = JSON.parse(raw)
const byId = new Map(rows.map(row => [row.id, row.name]))

console.log(rows.length, byId.size)    // 2 1
console.log(rows[0].id === rows[1].id) // true
console.log(byId.get(rows[0].id))      // Beta
```

The last digit of one ID is 2 and the other is 3. Yet when the first record looks up its own name, it gets the second record’s name.

I’ve deliberately written the raw response as one string. If we started with JavaScript number literals, we could lose precision while building the test data and have trouble telling which step caused the problem.

## Where is the safe integer boundary?

[Section 6 of the JSON specification](https://www.rfc-editor.org/rfc/rfc8259.html#section-6) allows integers written in decimal digits. How much precision survives depends on the receiver’s numeric type. By default, JavaScript parses a JSON number into a `Number`, which uses double-precision floating point.

Let’s compare several numbers near the boundary. We can check the parsed value directly against the original text instead of guessing from the digit count.

```js
const samples = [
  '9007199254740991',
  '9007199254740992',
  '9007199254740993',
  '9007199254740994',
  '9223372036854775807'
]
console.table(samples.map(source => {
  const value = JSON.parse(source)
  return {
    source,
    displayed: String(value),
    stored: BigInt(value).toString(),
    safe: Number.isSafeInteger(value)
  }
}))
```

I ran this in Chrome 159 and Node.js 26. Both gave the same results.

| JSON source | Displayed as a string | Integer actually stored | Safe? |
| --- | --- | --- | --- |
| 9007199254740991 | 9007199254740991 | 9007199254740991 | Yes |
| 9007199254740992 | 9007199254740992 | 9007199254740992 | No |
| 9007199254740993 | 9007199254740992 | 9007199254740992 | No |
| 9007199254740994 | 9007199254740994 | 9007199254740994 | No |
| 9223372036854775807 | 9223372036854776000 | 9223372036854775808 | No |

The first row is exactly [Number.MAX_SAFE_INTEGER](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-number.max_safe_integer), or `2 ** 53 - 1`. From `2 ** 53` up to `2 ** 54`, the spacing between adjacent representable integers is 2. The second and fourth rows are representable exactly. The third, halfway between them, collides with the second.

The last row is even more confusing. When converting a `Number` to a decimal string, JavaScript picks a short representation that parses back to the same value. That’s why the displayed string ends in 6000. The result of `BigInt(value)` reveals the integer the floating-point value actually represents. It ends in 5808. The original ending, 5807, was already lost during parsing.

## Keep IDs as strings all the way through

If a field only identifies a record, goes into a link or fetches details, the API can define it as a string. Convert it on the server while the exact integer is still available and write it into the JSON with quotation marks.

```js
const fixed = '[{"id":"9007199254740992","name":"Alpha"},{"id":"9007199254740993","name":"Beta"}]'
const records = JSON.parse(fixed)
const index = new Map(records.map(row => [row.id, row.name]))
const request = JSON.stringify({ id: records[1].id })

console.log(index.size)                  // 2
console.log(index.get('9007199254740992')) // Alpha
console.log(request) // {"id":"9007199254740993"}
```

Keep that contract on the frontend too. Use an ID from a route parameter directly for lookup, preserve its text in form controls and send it back unchanged in detail requests. Check for stray conversions like `Number(id)`, `parseInt(id, 10)` or `+id`. Even short IDs like `"0012"` lose their leading zeros in that conversion.

If you really need the difference between two large integers, call `BigInt` on the original strings first. Convert the result explicitly to a string before sending it back through the API. [JSON.stringify can’t serialize BigInt directly by default](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt#use_within_json).

If other clients already consume the numeric field, changing it to a string in place may break deserialization in older versions. One migration path is to add a string field, `idText`, and have new clients prefer it. During the transition, if only the old numeric field is present, check `Number.isSafeInteger` first. For a value outside the safe range, tell the user that the ID can’t be verified and wait for the API to provide the original digits.

## What if the API can’t change yet?

If you still have the raw response text, some runtimes expose `context.source` in the [JSON.parse reviver](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse). This example preserves the original text only for `id` fields whose contract specifies nonnegative decimal integers. Ordinary quantities still come through as numbers.

```js
function parseIds(text) {
  return JSON.parse(text, (key, value, context) => {
    if (key !== 'id' || typeof value !== 'number') return value
    if (context?.source && /^\d+$/.test(context.source)) return context.source
    throw new Error('Original decimal text for ID is unavailable')
  })
}
console.log(parseIds(raw).map(row => row.id))
// ['9007199254740992', '9007199254740993']
```

For this approach, first read the raw text with `response.text()`. If you’ve already used `response.json()` to get a regular object, serializing it again gives you the rounded numbers. On older runtimes that lack the source text, the example throws an error so an incorrect ID can’t send the user to someone else’s record.

Finally, add a regression case for the API. Show both adjacent IDs in the same list, click each row and check that the outgoing detail requests carry the respective original IDs. A list that displays two rows can still open the same record twice.
