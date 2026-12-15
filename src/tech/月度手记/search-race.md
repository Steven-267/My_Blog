---
date: 2026-12-15
series: 编程实验
reviewMonth: "2026-08"
column: 前端开发
art: stream
title: 搜索框里，晚到的响应为什么会覆盖新结果？
description: 用两个可以手动放行的 Promise 复现搜索结果倒退。给输入编号，再验证防抖期间、旧请求失败和清空搜索框时，谁能更新列表和加载状态。
category:
  - 技术教程
tag:
  - 编程实验
  - JavaScript
  - Promise
  - 前端
  - 搜索
author: Steven267
isOriginal: true
---

在搜索框里输入「杭州」，下拉框里先出现了「杭州东站」。再等半秒，输入框没变，候选项却换成了「杭州市、杭锦旗」。

打开网络面板，两次请求的关键词都对，返回值也都对。问题出在两次请求完成的顺序上。搜「杭」的请求先出发，搜「杭州」的请求先回来。上一次的回调最后执行，刚好把列表又改了回去。

## 不用限速，自己决定哪次请求先回来

在浏览器控制台依次运行下面几段代码。借助 [Promise 构造函数](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/Promise)，把两次请求的完成时机都交给测试代码控制。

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

fast.resolve(['杭州东站'])
await newer
console.log(visible) // ['杭州东站']
slow.resolve(['杭州市', '杭锦旗'])
await older
console.log(visible) // ['杭州市', '杭锦旗']
```

这样复现有个好处。无论机器多快、网络多慢，只要按这个顺序调用 `resolve`，就能让旧结果覆盖新结果。

## 加了 250 毫秒防抖，还漏掉了哪段时间？

假设两次按键间隔足够长，第一次请求已经发出。下面是一次可能的执行顺序。

| 时间 | 发生的事 |
| --- | --- |
| 0 ms | 输入「杭」 |
| 250 ms | 开始请求「杭」 |
| 300 ms | 输入「杭州」，重新计时 |
| 400 ms | 「杭」的结果返回 |
| 550 ms | 开始请求「杭州」 |

第 400 毫秒，页面该不该显示「杭」的结果？如果要求候选项始终匹配输入框，答案就是不该。此时连第二次请求都还没发出去，按发请求的次序给它们编号已经晚了。

[防抖](https://developer.mozilla.org/en-US/docs/Glossary/Debounce)可以合并连续的输入，减少请求次数。要解决上面这段空档，**输入一变，旧结果就得立刻失效。** 所以这里的序号记的是第几次输入。清空也算一次，即使它不产生任何新请求。

## 先让上一次失效，再安排下一次搜索

下面把一次搜索拆成两步。输入时立即调用 `prepare`，它返回一个稍后执行的函数。等防抖计时结束，再调用这个函数去取数据。每个搜索框单独创建一个实例。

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

这段代码里，等待用户停下输入时，列表为空。真正发起请求后才显示加载提示。成功和失败都先写入局部变量，最后一起检查序号，再一次性更新界面。

有个很容易忽略的细节。即使在 `try` 里发现请求过期并提前返回，[finally 仍然会执行](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/try...catch#the_finally_block)。如果无条件在里面关掉 `loading`，上一轮搜索被取消时，可能顺手把新一轮的加载提示也关掉。旧请求的错误提示、当前控制器的引用同样需要保护。

## 接上真正的搜索框

假设接口返回一个字符串数组。下面的例子会创建输入框和结果区，接入时把 `/api/search` 换成自己的路径。只想跑本地测试，可以跳过这一段。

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
  output.textContent = loading ? '正在搜索…' : error ?? items.join('\n')
})

let timer
field.addEventListener('input', () => {
  clearTimeout(timer)
  const run = prepare(field.value)
  if (run) timer = setTimeout(run, 250)
})
```

这里用 [AbortController](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#canceling_a_request) 通知浏览器停止之前的请求。每次请求都用新的控制器。按 [DOM 标准的取消机制](https://dom.spec.whatwg.org/#aborting-ongoing-activities)，信号需要接收方配合。比如 `load` 从缓存里取出数据，再交给一个异步函数排序，如果排序函数没有处理取消信号，它就会继续运行。这一步返回的结果仍然要通过序号检查。

## 让测试里的请求故意忽略取消信号

回到控制台。下面的假接口只返回一个 Promise，完全不理会 `abort()`。这样可以单独验证序号有没有保护好界面。

```js
const calls = []
let view
const plan = makeSearch(() => {
  const call = deferred()
  calls.push(call)
  return call.promise
}, state => { view = state })

const first = plan('杭')()
const second = plan('杭州')()
calls[1].resolve(['杭州东站'])
await second
calls[0].resolve(['杭锦旗'])
await first
console.assert(view.items[0] === '杭州东站', '旧结果覆盖了新结果')

const third = plan('杭')()
const fourth = plan('杭州')()
calls[2].reject(new Error('旧请求超时'))
await third
console.assert(view.loading && view.error === null, '旧请求改了界面状态')

plan('')
calls[3].resolve(['杭州东站'])
await fourth
console.assert(!view.loading && !view.items.length && !view.query, '清空后又出现结果')
```

这三条断言通过时，控制台不会打印错误。我在 Chrome 159 里还用手动触发的计时器验证了 400 毫秒那个场景。在第二次输入和第二次发请求之间，旧响应到达后，列表保持为空。

还有一道值得自己加的测试。输入顺序改成「杭 → 杭州 → 杭」，先完成第三次，再完成第一次。头尾的关键词完全相同，用字符串比较会同时放过它们。输入序号能区分这两次搜索。

这条规则只适合允许新输入取代旧输入的场景。换成分页加载，第二页先到时，第一页仍然有用。那时应该给整次查询编号，并按页码把结果放回各自的位置。
