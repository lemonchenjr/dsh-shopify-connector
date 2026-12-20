/**
 * 售后待办：只读订单里的退款与退货线索，按等待时长排序。
 *
 * 只负责「发现与排序」，处理动作仍在 Shopify 后台完成。
 */
const OVERDUE_DAYS = 3

const ORDERS_QUERY = `query Aftersale($cursor: String, $query: String!) {
  orders(first: 100, after: $cursor, query: $query, sortKey: UPDATED_AT, reverse: true) {
    nodes {
      id name createdAt updatedAt
      displayFinancialStatus displayFulfillmentStatus
      totalPriceSet { shopMoney { amount currencyCode } }
      refunds { id createdAt }
      lineItems(first: 20) { nodes { sku title quantity } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

const DISPUTES_QUERY = `query Disputes {
  shopifyPaymentsDisputes(first: 50) {
    nodes { id status initiatedAt amount { amount currencyCode } reason details }
  }
}`

function daysBetween(from, to = Date.now()) {
  const start = new Date(from).getTime()
  if (!Number.isFinite(start)) return 0
  return Math.max(0, Math.floor((to - start) / 86400_000))
}

export async function buildAftersaleReport(client) {
  const since = new Date(Date.now() - 90 * 86400_000).toISOString()
  const items = []
  const warnings = []
  let cursor = null
  for (let page = 0; page < 10; page += 1) {
    const data = await client.graphql(ORDERS_QUERY, { cursor, query: `updated_at:>=${since}` })
    const connection = data.orders
    if (!connection) break
    for (const order of connection.nodes ?? []) {
      const refunds = Array.isArray(order.refunds) ? order.refunds : []
      const financial = String(order.displayFinancialStatus ?? '')
      if (refunds.length === 0 && financial !== 'REFUNDED' && financial !== 'PARTIALLY_REFUNDED') continue

      const currency = order.totalPriceSet?.shopMoney?.currencyCode ?? ''
      const amount = Number(order.totalPriceSet?.shopMoney?.amount ?? 0)
      const startedAt = refunds.length > 0
        ? refunds.map((refund) => refund.createdAt).sort()[0]
        : order.updatedAt
      const waiting = daysBetween(startedAt)
      const type = financial === 'REFUNDED' ? '退款（全额）' : '退款（部分）'
      items.push({
        order: order.name,
        orderId: order.id,
        type,
        amount,
        currency,
        startedAt,
        waitingDays: waiting,
        overdue: waiting > OVERDUE_DAYS,
        status: waiting > OVERDUE_DAYS ? '超时' : '待处理',
        note: `${refunds.length} 次退款记录`,
      })
    }
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }

  const disputes = []
  try {
    const data = await client.graphql(DISPUTES_QUERY, {})
    for (const dispute of data.shopifyPaymentsDisputes?.nodes ?? []) {
      disputes.push({
        order: dispute.id,
        type: '拒付',
        amount: Number(dispute.amount?.amount ?? 0),
        currency: dispute.amount?.currencyCode ?? '',
        startedAt: dispute.initiatedAt,
        waitingDays: daysBetween(dispute.initiatedAt),
        overdue: daysBetween(dispute.initiatedAt) > 5,
        status: String(dispute.status ?? ''),
        note: String(dispute.reason ?? ''),
      })
    }
  } catch (cause) {
    warnings.push('拒付数据不可读（当前 API 版本或权限不支持），已跳过；退款与退货不受影响。')
  }

  const all = [...items, ...disputes].sort((left, right) => right.waitingDays - left.waitingDays)
  const refunds = all.filter((item) => item.type !== '拒付')
  const summary = {
    pending: refunds.length,
    amount: Number(refunds.reduce((sum, item) => sum + item.amount, 0).toFixed(2)),
    overdue: all.filter((item) => item.overdue).length,
    disputes: disputes.length,
    oldestDays: all.length === 0 ? 0 : Math.max(...all.map((item) => item.waitingDays)),
    checkedAt: new Date().toISOString(),
  }
  return { summary, items: all, warnings }
}

export function aftersaleSheets(report) {
  const columns = [
    { header: '订单', width: 14 },
    { header: '类型', width: 14 },
    { header: '金额', width: 12 },
    { header: '币种', width: 8 },
    { header: '发起时间', width: 20 },
    { header: '已等待（天）', width: 14 },
    { header: '状态', width: 12 },
    { header: '备注', width: 30 },
  ]
  const rows = report.items.map((item) => [
    item.order,
    item.type,
    item.amount,
    item.currency,
    { date: new Date(item.startedAt) },
    item.waitingDays,
    item.status,
    { text: item.note ?? '', style: 'wrap' },
  ])
  const summaryRows = [
    ['生成时间', { date: new Date(report.summary.checkedAt) }],
    ['待处理退款', report.summary.pending],
    ['退款金额', report.summary.amount],
    ['超时（>3 天）', report.summary.overdue],
    ['拒付 / 争议', report.summary.disputes],
    ['最久等待（天）', report.summary.oldestDays],
  ]
  return [
    { name: '售后待办', columns, rows },
    { name: '汇总', columns: [{ header: '项', width: 24 }, { header: '值', width: 30 }], rows: summaryRows },
  ]
}
