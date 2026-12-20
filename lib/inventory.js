/**
 * 库存与补货：线上库存只读，安全库存规则存本地 CSV。
 *
 * 规则文件：<dataRoot>/inventory/safety-stock.csv
 *   类型,键,安全库存,补货天数
 *   global,,10,30
 *   category,solar-panel,20,45
 *   sku,OZ-SC-008-001-22,40,60
 *
 * 建议补货 = max(0, 安全库存 − 现有库存)，再按 7 天销量向上取整到 5 的倍数。
 */
import { mkdir, readFile, writeFile } from './fsx.js'
import { dirname, join } from 'node:path'

const RULES_HEADER = '类型,键,安全库存,补货天数'
const SCOPE_ALIAS = { global: 'global', 全局: 'global', category: 'category', 分类: 'category', sku: 'sku', SKU: 'sku' }

export function rulesPath(dataRoot) {
  return join(dataRoot, 'inventory', 'safety-stock.csv')
}

export async function loadRules(dataRoot) {
  const rules = { global: { stock: 10, days: 30 }, categories: {}, skus: {} }
  let text = ''
  try {
    text = await readFile(rulesPath(dataRoot), 'utf8')
  } catch {
    return rules
  }
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim() !== '')
  for (const line of lines.slice(1)) {
    const cells = line.split(',').map((cell) => cell.trim())
    if (cells.length < 3) continue
    const scope = SCOPE_ALIAS[cells[0]] ?? ''
    const key = cells[1] ?? ''
    const stock = Number(cells[2])
    const days = Number(cells[3] ?? 30) || 30
    if (!Number.isFinite(stock) || stock < 0) continue
    if (scope === 'global') rules.global = { stock, days }
    else if (scope === 'category' && key !== '') rules.categories[key] = { stock, days }
    else if (scope === 'sku' && key !== '') rules.skus[key] = { stock, days }
  }
  return rules
}

export async function saveRules(dataRoot, rules) {
  const lines = [RULES_HEADER]
  lines.push(`global,,${rules.global.stock},${rules.global.days}`)
  for (const [key, value] of Object.entries(rules.categories ?? {})) lines.push(`category,${key},${value.stock},${value.days}`)
  for (const [key, value] of Object.entries(rules.skus ?? {})) lines.push(`sku,${key},${value.stock},${value.days}`)
  const file = rulesPath(dataRoot)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, `${lines.join('\r\n')}\r\n`, 'utf8')
  return file
}

export function ruleFor(rules, sku, category) {
  if (rules.skus[sku] !== undefined) return { ...rules.skus[sku], source: 'sku' }
  if (rules.categories[category] !== undefined) return { ...rules.categories[category], source: 'category' }
  return { ...rules.global, source: 'global' }
}

async function loadCosts(dataRoot) {
  const map = new Map()
  try {
    const text = await readFile(join(dataRoot, 'costs', 'sku-costs.csv'), 'utf8')
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim() !== '')
    const header = lines[0].split(',').map((cell) => cell.trim().toLowerCase())
    const skuIndex = header.findIndex((cell) => cell === 'sku')
    const costIndex = header.findIndex((cell) => cell.includes('cost') || cell.includes('成本'))
    if (skuIndex < 0 || costIndex < 0) return map
    for (const line of lines.slice(1)) {
      const cells = line.split(',').map((cell) => cell.trim())
      const sku = cells[skuIndex]
      const cost = Number(cells[costIndex])
      if (sku !== '' && Number.isFinite(cost) && cost > 0) map.set(sku, cost)
    }
  } catch {
    /* 没有成本表就留空 */
  }
  return map
}

const SALES_QUERY = `query Sales($cursor: String, $query: String!) {
  orders(first: 100, after: $cursor, query: $query) {
    nodes { lineItems(first: 100) { nodes { sku quantity } } }
    pageInfo { hasNextPage endCursor }
  }
}`

async function salesLastDays(client, days) {
  const since = new Date(Date.now() - days * 86400_000).toISOString()
  const map = new Map()
  let cursor = null
  for (let page = 0; page < 20; page += 1) {
    const data = await client.graphql(SALES_QUERY, { cursor, query: `created_at:>=${since}` })
    const connection = data.orders
    if (!connection) break
    for (const order of connection.nodes ?? []) {
      for (const item of order.lineItems?.nodes ?? []) {
        const sku = String(item.sku ?? '').trim()
        if (sku === '') continue
        map.set(sku, (map.get(sku) ?? 0) + Number(item.quantity ?? 0))
      }
    }
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }
  return map
}

