/** 对账报告工作表：汇总 / 明细 / 参数。 */
const SUMMARY_COLUMNS = [
  { header: 'SKU', width: 22 },
  { header: '商品', width: 44 },
  { header: '销量', width: 8 },
  { header: '销售额', width: 12 },
  { header: '退款', width: 11 },
  { header: '净销售额', width: 12 },
  { header: '运费收入', width: 11 },
  { header: '运费成本', width: 11 },
  { header: '手续费', width: 11 },
  { header: '商品成本', width: 11 },
  { header: '毛利', width: 12 },
  { header: '毛利率', width: 9 },
]

const DETAIL_COLUMNS = [
  { header: '订单号', width: 14 },
  { header: '日期', width: 18 },
  { header: 'SKU', width: 22 },
  { header: '商品', width: 40 },
  { header: '数量', width: 8 },
  { header: '单价', width: 10 },
  { header: '金额', width: 11 },
  { header: '分摊退款', width: 11 },
  { header: '分摊手续费', width: 12 },
]

const PARAM_COLUMNS = [
  { header: '项', width: 22 },
  { header: '值', width: 56 },
]

function money(value) {
  return value === null || value === undefined ? '' : { money: Math.round(Number(value) * 100) / 100 }
}

function percent(value) {
  return value === null || value === undefined ? '' : `${value}%`
}

export function buildReconcileSheets(report, meta) {
  const summaryRows = report.rows.map((row) => [
    row.sku,
    row.title,
    row.quantity,
    money(row.sales),
    money(row.refund),
    money(row.net),
    money(row.shippingRevenue),
    money(row.shippingCost),
    money(row.fee),
    row.cogs === null ? '缺成本' : money(row.cogs),
    row.profit === null ? '' : money(row.profit),
    percent(row.margin),
  ])

  const detailRows = report.lines.map((line) => [
    line.order,
    line.date,
    line.sku,
    line.title,
    line.quantity,
    money(line.unitPrice),
    money(line.amount),
    money(line.refund),
    money(line.fee),
  ])

  const parameterRows = [
    ['统计区间', `${meta.from} ~ ${meta.to}（${meta.timeZone}）`],
    ['订单数', report.totals.orders],
    ['SKU 数', report.totals.skus],
    ['销售额', money(report.totals.sales)],
    ['退款', money(report.totals.refunds)],
    ['净销售额', money(report.totals.net)],
    ['运费收入', money(report.totals.shippingRevenue)],
    ['运费成本', money(report.totals.shippingCost)],
    ['手续费', money(report.totals.fees)],
    ['毛利', money(report.totals.profit)],
    ['毛利率', percent(report.totals.margin)],
    ['缺成本 SKU', report.totals.missingCost],
    ['手续费口径', meta.feeLabel],
    ['成本来源', meta.costSource],
    ['运费成本来源', meta.shippingSource],
    ['退款口径', '按退款发生时间归属，按行金额比例分摊'],
    ['生成时间', { date: new Date() }],
    ['说明', { text: '缺成本的 SKU 毛利留空，不用 0 冒充；本表为经营参考，不替代财务账。', style: 'wrap' }],
  ]

  return [
    { name: '汇总', columns: SUMMARY_COLUMNS, rows: summaryRows, selected: true },
    { name: '明细', columns: DETAIL_COLUMNS, rows: detailRows },
    { name: '参数', columns: PARAM_COLUMNS, rows: parameterRows },
  ]
}

export { DETAIL_COLUMNS, PARAM_COLUMNS, SUMMARY_COLUMNS }
