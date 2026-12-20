/** 后台只读审计报告：汇总 / 问题 / 数据来源。 */
const ISSUE_COLUMNS = [
  { header: '类型', width: 8 },
  { header: '级别', width: 8 },
  { header: '代码', width: 8 },
  { header: '页面', width: 40 },
  { header: '问题', width: 46 },
  { header: '建议', width: 46 },
]

const SUMMARY_COLUMNS = [
  { header: '项', width: 26 },
  { header: '值', width: 56 },
]

const DATA_COLUMNS = [
  { header: '数据', width: 30 },
  { header: '值', width: 60 },
]

export function buildAuditSheets(audit, meta) {
  const seo = audit.seo.summary
  const geo = audit.geo.summary
  const theme = audit.theme ?? {}

  const summaryRows = [
    ['审计时间', { date: new Date(meta.startedAt) }],
    ['站点', meta.origin],
    ['数据来源', 'Shopify Admin API（只读），不抓取页面'],
    ['SEO 评分', seo.score],
    ['SEO 错误 / 警告 / 建议', `${seo.errors} / ${seo.warns} / ${seo.infos}`],
    ['GEO 评分', geo.score],
    ['GEO 警告 / 建议', `${geo.warns} / ${geo.infos}`],
    ['商品数', audit.counts.products],
    ['集合数', audit.counts.collections],
    ['页面数', audit.counts.pages],
    ['跳转规则数', audit.counts.redirects === null ? '不可读' : audit.counts.redirects],
    ['图片 alt 覆盖率', `${Math.round((seo.imageAltCoverage ?? 1) * 100)}%`],
    ['在售主题', theme.theme ?? ''],
    ['主题含 Product JSON-LD', theme.hasProductJsonLd ? '是' : '否'],
    ['主题含 FAQ JSON-LD', theme.hasFaqJsonLd ? '是' : '否'],
    ['主题含 canonical', theme.hasCanonical ? '是' : '否'],
    ['主题含 H1', theme.hasH1 ? '是' : '否'],
    ['robots 禁止的 AI 爬虫', (theme.blockedAgents ?? []).join('、') || '无'],
    ['说明', { text: '后台数据看不到渲染结果（实际 title、H1 数量、canonical 值、JSON-LD 输出）；这类问题只能通过抓取页面验证。', style: 'wrap' }],
  ]

  const issueRows = []
  for (const issue of audit.seo.issues) {
    issueRows.push(['SEO', { error: '错误', warn: '警告', info: '建议' }[issue.severity] ?? issue.severity, issue.code, issue.url, { text: issue.message, style: 'wrap' }, { text: issue.advice, style: 'wrap' }])
  }
  for (const issue of audit.geo.issues) {
    issueRows.push(['GEO', { error: '错误', warn: '警告', info: '建议' }[issue.severity] ?? issue.severity, issue.code, issue.url, { text: issue.message, style: 'wrap' }, { text: issue.advice, style: 'wrap' }])
  }

  const dataRows = [
    ['商品', audit.counts.products],
    ['集合', audit.counts.collections],
    ['页面', audit.counts.pages],
    ['跳转规则', audit.counts.redirects === null ? '不可读' : audit.counts.redirects],
    ['主题资产读取', theme.theme === '' ? '失败' : `成功（${theme.theme}）`],
    ['robots.txt.liquid', theme.robots === '' ? '无自定义' : '已读取'],
    ['JSON-LD snippet 数', (theme.snippets ?? []).length],
    ['读取警告', (audit.warnings ?? []).join('；') || '无'],
    ['限制', { text: '只读；不修改商品、页面、主题。渲染层问题需抓页面验证。', style: 'wrap' }],
  ]

  return [
    { name: '汇总', columns: SUMMARY_COLUMNS, rows: summaryRows, selected: true },
    { name: '问题', columns: ISSUE_COLUMNS, rows: issueRows },
    { name: '数据来源', columns: DATA_COLUMNS, rows: dataRows },
  ]
}
