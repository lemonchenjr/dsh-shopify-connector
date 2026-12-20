/**
 * GEO（生成式引擎优化）审计：AI 爬虫可达性、结构化数据完整度、可引用性缺口，
 * 以及 llms.txt 草稿生成。
 *
 * 只读站点前台；不修改 robots.txt，也不改主题。
 */
import { fetchText, sitemapUrls } from './seo.js'

const AI_AGENTS = [
  { agent: 'GPTBot', vendor: 'OpenAI', purpose: '训练抓取' },
  { agent: 'OAI-SearchBot', vendor: 'OpenAI', purpose: '搜索索引' },
  { agent: 'ChatGPT-User', vendor: 'OpenAI', purpose: '用户触发访问' },
  { agent: 'ClaudeBot', vendor: 'Anthropic', purpose: '训练/索引' },
  { agent: 'PerplexityBot', vendor: 'Perplexity', purpose: '索引' },
  { agent: 'Google-Extended', vendor: 'Google', purpose: 'Gemini 训练' },
  { agent: 'CCBot', vendor: 'Common Crawl', purpose: '公共语料' },
  { agent: 'Bytespider', vendor: 'ByteDance', purpose: '训练' },
]

/** 解析 robots.txt 的 User-agent 分组。 */
export function parseRobots(text) {
  const groups = []
  let current = null
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (line === '') continue
    const match = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line)
    if (match === null) continue
    const field = match[1].toLowerCase()
    const value = match[2].trim()
    if (field === 'user-agent') {
      if (current === null || current.rules.length > 0) {
        current = { agents: [], rules: [] }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      continue
    }
    if (current === null) continue
    if (field === 'allow' || field === 'disallow') current.rules.push({ type: field, path: value })
  }
  const sitemaps = []
  for (const raw of String(text).split(/\r?\n/)) {
    const match = /^\s*sitemap\s*:\s*(\S+)/i.exec(raw)
    if (match !== null) sitemaps.push(match[1])
  }
  return { groups, sitemaps }
}

function rulesFor(robots, agentName) {
  const name = agentName.toLowerCase()
  let best = null
  for (const group of robots.groups) {
    if (group.agents.includes(name)) {
      best = group
      break
    }
  }
  if (best === null) {
    best = robots.groups.find((group) => group.agents.includes('*')) ?? null
  }
  return best
}

/** 每个 AI 爬虫当前是否可抓。 */
export function checkAiCrawlers(robots) {
  return AI_AGENTS.map((item) => {
    const group = rulesFor(robots, item.agent)
    if (group === null) {
      return { ...item, status: 'unspecified', blocked: [], note: '未声明，按默认允许' }
    }
    const blocked = group.rules
      .filter((rule) => rule.type === 'disallow' && rule.path === '/')
      .map((rule) => rule.path)
    const matchedDirectly = group.agents.includes(item.agent.toLowerCase())
    return {
      ...item,
      status: blocked.length > 0 ? 'blocked' : 'allowed',
      blocked,
      note: matchedDirectly ? '有独立规则' : '沿用 * 规则',
    }
  })
}

function collectJsonLd(html) {
  const objects = []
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
        objects.push(node)
        if (Array.isArray(node['@graph'])) node['@graph'].forEach(visit)
      }
      visit(parsed)
    } catch {
      objects.push({ '@type': 'invalid-json' })
    }
  }
  return objects
}

function typeOf(object) {
  const value = object['@type']
  return Array.isArray(value) ? value.map(String) : value === undefined ? [] : [String(value)]
}

/** 单页 GEO 事实。 */
export function analyzeGeoPage(html, url) {
  const objects = collectJsonLd(html)
  const product = objects.find((object) => typeOf(object).includes('Product'))
  const faq = objects.find((object) => typeOf(object).includes('FAQPage'))
  const fieldsMissing = []
  if (product === undefined) {
    fieldsMissing.push('Product')
  } else {
    const offers = Array.isArray(product.offers) ? product.offers[0] : product.offers
    if (typeof product.name !== 'string' || product.name === '') fieldsMissing.push('name')
    if (offers === undefined || offers === null) fieldsMissing.push('offers')
    else {
      if (offers.price === undefined) fieldsMissing.push('offers.price')
      if (offers.availability === undefined) fieldsMissing.push('offers.availability')
    }
    if (product.image === undefined) fieldsMissing.push('image')
    if (product.sku === undefined) fieldsMissing.push('sku')
    if (product.brand === undefined) fieldsMissing.push('brand')
  }

  const headings = [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)].map((match) =>
    match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
  const questions = headings.filter((heading) => /\?$/.test(heading) || /^(how|what|why|which|is|are|can|does|do)\b/i.test(heading)).length
  const tables = (html.match(/<table[\s>]/gi) ?? []).length
  const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((text) => text.length > 40)
  const firstParagraphWords = paragraphs.length === 0
    ? 0
    : paragraphs[0].split(/\s+/).filter((word) => word.length > 1).length

  return {
    url,
    hasProductSchema: product !== undefined,
    productFieldsMissing: fieldsMissing,
    hasFaqSchema: faq !== undefined,
    questionHeadings: questions,
    specTables: tables,
    firstParagraphWords,
    jsonLdTypes: [...new Set(objects.flatMap(typeOf))].filter((type) => type !== 'invalid-json'),
  }
}

