/**
 * 对账：按 SKU 汇总销售额、退款、运费、手续费与商品成本，算毛利。
 *
 * 口径（写进报告参数页）：
 *  - 退款按「退款发生时间」归属到订单，再按行金额比例分摊到 SKU
 *  - 运费收入按订单运费、按行金额比例分摊
 *  - 手续费 = (订单实付 - 退款) × 费率 + 每单固定费，按行分摊
 *  - 商品成本 = 本地成本表 × 数量；缺成本的 SKU 毛利留空
 */
import { mkdir, readFile } from './fsx.js'
import { join } from 'node:path'

/** 极简 CSV 解析：支持逗号、双引号转义、CRLF。 */
export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const source = String(text).replace(/^\uFEFF/, '')
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i]
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          quoted = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      quoted = true
      continue
    }
    if (ch === ',') {
      row.push(field)
      field = ''
      continue
    }
    if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      continue
    }
    if (ch === '\r') continue
    field += ch
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ''))
}

export function csvToObjects(text) {
  const rows = parseCsv(text)
  if (rows.length === 0) return []
  const header = rows[0].map((cell) => String(cell).trim().toLowerCase())
  return rows.slice(1).map((cells) => {
    const object = {}
    header.forEach((key, index) => {
      object[key] = cells[index] === undefined ? '' : String(cells[index]).trim()
    })
    return object
  })
}

/** 读取成本表：costs/sku-costs.csv（sku,unit_cost[,currency]）。 */
export async function readCosts(dataRoot) {
  const costs = new Map()
  try {
    const text = await readFile(join(dataRoot, 'costs', 'sku-costs.csv'), 'utf8')
    for (const row of csvToObjects(text)) {
      const sku = (row.sku ?? '').trim()
      const value = Number(row.unit_cost ?? row.cost ?? '')
      if (sku === '' || !Number.isFinite(value)) continue
      costs.set(sku, { cost: value, currency: row.currency ?? '' })
    }
  } catch {
    /* 没有成本表是正常情况 */
  }
  return costs
}

/** 读取运费成本表：costs/shipping-costs.csv（order_name,cost）。 */
export async function readShippingCosts(dataRoot) {
  const costs = new Map()
  try {
    const text = await readFile(join(dataRoot, 'costs', 'shipping-costs.csv'), 'utf8')
    for (const row of csvToObjects(text)) {
      const name = (row.order_name ?? row.order ?? '').trim()
      const value = Number(row.cost ?? row.shipping_cost ?? '')
      if (name === '' || !Number.isFinite(value)) continue
      costs.set(name, value)
    }
  } catch {
    /* 没有运费账单也是正常情况 */
  }
  return costs
}

function round(value) {
  return Math.round(value * 100) / 100
}

/**
 * @param {object[]} orders normalizeOrder 产出的订单
 * @param {Map<string,{cost:number}>} costs SKU 成本
 * @param {Map<string,number>} shippingCosts 订单号 → 运费成本
 */
export function buildReconcile(orders, costs, shippingCosts, { feeRate = 0, feeFixed = 0 } = {}) {
  const skus = new Map()
  const lineRows = []
  let sales = 0
  let refundsTotal = 0
  let shippingRevenue = 0
  let shippingCostTotal = 0
  let feesTotal = 0

  for (const order of orders) {
    const validLines = (order.lineItems ?? []).filter((line) => line.quantity > 0)
    const lineTotalSum = validLines.reduce((sum, line) => sum + Number(line.total ?? 0), 0)
    const base = lineTotalSum > 0 ? lineTotalSum : Number(order.total ?? 0)
    const refund = Number(order.refunded ?? 0)
    const shipping = Number(order.shipping ?? 0)
    const shippingCost = Number(shippingCosts.get(order.name) ?? 0)
    const netOrder = Math.max(0, Number(order.total ?? 0) - refund)
    const fee = feeRate > 0 || feeFixed > 0 ? netOrder * feeRate + feeFixed : 0

    refundsTotal += refund
    shippingRevenue += shipping
    shippingCostTotal += shippingCost
    feesTotal += fee

    for (const line of validLines) {
      const share = base > 0 ? Number(line.total ?? 0) / base : 1 / Math.max(1, validLines.length)
      const sku = String(line.sku ?? '').trim() || `(no-sku) ${line.title ?? ''}`
      const entry = skus.get(sku) ?? {
        sku,
        title: line.title ?? '',
        quantity: 0,
        sales: 0,
        refund: 0,
        shippingRevenue: 0,
        shippingCost: 0,
        fee: 0,
        cost: costs.get(sku)?.cost,
        missingCost: !costs.has(sku),
      }
      entry.quantity += Number(line.quantity ?? 0)
      entry.sales += Number(line.total ?? 0)
      entry.refund += refund * share
      entry.shippingRevenue += shipping * share
      entry.shippingCost += shippingCost * share
      entry.fee += fee * share
      skus.set(sku, entry)

      lineRows.push({
        order: order.name,
        date: order.createdAt,
        sku,
        title: line.title ?? '',
        quantity: Number(line.quantity ?? 0),
        unitPrice: Number(line.unitPrice ?? 0),
        amount: Number(line.total ?? 0),
        refund: round(refund * share),
        fee: round(fee * share),
      })
      sales += Number(line.total ?? 0)
    }
  }

  const rows = [...skus.values()].map((entry) => {
    const net = entry.sales - entry.refund
    const cogs = entry.missingCost ? null : round(Number(entry.cost ?? 0) * entry.quantity)
    const profit = cogs === null
      ? null
      : round(net + entry.shippingRevenue - entry.shippingCost - entry.fee - cogs)
    return {
      sku: entry.sku,
      title: entry.title,
      quantity: entry.quantity,
      sales: round(entry.sales),
      refund: round(entry.refund),
      net: round(net),
      shippingRevenue: round(entry.shippingRevenue),
      shippingCost: round(entry.shippingCost),
      fee: round(entry.fee),
      cogs,
      profit,
      margin: profit === null || net === 0 ? null : round((profit / net) * 1000) / 10,
      missingCost: entry.missingCost,
    }
  })
  rows.sort((left, right) => (right.profit ?? -Infinity) - (left.profit ?? -Infinity) || right.net - left.net)

  const profitable = rows.filter((row) => row.profit !== null)
  const profit = round(profitable.reduce((sum, row) => sum + row.profit, 0))
  const net = round(rows.reduce((sum, row) => sum + row.net, 0))
  return {
    rows,
    lines: lineRows,
    totals: {
      orders: orders.length,
      skus: rows.length,
      sales: round(sales),
      refunds: round(refundsTotal),
      net,
      shippingRevenue: round(shippingRevenue),
      shippingCost: round(shippingCostTotal),
      fees: round(feesTotal),
      profit,
      margin: net === 0 ? null : round((profit / net) * 1000) / 10,
      missingCost: rows.filter((row) => row.missingCost).length,
    },
  }
}

export async function ensureCostsDir(dataRoot) {
  await mkdir(join(dataRoot, 'costs'), { recursive: true })
  return join(dataRoot, 'costs')
}

export const COST_TEMPLATE = 'sku,unit_cost,currency\n'
export const SHIPPING_TEMPLATE = 'order_name,cost\n'
