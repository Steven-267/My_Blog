// 站内统一按北京时间上午九点开放当天的稿件，定时构建稍后执行。
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const folder = 'tech/实践'

export function editions(now = new Date()) {
  return readdirSync(join('src', folder))
    .filter(file => file.endsWith('.md'))
    .map(file => {
      const source = join(folder, file)
      const body = readFileSync(join('src', source), 'utf8')
      const frontmatter = body.split(/^---\s*$/m)[1] ?? ''
      const date = frontmatter.match(/^date: (\d{4}-\d{2}-\d{2})\s*$/m)?.[1]
      const time = frontmatter.match(/^releaseTime: "([0-9]{2}:[0-9]{2})"$/m)?.[1] ?? '09:00'
      const release = Date.parse(date + 'T' + time + ':00+08:00')
      if (!Number.isFinite(release) || new Date(release + 8 * 3600000).toISOString().slice(0, 10) !== date) {
        throw new Error(source + ' 缺少有效日期 date: YYYY-MM-DD')
      }
      return { source, publicPath: source.replace(/\.md$/, '.html'), ready: release <= now.getTime() }
    })
}

// 定时任务只在有新稿到期时构建，错过一次也能在下次补发。
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const published = execFileSync('git', ['ls-tree', '-rz', '--name-only', 'origin/gh-pages'], { encoding: 'utf8' })
  const pages = new Set(published.split('\0'))
  const pending = editions().some(item => item.ready && !pages.has(item.publicPath))
  console.log('due=' + pending)
}
