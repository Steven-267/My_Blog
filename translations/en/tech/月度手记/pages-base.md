---
slug: pages-base
title: "GitHub Pages in a subdirectory: why does an image work on the homepage and return 404 elsewhere?"
description: "Use this blog’s icon and new URL to calculate what the browser requests. Then trace where VuePress adds the base path for dynamic images and favicons."
---

Suppose I give the icon in the top left corner of this blog the attribute `src="./art/mark.svg"`. It shows up on the homepage. Put the same HTML in the technology section, refresh the page and the image disappears.

You can try it with two addresses from this site. The [homepage](https://steven-267.github.io/My_Blog/) and the [technology section](https://steven-267.github.io/My_Blog/tech/) differ by one directory level. That’s enough to change where the browser looks for the image.

## Calculate the request URL in the console

This code resolves URLs without sending any network requests. You can run it in a browser console or in Node.js.

```js
const originURL = 'https://steven-267.github.io'
const cases = [
  ['/My_Blog/',      './art/mark.svg'],
  ['/My_Blog/tech/', './art/mark.svg'],
  ['/My_Blog/tech/', '/art/mark.svg'],
  ['/My_Blog/tech/', '/My_Blog/art/mark.svg'],
  ['/My_Blog',       './art/mark.svg']
]
const paths = cases.map(([page, src]) => ({
  page, src, path: new URL(src, originURL + page).pathname
}))
console.table(paths)
```

I sent GET requests to the resolved paths separately. These were the results.

| Base page path | Image source | Resolved image path | HTTP |
| --- | --- | --- | --- |
| `/My_Blog/` | `./art/mark.svg` | `/My_Blog/art/mark.svg` | 200 |
| `/My_Blog/tech/` | `./art/mark.svg` | `/My_Blog/tech/art/mark.svg` | 404 |
| `/My_Blog/tech/` | `/art/mark.svg` | `/art/mark.svg` | 404 |
| `/My_Blog/tech/` | `/My_Blog/art/mark.svg` | `/My_Blog/art/mark.svg` | 200 |
| `/My_Blog` | `./art/mark.svg` | `/art/mark.svg` | 404 |

I start troubleshooting by looking for a missing or extra segment in the failed request path.

An extra `tech/` means the image URL followed the directory of the current document. If `My_Blog/` is missing, check whether the path starts with a single slash. That `/` points to the root of the domain. By default, [a GitHub Pages project site](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) lives one level deeper, under the repository name.

## How can dropping one trailing slash erase the repository name?

Look at the last row of the table. Under the [relative URL resolution rules](https://developer.mozilla.org/en-US/docs/Web/API/URL_API/Resolving_relative_references), the browser resolves `./art/mark.svg` by appending the relative path after the last slash in the base URL.

- In `/My_Blog/`, the last slash follows the repository name, so the whole directory is preserved.
- In `/My_Blog`, the last slash precedes the repository name. The resulting path is just `/art/mark.svg`.

One detail can be misleading. When I visited `/My_Blog` directly, the server redirected me once and I ended up at `/My_Blog/`. Leaving off the slash in the address bar worked fine. Pass that same string to `new URL` and it works entirely from the supplied text. It never sees the server’s redirect.

If the page declares an HTML `<base>` element, use the document’s effective base URL. Select a regular image in the developer tools and compare the original `src` attribute, `document.baseURI` and the `currentSrc` the browser selected. That comparison shows which step changed the path.

A background image in an external CSS file has a different starting point. Suppose the stylesheet is at `/My_Blog/css/site.css`. The declaration `url(../art/mark.svg)` goes up one directory from `css/`, then looks for `art/`. Move that line into a stylesheet in another directory and the image URL changes with it.

## Add the VuePress prefix once

This blog stores its icon at `src/.vuepress/public/art/mark.svg`. After deployment, you can open [mark.svg](https://steven-267.github.io/My_Blog/art/mark.svg) directly. Three pieces of configuration make the homepage and article pages point to that same file.

1. The [site configuration](https://github.com/Steven-267/My_Blog/blob/c3106a7/src/.vuepress/config.ts) sets `base` to `"/My_Blog/"`, with a slash at both ends. That tells the build tool where the site will live.
2. The [navigation component](https://github.com/Steven-267/My_Blog/blob/c3106a7/src/.vuepress/components/Journal.vue) builds the dynamic image path with `withBase('/art/mark.svg')`. Leave the repository name out of the argument so it only gets added once. The [VuePress assets guide](https://vuepress.vuejs.org/guide/assets.html#base-helper) shows the same technique.
3. A `link` in `head` specifies the browser tab icon. The [VuePress configuration reference](https://vuepress.vuejs.org/reference/config.html#base) explains that attributes in `head` receive no automatic prefix. This site uses the full path `/My_Blog/art/mark.svg` there.

Open the homepage and the technology section separately and view their source. Both the navigation image’s `src` and the favicon’s `href` should resolve to the same address.

Sometimes the path looks right and the response is 200, but the image still appears blank. Open the response body in the Network panel and check that it contains an SVG. A site’s fallback HTML can also return 200. The icon here came back with the content type `image/svg+xml`.

If you move to a custom domain and serve the site at the root, remember to check the handwritten favicon and RSS URLs in `head` together. After publishing, open a deep article link directly and refresh it. A homepage-only check can easily miss the failure in the second row of the table.