/** 问题判定 + 评分。 */
export function buildGeoAudit(pages, crawlers, robotsPresent) {
  const issues = []
  const push = (severity, code, message, advice, url) => issues.push({ severity, code, message, advice, url })

  if (!robotsPresent) {
    push('warn', 'G001', '站点没有 robots.txt 或不可读', '补一份显式声明 AI 爬虫策略', '')
  }
  for (const crawler of crawlers) {
    if (crawler.status === 'blocked') {
      push('warn', 'G002', `${crawler.agent} 被 robots.txt 禁止抓取`, '如果希望被 AI 引用，放开该 UA', '')
    }
  }

  for (const page of pages) {
    if (page.status !== 200) {
      push('info', 'G000', `抓取失败：${page.error ?? `HTTP ${page.status}`}`, '稍后重试', page.url)
      continue
    }
    if (!page.hasProductSchema) {
      push('warn', 'G003', '缺少 Product 结构化数据', '输出 Product + Offer JSON-LD，含价格与库存状态', page.url)
    } else if (page.productFieldsMissing.length > 0) {
      push('warn', 'G004', `Product 结构化数据缺：${page.productFieldsMissing.join('、')}`, '补齐 name/offers.price/offers.availability/image/sku/brand', page.url)
    }
    if (!page.hasFaqSchema && page.questionHeadings < 2) {
      push('info', 'G005', '没有 FAQ 结构化数据，也几乎没有问答式小标题', '每个商品补 3 条真实问题（运费、保修、适用场景）', page.url)
    }
    if (page.specTables === 0) {
      push('info', 'G006', '页面没有规格表', '把功率/重量/尺寸/认证做成表格，AI 更易摘取', page.url)
    }
    if (page.firstParagraphWords > 0 && page.firstParagraphWords < 30) {
      push('info', 'G007', `首段偏短（${page.firstParagraphWords} 词）`, '首段直接回答「这是什么、适合谁、多少钱」', page.url)
    }
  }

  const errors = issues.filter((issue) => issue.severity === 'error').length
  const warns = issues.filter((issue) => issue.severity === 'warn').length
  const infos = issues.filter((issue) => issue.severity === 'info').length
  const score = Math.max(0, Math.min(100, 100 - warns * 4 - infos))
  return {
    pages,
    crawlers,
    issues,
    summary: {
      score,
      pages: pages.length,
      blockedAgents: crawlers.filter((crawler) => crawler.status === 'blocked').length,
      missingProductSchema: pages.filter((page) => page.status === 200 && !page.hasProductSchema).length,
      missingFaq: pages.filter((page) => page.status === 200 && !page.hasFaqSchema).length,
      errors,
      warns,
      infos,
    },
  }
}

/** 抓 robots.txt + sitemap 首页/商品页，跑一次 GEO 审计。 */
export async function runGeoAudit(origin, { limit = 12, concurrency = 1, intervalMs = 1200, onProgress } = {}) {
  const robotsResponse = await fetchText(`${origin}/robots.txt`, { retries: 1 })
  const robotsPresent = robotsResponse.status === 200 && robotsResponse.text.trim() !== ''
  const robots = parseRobots(robotsPresent ? robotsResponse.text : '')
  const crawlers = checkAiCrawlers(robotsPresent ? robots : { groups: [], sitemaps: [] })

  const urls = [origin]
  const sitemapIndex = robots.sitemaps.find((url) => /sitemap\.xml/.test(url)) ?? `${origin}/sitemap.xml`
  const index = await fetchText(sitemapIndex)
  if (index.status === 200) {
    const children = [...index.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)]
      .map((match) => match[1].replace(/&amp;/g, '&'))
      .filter((url) => /sitemap_products/.test(url))
    for (const child of children) {
      const sub = await fetchText(child)
      if (sub.status !== 200) continue
      for (const url of sitemapUrls(sub.text)) {
        if (url !== origin && url !== `${origin}/`) urls.push(url)
      }
    }
  }

  const list = [...new Set(urls)].slice(0, limit)
  const pages = []
  let done = 0
  for (const url of list) {
    try {
      const response = await fetchText(url)
      if (response.status !== 200) {
        pages.push({ url, status: response.status, error: `HTTP ${response.status}` })
      } else {
        pages.push({ status: 200, ...analyzeGeoPage(response.text, url) })
      }
    } catch (cause) {
      pages.push({ url, status: 0, error: cause instanceof Error ? cause.message : String(cause) })
    }
    done += 1
    if (typeof onProgress === 'function') onProgress({ done, total: list.length, url })
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  return buildGeoAudit(pages, crawlers, robotsPresent)
}

/** 生成 llms.txt 草稿。 */
export function buildLlmsTxt({ origin, summary, categories, products, generatedAt }) {
  const lines = []
  lines.push(`# ${origin.replace(/^https?:\/\//, '')}`)
  lines.push('')
  if (summary !== '') lines.push(`> ${summary}`)
  lines.push('')
  lines.push('## Categories')
  for (const category of categories) {
    lines.push(`- [${category.title}](${category.url})${category.note === '' ? '' : `: ${category.note}`}`)
  }
  lines.push('')
  lines.push('## Products')
  for (const product of products) {
    lines.push(`- [${product.title}](${product.url})${product.note === '' ? '' : `: ${product.note}`}`)
  }
  lines.push('')
  lines.push('## Notes')
  lines.push(`- Generated by Shopify connector on ${generatedAt}`)
  lines.push('- Plain facts only; prices and stock change, verify on the product page.')
  return lines.join('\n')
}