const PRODUCTS_QUERY = `query InventoryProducts($cursor: String) {
  products(first: 100, after: $cursor) {
    nodes {
      id title handle productType status
      variants(first: 100) { nodes { id sku price inventoryQuantity } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

async function productVariants(client) {
  const items = []
  let cursor = null
  for (let page = 0; page < 20; page += 1) {
    const data = await client.graphql(PRODUCTS_QUERY, { cursor })
    const connection = data.products
    if (!connection) break
    for (const product of connection.nodes ?? []) {
      for (const variant of product.variants?.nodes ?? []) {
        items.push({
          productId: product.id,
          handle: product.handle,
          title: product.title,
          category: String(product.productType ?? '').trim() || 'uncategorized',
          status: String(product.status ?? ''),
          sku: String(variant.sku ?? '').trim(),
          price: Number(variant.price ?? 0),
          inventory: Number(variant.inventoryQuantity ?? 0),
        })
      }
    }
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }
  return items
}

export async function buildInventoryReport(client, dataRoot) {
  const [variants, sales, costs, rules] = await Promise.all([
    productVariants(client),
    salesLastDays(client, 7).catch(() => new Map()),
    loadCosts(dataRoot),
    loadRules(dataRoot),
  ])

  const items = variants.map((variant) => {
    const sold7 = sales.get(variant.sku) ?? 0
    const rule = ruleFor(rules, variant.sku, variant.category)
    const gap = Math.max(0, rule.stock - variant.inventory)
    let suggested = gap
    if (gap > 0 && sold7 > 0) {
      const weekly = Math.ceil(gap / 5) * 5
      suggested = Math.max(weekly, Math.min(gap + sold7, Math.ceil((gap + sold7) / 5) * 5))
    }
    const cost = costs.get(variant.sku) ?? null
    return {
      ...variant,
      safetyStock: rule.stock,
      ruleSource: rule.source,
      sold7,
      gap,
      suggested,
      cost,
      costTotal: cost === null ? null : Number((cost * suggested).toFixed(2)),
      state: variant.inventory <= 0 ? 'out' : gap > 0 ? 'low' : 'ok',
    }
  })

  const low = items.filter((item) => item.gap > 0)
  const summary = {
    skus: items.length,
    low: low.length,
    out: items.filter((item) => item.inventory <= 0).length,
    suggested: low.reduce((sum, item) => sum + item.suggested, 0),
    cost: Number(low.reduce((sum, item) => sum + (item.costTotal ?? 0), 0).toFixed(2)),
    missingCost: low.filter((item) => item.cost === null).length,
    checkedAt: new Date().toISOString(),
  }
  items.sort((left, right) => right.gap - left.gap || right.sold7 - left.sold7)
  return { summary, items, rules }
}

export function inventorySheets(report) {
  const columns = [
    { header: 'SKU', width: 26 },
    { header: '商品', width: 40 },
    { header: '分类', width: 18 },
    { header: '现有库存', width: 12 },
    { header: '安全库存', width: 12 },
    { header: '规则来源', width: 12 },
    { header: '缺口', width: 10 },
    { header: '建议补货', width: 12 },
    { header: '7 天销量', width: 12 },
    { header: '成本单价', width: 12 },
    { header: '补货成本', width: 12 },
    { header: '状态', width: 10 },
  ]
  const rows = report.items.filter((item) => item.gap > 0).map((item) => [
    item.sku,
    { text: item.title, style: 'wrap' },
    item.category,
    item.inventory,
    item.safetyStock,
    item.ruleSource,
    item.gap,
    item.suggested,
    item.sold7,
    item.cost === null ? '' : item.cost,
    item.costTotal === null ? '' : item.costTotal,
    item.state === 'out' ? '已断货' : '库存偏低',
  ])
  const summaryRows = [
    ['生成时间', { date: new Date(report.summary.checkedAt) }],
    ['SKU 总数', report.summary.skus],
    ['低于安全库存', report.summary.low],
    ['已断货', report.summary.out],
    ['建议补货总量', report.summary.suggested],
    ['补货成本（估）', report.summary.cost],
    ['缺成本价 SKU', report.summary.missingCost],
  ]
  return [
    { name: '补货清单', columns, rows },
    { name: '汇总', columns: [{ header: '项', width: 24 }, { header: '值', width: 30 }], rows: summaryRows },
  ]
}
