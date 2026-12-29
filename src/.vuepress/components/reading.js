// 同一篇文章的两种语言共享英文永久链接。
export const articleKey = post => post.locale === 'en' ? post.path : post.otherPath

const changes = {
  '/posts/ioredis-callbuffer.html': ['redis/ioredis', 2354],
  '/posts/percentile-bucket-boundary.html': ['Netflix/spectator', 1363],
  '/posts/webvtt-hour-boundary.html': ['bytedance/xgplayer', 1990],
  '/posts/shallow-crossings.html': ['antvis/util', 141],
  '/posts/qlib-leading-zeros.html': ['microsoft/qlib', 2474],
}

export function pullRequest(post) {
  const change = changes[articleKey(post)]
  if (!change) return
  const [repo, number] = change
  return { label: repo + ' #' + number, url: 'https://github.com/' + repo + '/pull/' + number }
}
