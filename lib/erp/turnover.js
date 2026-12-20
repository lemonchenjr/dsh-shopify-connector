/** 库存周转：30/90 天销量、周转天数、滞销判断。 */
const ORDERS = `query Sales($cursor: String, $query: String!) {
  orders(first: 100, after: $cursor, query: $query) {
    nodes { lineItems(first: 100) { nodes { sku quantity } } }
    pageInfo { hasNextPage endCursor }
  }
}`

async function salesBySku(client, days) {
  const since = new Date(Date.now() - days * 86400_000).toISOString()
  const map = new Map()
  let cursor = null
  for (let page = 0; page < 10; page += 1) {
    const data = await client.graphql(ORDERS, { cursor, query: `created_at:>=${since}` })
    const connection = data.orders
    if (!connection) break
    for (const order of connection.nodes ?? []) {
      for (const line of order.lineItems?.nodes ?? []) {
        const sku = String(line.sku ?? '').trim()
        if (sku === '') continue
        map.set(sku, (map.get(sku) ?? 0) + Number(line.quantity ?? 0))
      }
    }
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }
  return map
}

const VARIANTS = `query Variants($cursor: String) {
  productVariants(first: 100, after: $cursor) {
    nodes { sku inventoryQuantity }
    pageInfo { hasNextPage endCursor }
  }
}`

async function variants(client) {
  const items = []
  let cursor = null
  for (let page = 0; page < 20; page += 1) {
    const data = await client.graphql(VARIANTS, { cursor })
    const connection = data.productVariants
    if (!connection) break
    for (const node of connection.nodes ?? []) {
      if (!node.sku) continue
      items.push({ sku: node.sku, inventory: Number(node.inventoryQuantity ?? 0) })
    }
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }
  return items
}

export async function buildTurnover(client) {
  const [inventory, sales30, sales90] = await Promise.all([
    variants(client),
    salesBySku(client, 30).catch(() => new Map()),
    salesBySku(client, 90).catch(() => new Map()),
  ])
  const items = inventory.map((item) => {
    const s30 = sales30.get(item.sku) ?? 0
    const s90 = sales90.get(item.sku) ?? 0
    const daily = s90 / 90
    const days = daily > 0 ? Math.round(item.inventory / daily) : null
    let status = 'ok'
    if (item.inventory <= 0) status = 'out'
    else if (s90 === 0) status = 'dead'
    else if (days !== null && days > 120) status = 'slow'
    else if (days !== null && days < 30) status = 'fast'
    return { ...item, sales30: s30, sales90: s90, days, status }
  })
  const summary = {
    skus: items.length,
    dead: items.filter((item) => item.status === 'dead').length,
    slow: items.filter((item) => item.status === 'slow').length,
    fast: items.filter((item) => item.status === 'fast').length,
    out: items.filter((item) => item.status === 'out').length,
    generatedAt: new Date().toISOString(),
  }
  items.sort((left, right) => {
    const rank = { dead: 0, slow: 1, out: 2, fast: 3, ok: 4 }
    return (rank[left.status] ?? 9) - (rank[right.status] ?? 9) || right.inventory - left.inventory
  })
  return { summary, items }
}
