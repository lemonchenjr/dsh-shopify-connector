/**
 * SEO 审计报告：三张表 —— 汇总、问题、页面。
 */
const ISSUE_COLUMNS = [
  { header: '级别', width: 8 },
  { header: '代码', width: 8 },
  { header: '页面', width: 52 },
  { header: '问题', width: 34 },
  { header: '建议', width: 46 },
]

const PAGE_COLUMNS = [
  { header: 'URL', width: 58 },
  { header: '标题', width: 46 },
  { header: '标题长度', width: 10 },
  { header: '描述长度', width: 10 },
  { header: 'H1', width: 6 },
  { header: '图片', width: 8 },
  { header: '缺 alt', width: 8 },
  { header: '结构化数据', width: 22 },
  { header: '词数', width: 8 },
  { header: '内链', width: 8 },
  { header: '状态', width: 8 },
]

function severityLabel(value) {
  return { error: '错误', warn: '警告', info: '建议' }[value] ?? value
}

export function buildSeoSheets(audit, meta) {
  const summaryRows = [
    ['审计时间', { date: new Date(meta.startedAt) }],
    ['站点', meta.origin],
    ['页面数', audit.pages.length],
    ['评分', audit.summary.score],
    ['错误', audit.summary.errors],
    ['警告', audit.summary.warns],
    ['建议', audit.summary.infos],
    ['抓取失败', audit.summary.unreachable ?? 0],
    ['抓取方式', 'sitemap + 页面 HTML（只读）'],
    ['说明', { text: '评分 = 100 - 错误×8 - 警告×3 - 建议×1，仅作趋势参考。', style: 'wrap' }],
  ]

  const issueRows = audit.issues.map((issue) => [
    severityLabel(issue.severity),
    issue.code,
    issue.url,
    issue.message,
    { text: issue.advice, style: 'wrap' },
  ])

  const pageRows = audit.pages.map((page) => {
    const types = Array.isArray(page.jsonLdTypes) ? page.jsonLdTypes : []
    return [
      page.url,
      page.title ?? '',
      page.titleLength ?? 0,
      page.descriptionLength ?? 0,
      page.h1Count ?? 0,
      page.images ?? 0,
      page.missingAlt ?? 0,
      types.length === 0 ? '' : types.join(', '),
      page.wordCount ?? 0,
      page.internalLinks ?? 0,
      page.status ?? '',
    ]
  })

  return [
    { name: '汇总', columns: [{ header: '项', width: 18 }, { header: '值', width: 52 }], rows: summaryRows, selected: true },
    { name: '问题', columns: ISSUE_COLUMNS, rows: issueRows },
    { name: '页面', columns: PAGE_COLUMNS, rows: pageRows },
  ]
}

export { ISSUE_COLUMNS, PAGE_COLUMNS }
