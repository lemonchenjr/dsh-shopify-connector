/**
 * SEO 审计：抓 sitemap → 逐个页面取 HTML → 提取可判定的事实 → 出问题清单。
 *
 * 只读站点前台，不调用 Admin API；解析用正则，不引入 DOM 解析依赖。
 */
const UA = 'Mozilla/5.0 (compatible; DSH-Shopify-Connector/0.4; +https://deepseek.com)'

const TITLE_MIN = 30
const TITLE_MAX = 60
const DESC_MIN = 70
const DESC_MAX = 160

export async function fetchText(url, { timeoutMs = 12000, retries = 2 } = {}) {
  let lastStatus = 0
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    let response
    try {
      response = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xml;q=0.9,*/*;q=0.8' },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      })
    } catch (cause) {
      if (attempt === retries) throw cause
      await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** attempt))
      continue
    }
    lastStatus = response.status
    if (response.status === 200) {
      const text = await response.text()
      return { status: response.status, url: response.url, text, contentType: response.headers.get('content-type') ?? '' }
    }
    if (response.status !== 429 && response.status < 500) {
      const text = await response.text().catch(() => '')
      return { status: response.status, url: response.url, text, contentType: response.headers.get('content-type') ?? '' }
    }
    if (attempt === retries) {
      return { status: response.status, url: response.url, text: '', contentType: '' }
    }
    // 限流时最多等 4 秒，避免 Retry-After 很大把整轮审计拖死
    const retryAfter = Number(response.headers.get('retry-after') ?? 0)
    const wait = Math.min(4000, retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt)
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
  return { status: lastStatus, url, text: '', contentType: '' }
}

/** 主 sitemap → 子 sitemap 列表。 */
export function childSitemaps(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((match) => match[1].replace(/&amp;/g, '&'))
}

/** 子 sitemap → 页面 URL 列表。 */
export function sitemapUrls(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((match) => match[1].replace(/&amp;/g, '&'))
}

function attribute(tag, name) {
  const match = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)
  if (match === null) return null
  return match[2] ?? match[3] ?? ''
}

function decodeEntities(value) {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function collectJsonLdTypes(html) {
  const types = new Set()
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  for (const block of blocks) {
    try {
      const parsed = JSON.parse(block[1])
      const visit = (node) => {
        if (Array.isArray(node)) {
          node.forEach(visit)
          return
        }
        if (node === null || typeof node !== 'object') return
        if (typeof node['@type'] === 'string') types.add(node['@type'])
        if (Array.isArray(node['@type'])) node['@type'].forEach((type) => types.add(type))
        if (Array.isArray(node['@graph'])) node['@graph'].forEach(visit)
      }
      visit(parsed)
    } catch {
      types.add('(invalid-json)')
    }
  }
  return [...types]
}

/** 提取一页的 SEO 事实。 */
export function analyzePage(html, url) {
  const titleRaw = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  const title = titleRaw === null ? '' : decodeEntities(stripTags(titleRaw[1]))
  const descriptionMatch = /<meta[^>]+name=["']description["'][^>]*>/i.exec(html)
  const description = descriptionMatch === null ? '' : decodeEntities(attribute(descriptionMatch[0], 'content') ?? '')
  const canonicalMatch = /<link[^>]+rel=["']canonical["'][^>]*>/i.exec(html)
  const canonical = canonicalMatch === null ? '' : decodeEntities(attribute(canonicalMatch[0], 'href') ?? '')
  const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length
  const jsonLdTypes = collectJsonLdTypes(html)

  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map((match) => match[0])
  const srcImages = images.filter((tag) => {
    const src = attribute(tag, 'src') ?? attribute(tag, 'data-src') ?? ''
    return !src.startsWith('data:')
  })
  const missingAlt = srcImages.filter((tag) => {
    const alt = attribute(tag, 'alt')
    return alt === null || alt.trim() === ''
  }).length
  const altCoverage = srcImages.length === 0 ? 1 : (srcImages.length - missingAlt) / srcImages.length

  const text = stripTags(html)
  const wordCount = text.split(/\s+/).filter((word) => word.length > 1).length
  const body = html
  const pageHost = (() => {
    try {
      return new URL(url).host
    } catch {
      return ''
    }
  })()
  const internalLinks = [...body.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)]
    .map((match) => match[1])
    .filter((href) => href.startsWith('/') || (pageHost !== '' && href.includes(pageHost))).length

  return {
    url,
    title,
    titleLength: title.length,
    description,
    descriptionLength: description.length,
    canonical,
    h1Count,
    jsonLdTypes,
    hasProductSchema: jsonLdTypes.includes('Product'),
    images: srcImages.length,
    missingAlt,
    altCoverage,
    wordCount,
    internalLinks,
  }
}

/** 单页问题判定。 */
export function pageIssues(facts) {
  const issues = []
  const add = (severity, code, message, advice) => issues.push({ severity, code, message, advice, url: facts.url })

  if (facts.title === '') add('error', 'S001', '缺少 <title>', '在商品 SEO 标题里填写，30–60 字符')
  else if (facts.titleLength < TITLE_MIN) add('warn', 'S002', `标题偏短（${facts.titleLength} 字符）`, `补到 ${TITLE_MIN}–${TITLE_MAX} 字符`)
  else if (facts.titleLength > TITLE_MAX) add('warn', 'S003', `标题偏长（${facts.titleLength} 字符）`, '压到 60 字符内，避免搜索结果截断')

  if (facts.description === '') add('error', 'S004', '缺少 meta description', '填写 70–160 字符的商品描述')
  else if (facts.descriptionLength < DESC_MIN) add('warn', 'S005', `描述偏短（${facts.descriptionLength} 字符）`, `补到 ${DESC_MIN}–${DESC_MAX} 字符`)
  else if (facts.descriptionLength > DESC_MAX) add('warn', 'S006', `描述偏长（${facts.descriptionLength} 字符）`, '压到 160 字符内')

  if (facts.h1Count === 0) add('error', 'S007', '页面没有 H1', '商品标题应作为唯一 H1')
  else if (facts.h1Count > 1) add('warn', 'S008', `页面有 ${facts.h1Count} 个 H1`, '只保留一个 H1，其余改为 H2')

  if (facts.canonical === '') add('warn', 'S009', '缺少 canonical', '主题应输出自引用 canonical')
  if (facts.images > 0 && facts.altCoverage < 0.8) {
    add('warn', 'S010', `图片 alt 覆盖率 ${Math.round(facts.altCoverage * 100)}%`, '给主图与详情图补 alt')
  }
  if (facts.wordCount < 120) add('warn', 'S011', `正文偏短（约 ${facts.wordCount} 词）`, '补充规格、场景与售后说明')
  if (facts.internalLinks < 3) add('info', 'S012', `内链偏少（${facts.internalLinks} 个）`, '加集合页与相关商品链接')

  return issues
}

/** 把页面问题合并成审计结果（含重复标题检测）。 */
export function buildAudit(pages) {
  const unique = []
  const seenUrl = new Set()
  for (const page of pages) {
    const key = String(page.url ?? '').replace(/\/$/, '')
    if (seenUrl.has(key)) continue
    seenUrl.add(key)
    unique.push(page)
  }
  pages = unique
  const issues = []
  for (const page of pages) {
    if (page.status !== 200 || page.error !== undefined) {
      issues.push({
        severity: 'warn',
        code: 'S000',
        message: `抓取失败：${page.error ?? `HTTP ${page.status}`}`,
        advice: '稍后重试；持续失败说明站点对爬虫或本机 IP 有限制',
        url: page.url,
      })
      continue
    }
    issues.push(...pageIssues(page))
  }
  const seen = new Map()
  for (const page of pages) {
    if (page.status !== 200 || page.title === '') continue
    const list = seen.get(page.title) ?? []
    list.push(page.url)
    seen.set(page.title, list)
  }
  for (const [title, urls] of seen) {
    if (urls.length < 2) continue
    for (const url of urls) {
      issues.push({
        severity: 'error',
        code: 'S013',
        message: `标题与其它 ${urls.length - 1} 个页面重复`,
        advice: '为每个商品写独立标题；重复标题会互相稀释排名',
        url,
        detail: title.slice(0, 80),
      })
    }
  }
  const contentIssues = issues.filter((issue) => issue.code !== 'S000')
  const unreachable = issues.length - contentIssues.length
  const errors = contentIssues.filter((issue) => issue.severity === 'error').length
  const warns = contentIssues.filter((issue) => issue.severity === 'warn').length
  const infos = contentIssues.filter((issue) => issue.severity === 'info').length
  // 抓取失败（多为 CDN 限流）不计入评分，否则一轮限流就能把分数打到 0
  const score = Math.max(0, Math.min(100, 100 - errors * 8 - warns * 3 - infos))
  return {
    pages,
    issues,
    summary: { errors, warns, infos, score, pages: pages.length, unreachable },
  }
}

/** 顺序抓取，页间留间隔；失败页面只记一条 S000，不伪装成内容问题。 */
export async function runAudit(urls, { concurrency = 1, intervalMs = 1200, onProgress } = {}) {
  const pages = []
  let cursor = 0
  const runners = Array.from({ length: Math.min(concurrency, urls.length) }, async () => {
    while (cursor < urls.length) {
      const index = cursor
      cursor += 1
      const url = urls[index]
      try {
        const response = await fetchText(url)
        if (response.status !== 200) {
          pages.push({ url, status: response.status, error: `HTTP ${response.status}` })
        } else {
          pages.push({ status: response.status, ...analyzePage(response.text, url) })
        }
      } catch (cause) {
        pages.push({ url, status: 0, error: cause instanceof Error ? cause.message : String(cause) })
      }
      if (typeof onProgress === 'function') onProgress({ done: index + 1, total: urls.length, url })
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    }
  })
  await Promise.all(runners)
  pages.sort((left, right) => String(left.url).localeCompare(String(right.url)))
  return buildAudit(pages)
}
