/**
 * 后台只读审计：只使用 Admin API 能拿到的数据，不抓取页面。
 *
 * 数据来源：
 *  - products / collections / pages / urlRedirects（GraphQL）
 *  - 主题资产：layout/theme.liquid、robots.txt.liquid、含 jsonld/schema 的 snippet（REST assets）
 *
 * 原则：只读；不修改商品、页面、主题；拿不到的不假装拿到。
 */
import { listAssets, listThemes } from './themes.js'

const TITLE_MIN = 30
const TITLE_MAX = 60
const DESC_MIN = 70
const DESC_MAX = 160

const PRODUCTS_QUERY = `query Products($cursor: String) {
  products(first: 100, after: $cursor) {
    nodes {
      id title handle status vendor productType tags
      descriptionHtml
      seo { title description }
      media(first: 50) { nodes { alt ... on MediaImage { image { url } } } }
      variants(first: 50) { nodes { sku price inventoryQuantity } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

const COLLECTIONS_QUERY = `query Collections($cursor: String) {
  collections(first: 100, after: $cursor) {
    nodes { id title handle descriptionHtml seo { title description } }
    pageInfo { hasNextPage endCursor }
  }
}`

const PAGES_QUERY = `query Pages($cursor: String) {
  pages(first: 100, after: $cursor) {
    nodes {
      id title handle bodySummary
      metafields(first: 10, namespace: "global") { nodes { key value } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

const AI_AGENTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot', 'Bytespider']

const AI_AGENT_META = [
  { agent: 'GPTBot', vendor: 'OpenAI', purpose: '训练抓取' },
  { agent: 'OAI-SearchBot', vendor: 'OpenAI', purpose: '搜索索引' },
  { agent: 'ChatGPT-User', vendor: 'OpenAI', purpose: '用户触发访问' },
  { agent: 'ClaudeBot', vendor: 'Anthropic', purpose: '训练/索引' },
  { agent: 'PerplexityBot', vendor: 'Perplexity', purpose: '索引' },
  { agent: 'Google-Extended', vendor: 'Google', purpose: 'Gemini 训练' },
  { agent: 'CCBot', vendor: 'Common Crawl', purpose: '公共语料' },
  { agent: 'Bytespider', vendor: 'ByteDance', purpose: '训练' },
]

function textOf(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function wordCount(text) {
  return text.split(/\s+/).filter((word) => word.length > 1).length
}

async function paginate(query, pick) {
  const items = []
  let cursor = null
  for (let page = 0; page < 40; page += 1) {
    const data = await query(cursor)
    const connection = pick(data)
    if (connection === undefined || connection === null) break
    for (const node of connection.nodes ?? []) items.push(node)
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }
  return items
}

/** 读取主题里与 SEO/GEO 相关的资产，只读。 */
async function readThemeFacts(client) {
  const facts = {
    theme: '',
    themeLiquid: '',
    robots: '',
    snippets: [],
    hasCanonical: false,
    hasH1: false,
    hasProductJsonLd: false,
    hasFaqJsonLd: false,
    blockedAgents: [],
  }
  try {
    const themes = await listThemes(client)
    const main = themes.find((theme) => theme.role === 'main') ?? themes[0]
    if (main === undefined) return facts
    facts.theme = main.name
    const assets = await listAssets(client, main.id)
    const keys = new Set(assets.map((asset) => String(asset.key ?? '')))
    const read = async (key) => {
      const data = await client.rest(
        `themes/${main.id}/assets.json?asset[key]=${encodeURIComponent(key)}&fields=key,value`,
      )
      return String(data.asset?.value ?? '')
    }
    if (keys.has('layout/theme.liquid')) facts.themeLiquid = await read('layout/theme.liquid')
    if (keys.has('robots.txt.liquid')) facts.robots = await read('robots.txt.liquid')
    const snippetKeys = [...keys].filter((key) => /jsonld|json-ld|schema|structured/i.test(key)).slice(0, 5)
    for (const key of snippetKeys) {
      try {
        facts.snippets.push(await read(key))
      } catch {
        /* 单个 snippet 读取失败不影响整体 */
      }
    }
    const haystack = [facts.themeLiquid, ...facts.snippets].join('\n')
    facts.hasCanonical = /rel\s*=\s*["']canonical["']/i.test(haystack)
    facts.hasH1 = /<h1[\s>]/i.test(haystack)
    facts.hasProductJsonLd = /"Product"|'Product'|@type["']?\s*:\s*\[?"?Product/i.test(haystack)
    facts.hasFaqJsonLd = /FAQPage/i.test(haystack)
    if (facts.robots !== '') {
      for (const agent of AI_AGENTS) {
        const block = new RegExp(`User-agent:\\s*${agent}[\\s\\S]{0,400}?Disallow:\\s*/\\s*(?:\\n|$)`, 'i')
        if (block.test(facts.robots)) facts.blockedAgents.push(agent)
      }
    }
  } catch {
    /* 主题读取失败（无权限/接口变动）时留空，不阻断审计 */
  }
  return facts
}

export async function fetchAdminData(client) {
  const data = {
    products: [],
    collections: [],
    pages: [],
    redirects: null,
    theme: null,
    warnings: [],
  }
  data.products = await paginate(
    (cursor) => client.graphql(PRODUCTS_QUERY, { cursor }),
    (result) => result.products,
  )
  data.collections = await paginate(
    (cursor) => client.graphql(COLLECTIONS_QUERY, { cursor }),
    (result) => result.collections,
  )
  data.pages = await paginate(
    (cursor) => client.graphql(PAGES_QUERY, { cursor }),
    (result) => result.pages,
  )
  try {
    const result = await client.graphql('query { urlRedirects(first: 1) { nodes { id } } }', {})
    data.redirects = (result.urlRedirects?.nodes ?? []).length
  } catch (cause) {
    data.warnings.push(`跳转规则不可读（可能缺 read_online_store_navigation）：${cause instanceof Error ? cause.message : String(cause)}`)
  }
  data.theme = await readThemeFacts(client)
  return data
}

/** 把数据跑成问题清单。 */
export function buildAdminAudit(data) {
  const seoIssues = []
  const geoIssues = []
  const seo = (severity, code, message, advice, url = '') => seoIssues.push({ severity, code, message, advice, url })
  const geo = (severity, code, message, advice, url = '') => geoIssues.push({ severity, code, message, advice, url })

  const titleMap = new Map()
  let imageTotal = 0
  let imageMissingAlt = 0

  for (const product of data.products) {
    const url = `/products/${product.handle}`
    const seoTitle = String(product.seo?.title ?? '').trim()
    const seoDesc = String(product.seo?.description ?? '').trim()
    const bodyWords = wordCount(textOf(product.descriptionHtml))

    if (seoTitle === '') seo('warn', 'S101', '商品缺少 SEO 标题', '在商品 SEO 标题里填写 30–60 字符', url)
    else if (seoTitle.length < TITLE_MIN) seo('warn', 'S102', `SEO 标题偏短（${seoTitle.length} 字符）`, `补到 ${TITLE_MIN}–${TITLE_MAX} 字符`, url)
    else if (seoTitle.length > TITLE_MAX) seo('warn', 'S103', `SEO 标题偏长（${seoTitle.length} 字符）`, '压到 60 字符内', url)

    if (seoDesc === '') seo('warn', 'S104', '商品缺少 SEO 描述', '填写 70–160 字符的描述', url)
    else if (seoDesc.length < DESC_MIN) seo('warn', 'S105', `SEO 描述偏短（${seoDesc.length} 字符）`, `补到 ${DESC_MIN}–${DESC_MAX} 字符`, url)
    else if (seoDesc.length > DESC_MAX) seo('warn', 'S106', `SEO 描述偏长（${seoDesc.length} 字符）`, '压到 160 字符内', url)

    if (bodyWords < 120) seo('warn', 'S107', `商品描述偏短（约 ${bodyWords} 词）`, '补充规格、场景与售后说明', url)

    const media = product.media?.nodes ?? []
    const missing = media.filter((node) => String(node.alt ?? '').trim() === '').length
    imageTotal += media.length
    imageMissingAlt += missing
    if (media.length > 0 && missing / media.length > 0.2) {
      seo('warn', 'S108', `图片 alt 缺失 ${missing}/${media.length}`, '给主图与详情图补 alt', url)
      geo('info', 'G108', `图片 alt 缺失 ${missing}/${media.length}，AI 难以理解图片`, '补 alt 有助于结构化数据完整', url)
    }

    if (!/^[a-z0-9][a-z0-9-]*$/.test(String(product.handle ?? ''))) {
      seo('warn', 'S109', `handle 不合规：${product.handle}`, '只用小写字母、数字、连字符', url)
    }

    const variants = product.variants?.nodes ?? []
    if (variants.length === 0) {
      seo('error', 'S110', '商品没有变体', '至少保留一个变体', url)
    }
    const variantMissing = variants.filter((variant) => !variant.sku || Number(variant.price ?? 0) <= 0)
    if (variantMissing.length > 0) {
      seo('info', 'S111', `${variantMissing.length} 个变体缺 SKU 或价格为 0`, '补齐后 AI 与比价工具才能识别', url)
    }

    const title = String(product.title ?? '').trim()
    if (title !== '') {
      const list = titleMap.get(title) ?? []
      list.push(url)
      titleMap.set(title, list)
    }

    // GEO：结构化数据素材
    const missingFields = []
    if (variantMissing.length === variants.length) missingFields.push('sku/price')
    if (String(product.vendor ?? '').trim() === '') missingFields.push('brand')
    if (media.length === 0) missingFields.push('image')
    if (missingFields.length > 0) {
      geo('warn', 'G101', `结构化数据缺素材：${missingFields.join('、')}`, '补品牌、图片、SKU 与价格', url)
    }
  }

  for (const [title, urls] of titleMap) {
    if (urls.length < 2) continue
    for (const url of urls) {
      seo('error', 'S112', `标题与其它 ${urls.length - 1} 个商品重复`, '每个商品写独立标题', url, title)
    }
  }

  for (const collection of data.collections) {
    const url = `/collections/${collection.handle}`
    if (String(collection.seo?.title ?? '').trim() === '') seo('warn', 'S113', '集合缺少 SEO 标题', '补 30–60 字符标题', url)
    if (String(collection.seo?.description ?? '').trim() === '') seo('warn', 'S114', '集合缺少 SEO 描述', '补 70–160 字符描述', url)
    if (wordCount(textOf(collection.descriptionHtml)) < 40) seo('info', 'S115', '集合描述偏短', '写清这个分类卖什么、适合谁', url)
  }

  for (const page of data.pages) {
    const url = `/pages/${page.handle}`
    const metas = page.metafields?.nodes ?? []
    const metaValue = (key) => String(metas.find((item) => item.key === key)?.value ?? '').trim()
    const pageTitle = metaValue('title_tag')
    const pageDesc = metaValue('description_tag')
    if (pageTitle === '') seo('warn', 'S116', '页面没有单独的 SEO 标题（沿用页面标题）', '需要时在页面 metafield 里设置 title_tag', url)
    if (pageDesc === '') seo('warn', 'S117', '页面缺少 SEO 描述', '在 metafield 里设置 description_tag', url)
    if (wordCount(textOf(page.bodySummary)) < 30 && wordCount(textOf(page.bodySummary)) > 0) {
      seo('info', 'S118', '页面内容偏短', '补充正文', url)
    }
  }

  if (data.redirects === 0) seo('info', 'S119', '没有任何跳转规则', '改过 handle 的旧链接需要 301', '')

  const theme = data.theme ?? {}
  const crawlers = AI_AGENT_META.map((meta) => {
    const blocked = (theme.blockedAgents ?? []).includes(meta.agent)
    return {
      ...meta,
      status: blocked ? 'blocked' : theme.robots !== '' && theme.robots !== undefined ? 'allowed' : 'unspecified',
      note: theme.robots !== '' && theme.robots !== undefined
        ? (blocked ? 'robots.txt.liquid 里 Disallow: /' : '未禁止')
        : '主题未自定义 robots.txt',
    }
  })
  if (theme.theme !== '') {
    if (!theme.hasProductJsonLd) geo('warn', 'G103', '主题里未发现 Product 结构化数据', '在商品模板输出 Product + Offer JSON-LD', '')
    if (!theme.hasFaqJsonLd) geo('info', 'G104', '主题里未发现 FAQPage 结构化数据', '商品页补 3 条真实 FAQ', '')
    if (!theme.hasCanonical) geo('warn', 'G105', '主题里未发现 canonical 输出', '在 theme.liquid 输出自引用 canonical', '')
    if (!theme.hasH1) geo('warn', 'G106', '主题里未发现 H1 模板', '商品标题应作为唯一 H1', '')
    for (const agent of theme.blockedAgents ?? []) {
      geo('warn', 'G107', `robots.txt.liquid 禁止 ${agent}`, '如果希望被 AI 引用，放开该 UA', '')
    }
    if ((theme.blockedAgents ?? []).length === 0 && theme.robots === '') {
      geo('info', 'G109', '没有自定义 robots.txt.liquid（使用默认策略）', '默认策略通常允许 AI 抓取', '')
    }
  } else {
    geo('info', 'G110', '主题资产未读取（权限或接口不可用）', '检查 write_themes / read_themes 权限', '')
  }

  const count = (issues) => ({
    errors: issues.filter((issue) => issue.severity === 'error').length,
    warns: issues.filter((issue) => issue.severity === 'warn').length,
    infos: issues.filter((issue) => issue.severity === 'info').length,
  })

  const seoCount = count(seoIssues)
  const geoCount = count(geoIssues)
  const entities = Math.max(1, data.products.length + data.collections.length + data.pages.length)
  // 后台审计覆盖全量实体，问题数会随数量上升，所以按「每个实体的平均扣分」折算，避免大店直接 0 分
  const seoPenalty = seoCount.errors * 8 + seoCount.warns * 3 + seoCount.infos
  const seoScore = Math.max(0, Math.min(100, Math.round(100 - (seoPenalty / entities) * 12)))
  const geoPenalty = geoCount.warns * 4 + geoCount.infos
  const geoScore = Math.max(0, Math.min(100, Math.round(100 - (geoPenalty / entities) * 12)))

  return {
    seo: {
      issues: seoIssues,
      summary: {
        ...seoCount,
        score: seoScore,
        pages: data.products.length + data.collections.length + data.pages.length,
        products: data.products.length,
        collections: data.collections.length,
        pagesCount: data.pages.length,
        imageAltCoverage: imageTotal === 0 ? 1 : (imageTotal - imageMissingAlt) / imageTotal,
      },
    },
    geo: {
      issues: geoIssues,
      summary: {
        ...geoCount,
        score: geoScore,
        pages: data.products.length,
        blockedAgents: crawlers.filter((crawler) => crawler.status === 'blocked').length,
        missingProductSchema: theme.hasProductJsonLd === false ? 1 : 0,
        missingFaq: theme.hasFaqJsonLd === false ? 1 : 0,
      },
    },
    crawlers,
    theme,
    counts: {
      products: data.products.length,
      collections: data.collections.length,
      pages: data.pages.length,
      redirects: data.redirects,
    },
    warnings: data.warnings,
  }
}

export async function runAdminAudit(client) {
  const data = await fetchAdminData(client)
  const audit = buildAdminAudit(data)
  return { data, ...audit }
}
