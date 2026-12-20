/** GEO 审计报告工作表。 */
const ISSUE_COLUMNS = [
  { header: '级别', width: 8 },
  { header: '代码', width: 8 },
  { header: '页面', width: 50 },
  { header: '问题', width: 40 },
  { header: '建议', width: 46 },
]

const PAGE_COLUMNS = [
  { header: 'URL', width: 56 },
  { header: 'Product', width: 9 },
  { header: '缺字段', width: 30 },
  { header: 'FAQ', width: 7 },
  { header: '问答标题', width: 9 },
  { header: '规格表', width: 8 },
  { header: '首段词数', width: 9 },
  { header: '状态', width: 7 },
]

const CRAWLER_COLUMNS = [
  { header: '爬虫', width: 18 },
  { header: '厂商', width: 12 },
  { header: '用途', width: 16 },
  { header: '状态', width: 12 },
  { header: '说明', width: 40 },
]

const STATUS_LABEL = { allowed: '允许', blocked: '禁止', unspecified: '未声明' }

export function buildGeoSheets(audit, meta) {
  const summaryRows = [
    ['审计时间', { date: new Date(meta.startedAt) }],
    ['站点', meta.origin],
    ['评分', audit.summary.score],
    ['页面数', audit.summary.pages],
    ['被禁止的 AI 爬虫', audit.summary.blockedAgents],
    ['缺 Product 结构化数据', audit.summary.missingProductSchema],
    ['缺 FAQ', audit.summary.missingFaq],
    ['错误', audit.summary.errors],
    ['警告', audit.summary.warns],
    ['建议', audit.summary.infos],
    ['说明', { text: 'GEO 没有行业标准；本报告只度量「可被抓取、可被理解、可被引用」的工程事实。', style: 'wrap' }],
  ]

  const crawlerRows = audit.crawlers.map((crawler) => [
    crawler.agent,
    crawler.vendor,
    crawler.purpose,
    STATUS_LABEL[crawler.status] ?? crawler.status,
    crawler.note,
  ])

  const pageRows = audit.pages.map((page) => [
    page.url,
    page.status === 200 ? (page.hasProductSchema ? '有' : '无') : '',
    Array.isArray(page.productFieldsMissing) ? page.productFieldsMissing.join(', ') : '',
    page.status === 200 ? (page.hasFaqSchema ? '有' : '无') : '',
    page.questionHeadings ?? '',
    page.specTables ?? '',
    page.firstParagraphWords ?? '',
    page.status ?? '',
  ])

  const issueRows = audit.issues.map((issue) => [
    { error: '错误', warn: '警告', info: '建议' }[issue.severity] ?? issue.severity,
    issue.code,
    issue.url,
    issue.message,
    { text: issue.advice, style: 'wrap' },
  ])

  return [
    { name: '汇总', columns: [{ header: '项', width: 22 }, { header: '值', width: 52 }], rows: summaryRows, selected: true },
    { name: 'AI 爬虫', columns: CRAWLER_COLUMNS, rows: crawlerRows },
    { name: '页面', columns: PAGE_COLUMNS, rows: pageRows },
    { name: '问题', columns: ISSUE_COLUMNS, rows: issueRows },
  ]
}

export { CRAWLER_COLUMNS, ISSUE_COLUMNS, PAGE_COLUMNS }
