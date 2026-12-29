const normalize = value => value.normalize('NFKC').toLowerCase().trim()

function fields(post) {
  const title = normalize(post.title)
  const topic = normalize([post.column, ...post.tags, post.reviewMonth, post.monthLabel.replaceAll(' ', '')].join(' '))
  return { title, topic, text: [title, topic, normalize(post.description || '')].join(' ') }
}

// 每次只返回当前语言的文章。另一种语言可补全搜索词，但不会重复占用一行。
export function buildIndex(posts, all) {
  const byPath = new Map(all.map(post => [post.path, post]))
  return posts.map(post => {
    const other = byPath.get(post.otherPath)
    return { post, other, local: fields(post), alternate: other && fields(other) }
  })
}

export function search(index, input) {
  const query = normalize(input)
  if (!query) return index.slice(0, 5).map(({ post }) => ({ post }))
  const terms = query.split(/\s+/)
  const results = []
  entries: for (const { post, other, local, alternate } of index) {
    let score = 0
    let translated = false
    for (const word of terms) {
      const field = local.text.includes(word) ? local : alternate
      if (!field?.text.includes(word)) continue entries
      if (field === alternate) translated = true
      score += field.title.includes(word) ? 5 : field.topic.includes(word) ? 3 : 1
    }
    results.push({ post, translation: translated && other.title, score })
  }
  return results.sort((a, b) => b.score - a.score)
}
