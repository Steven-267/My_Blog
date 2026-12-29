---
slug: search-race
title: "Why a late response can overwrite newer search results"
description: "Control two promises by hand to reproduce a search race. Number each input and test which response can change the list and loading indicator while the timer runs, after a failure and after the user clears the field."
---

Type “Hangzhou” into a search box. The dropdown first shows “Hangzhou East Station”. Half a second later, the input is unchanged, but the suggestions have switched to “Hangzhou City” and “Hanggin Banner”.

Open the Network panel and both requests have the right search terms. Both responses are correct too. The problem is the order in which the requests finish. The search for “Hang” started first. The search for “Hangzhou” came back first. The callback for the older search ran last and changed the list back.

## Choose which request finishes first without throttling the network

Run the following snippets in order in a browser console. The [Promise constructor](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/Promise) lets the test control when each request completes.

```js
function deferred() {
  let resolve, reject
  const promise = new Promise((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}

const slow = deferred()
const fast = deferred()
let visible = []
const older = slow.promise.then(items => { visible = items })
const newer = fast.promise.then(items => { visible = items })

fast.resolve(['Hangzhou East Station'])
await newer
console.log(visible) // ['Hangzhou East Station']
slow.resolve(['Hangzhou City', 'Hanggin Banner'])
await older
console.log(visible) // ['Hangzhou City', 'Hanggin Banner']
```

This makes the race reproducible. Whatever the speed of your computer or network, calling `resolve` in this order lets the older response overwrite the newer one.

## What can slip through a 250 ms debounce?

Suppose the keystrokes are far enough apart for the first request to go out. Here’s one possible sequence.

| Time | Event |
| --- | --- |
| 0 ms | Enter “Hang” |
| 250 ms | Start the request for “Hang” |
| 300 ms | Enter “Hangzhou” and restart the timer |
| 400 ms | Receive the results for “Hang” |
| 550 ms | Start the request for “Hangzhou” |

Should the page show the results for “Hang” at 400 ms? If the suggestions must always match the input, the answer is no. The second request hasn’t even started yet. Waiting until a request goes out to assign it a sequence number is already too late.

[Debouncing](https://developer.mozilla.org/en-US/docs/Glossary/Debounce) combines consecutive inputs to reduce request volume. To close this gap, **invalidate the old results as soon as the input changes.** The sequence number here counts input changes. Clearing the field counts too, even though it starts no new request.

## Invalidate the previous search before scheduling the next one

The code splits a search into two steps. Call `prepare` immediately when the input changes. It returns a function to run later. When the debounce timer expires, call that function to fetch the data. Create a separate instance for each search box.

```js
function makeSearch(load, render) {
  let version = 0
  let active = null

  return function prepare(value) {
    const mine = ++version
    active?.abort()
    active = null
    const query = value.trim()
    render({ query, items: [], error: null, loading: false })
    if (!query) return

    return async function run() {
      if (mine !== version) return
      const controller = new AbortController()
      active = controller
      render({ query, items: [], error: null, loading: true })

      let items = []
      let error = null
      try {
        items = await load(query, controller.signal)
      } catch (cause) {
        error = String(cause)
      }

      if (mine !== version) return
      active = null
      render({ query, items, error, loading: false })
    }
  }
}
```

Here the list stays empty while we wait for the user to stop typing. The loading indicator appears only once the request starts. Both success and failure go into local variables first. A single sequence check then guards the entire update to the interface.

One detail is easy to overlook. If you detect a stale request inside `try` and return early, [finally still runs](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/try...catch#the_finally_block). Unconditionally setting `loading` to false there could turn off the new search’s indicator when the previous one gets cancelled. The error message and the reference to the active controller need the same protection.

## Connect a real search box

Suppose the API returns an array of strings. This example creates an input and a results area. Replace `/api/search` with your endpoint when you integrate it. You can skip this section if you only want to run the local tests.

```js
const field = document.createElement('input')
const output = document.createElement('pre')
document.body.append(field, output)

const prepare = makeSearch(async (query, signal) => {
  const params = new URLSearchParams({ q: query })
  const response = await fetch('/api/search?' + params, { signal })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return response.json()
}, ({ items, error, loading }) => {
  output.textContent = loading ? 'Searching…' : error ?? items.join('\n')
})

let timer
field.addEventListener('input', () => {
  clearTimeout(timer)
  const run = prepare(field.value)
  if (run) timer = setTimeout(run, 250)
})
```

[AbortController](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#canceling_a_request) asks the browser to stop the previous request. Every request gets its own controller. Under the [DOM cancellation model](https://dom.spec.whatwg.org/#aborting-ongoing-activities), the receiver has to cooperate with the signal. For example, `load` might read cached data and pass it to an asynchronous sorting function. If the sorter ignores the signal, it keeps running. Its result must still pass the sequence check.

## Make the test requests ignore cancellation

Back in the console, the fake API below simply returns a promise and ignores `abort()`. That lets us check the sequence guard on its own.

```js
const calls = []
let view
const plan = makeSearch(() => {
  const call = deferred()
  calls.push(call)
  return call.promise
}, state => { view = state })

const first = plan('Hang')()
const second = plan('Hangzhou')()
calls[1].resolve(['Hangzhou East Station'])
await second
calls[0].resolve(['Hanggin Banner'])
await first
console.assert(view.items[0] === 'Hangzhou East Station', 'Older results overwrote newer results')

const third = plan('Hang')()
const fourth = plan('Hangzhou')()
calls[2].reject(new Error('Older request timed out'))
await third
console.assert(view.loading && view.error === null, 'Older request changed the UI state')

plan('')
calls[3].resolve(['Hangzhou East Station'])
await fourth
console.assert(!view.loading && !view.items.length && !view.query, 'Results reappeared after clearing the field')
```

When these three assertions pass, the console prints no errors. In Chrome 159 I also used a timer I could trigger manually to verify the 400 ms case. When the old response arrived between the second input and the second request, the list stayed empty.

One more test is worth adding. Enter “Hang”, then “Hangzhou”, then “Hang” again. Complete the third request first and the first one afterward. The first and last query strings are identical, so a string comparison would let both through. The input sequence number distinguishes them.

This rule works where a new input supersedes the previous one. With pagination, page one still matters even if page two arrives first. In that case, assign a sequence number to the whole query, then put the results in their respective positions by page number.
