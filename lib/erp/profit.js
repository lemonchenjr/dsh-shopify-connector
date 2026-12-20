/** 毛利：Shopify 订单 + ERP 加权成本 + 运费成本 + 手续费 + 退款。 */
import { readJson, erpPaths } from './store.js'
import { readCosts, readShippingCosts } from '../reconcile.js'

const ORDERS = `query Profit($cursor: String, $query: String!) {
  orders(first: 100, after: $cursor, query: $query) {
    nodes {
      name createdAt
      totalPriceSet { shopMoney { amount } }
      totalRefundedSet { shopMoney { amount } }
      lineItems(first: 100) {
        nodes { sku quantity originalTotalSet { shopMoney { amount } } }
      }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

async function weightedCosts(dataRoot) {
  const value = await readJson(erpPaths(dataRoot).costLayers, { layers: [] })
  const map = new Map()
  const grouped = new Map()
  for (const layer of value.layers ?? []) {
    if (!(layer.qty > 0)) continue
    const list = grouped.get(layer.sku) ?? []
    list.push(layer)
    grouped.set(layer.sku, list)
  }
  for (const [sku, layers] of grouped) {
    const qty = layers.reduce((sum, layer) => sum + layer.qty, 0)
    const total = layers.reduce((sum, layer) => sum + layer.qty * layer.landedUnitCost, 0)
    map.set(sku, qty === 0 ? 0 : total / qty)
  }
  return map
}

export async function buildProfitReport(client, dataRoot, { days = 30, feeRate = 0, feeFixed = 0 } = {}) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10)
  const orders = []
  let cursor = null
  for (let page = 0; page < 10; page += 1) {
    const data = await client.graphql(ORDERS, { cursor, query: `created_at:>=${since}` })
    const connection = data.orders
    if (!connection) break
    for (const order of connection.nodes ?? []) orders.push(order)
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }

  const [erpCost, csvCost, shippingCosts] = await Promise.all([
    weightedCosts(dataRoot),
    readCosts(dataRoot),
    readShippingCosts(dataRoot),
  ])
  const costOf = (sku) => erpCost.get(sku) ?? csvCost.get(sku) ?? null

  const items = new Map()
  let revenue = 0
  let fees = 0
  let shippingCost = 0
  let refunds = 0
  for (const order of orders) {
    const orderRevenue = Number(order.totalPriceSet?.shopMoney?.amount ?? 0)
    revenue += orderRevenue
    fees += (orderRevenue * feeRate) / 100 + feeFixed
    shippingCost += Number(shippingCosts.get(order.name) ?? 0)
    refunds += Number(order.totalRefundedSet?.shopMoney?.amount ?? 0)
    const lines = order.lineItems?.nodes ?? []
    const lineTotal = lines.reduce((sum, line) => sum + Number(line.originalTotalSet?.shopMoney?.amount ?? 0), 0)
    for (const line of lines) {
      const sku = String(line.sku ?? '')
      if (sku === '') continue
      const qty = Number(line.quantity ?? 0)
      const amount = Number(line.originalTotalSet?.shopMoney?.amount ?? 0)
      const share = lineTotal === 0 ? 0 : amount / lineTotal
      const unitCost = costOf(sku)
      const row = items.get(sku) ?? { sku, qty: 0, revenue: 0, cogs: 0, fees: 0, shipping: 0, refunds: 0, missingCost: false }
      row.qty += qty
      row.revenue += amount
      if (unitCost === null) row.missingCost = true
      else row.cogs += unitCost * qty
      row.fees += (orderRevenue * feeRate) / 100 * share + feeFixed * share
      row.shipping += Number(shippingCosts.get(order.name) ?? 0) * share
      row.refunds += Number(order.totalRefundedSet?.shopMoney?.amount ?? 0) * share
      items.set(sku, row)
    }
  }

  const rows = [...items.values()].map((row) => {
    const profit = row.revenue - row.cogs - row.fees - row.shipping - row.refunds
    return {
      ...row,
      profit: Number(profit.toFixed(2)),
      margin: row.revenue === 0 ? 0 : Number(((profit / row.revenue) * 100).toFixed(1)),
    }
  }).sort((left, right) => right.profit - left.profit)

  const summary = {
    days,
    orders: orders.length,
    revenue: Number(revenue.toFixed(2)),
    cogs: Number(rows.reduce((sum, row) => sum + row.cogs, 0).toFixed(2)),
    fees: Number(fees.toFixed(2)),
    shipping: Number(shippingCost.toFixed(2)),
    refunds: Number(refunds.toFixed(2)),
    profit: Number(rows.reduce((sum, row) => sum + row.profit, 0).toFixed(2)),
    missingCost: rows.filter((row) => row.missingCost).length,
    generatedAt: new Date().toISOString(),
  }
  summary.margin = summary.revenue === 0 ? 0 : Number(((summary.profit / summary.revenue) * 100).toFixed(1))
  return { summary, items: rows }
}
