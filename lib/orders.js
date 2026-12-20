/**
 * 订单同步：拉取、归一化、合并进本地数据集。
 *
 * 本地数据集（orders/dataset.json）是唯一事实来源，xlsx 是它的视图；
 * 每次导出都从数据集重新生成，避免解析 Excel 与保留用户手改列的问题。
 */
const ORDER_QUERY = `query Orders($first: Int!, $cursor: String, $q: String) {
  orders(first: $first, after: $cursor, query: $q, sortKey: UPDATED_AT, reverse: true) {
    edges { node {
      id name createdAt updatedAt processedAt cancelledAt
      displayFinancialStatus displayFulfillmentStatus
      totalPriceSet { shopMoney { amount currencyCode } }
      subtotalPriceSet { shopMoney { amount } }
      totalShippingPriceSet { shopMoney { amount } }
      totalTaxSet { shopMoney { amount } }
      totalDiscountsSet { shopMoney { amount } }
      customer { displayName email phone }
      shippingAddress { name address1 address2 city province country zip phone }
      lineItems(first: 50) { edges { node {
        sku title variantTitle quantity
        originalUnitPriceSet { shopMoney { amount } }
        discountedTotalSet { shopMoney { amount } }
      } } }
      fulfillments(first: 5) { createdAt trackingInfo { company number url } }
      refunds { createdAt totalRefundedSet { shopMoney { amount currencyCode } } }
      note tags
      channelInformation { channelDefinition { channelName } }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`

const FINANCIAL = {
  PAID: '已支付',
  PENDING: '待支付',
  AUTHORIZED: '已授权',
  PARTIALLY_PAID: '部分支付',
  PARTIALLY_REFUNDED: '部分退款',
  REFUNDED: '已退款',
  VOIDED: '已作废',
  EXPIRED: '已过期',
}

const FULFILLMENT = {
  FULFILLED: '已发货',
  UNFULFILLED: '未发货',
  PARTIALLY_FULFILLED: '部分发货',
  RESTOCKED: '已回库',
  PENDING_FULFILLMENT: '待发货',
  OPEN: '待处理',
  IN_PROGRESS: '处理中',
  ON_HOLD: '挂起',
  SCHEDULED: '已排期',
}

function amount(set) {
  const value = set?.shopMoney?.amount
  return value === undefined ? 0 : Number(value)
}

function plain(value) {
  return typeof value === 'string' ? value : ''
}

export function localTime(iso, timeZone) {
  if (typeof iso !== 'string' || iso === '') return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  if (typeof timeZone !== 'string' || timeZone === '') return date.toISOString()
  try {
    const parts = new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false,
    }).format(date)
    return parts.replace('T', ' ')
  } catch {
    return date.toISOString()
  }
}

/** 把一条 GraphQL 订单归一化成报表记录。 */
export function normalizeOrder(node, timeZone) {
  const fulfillments = (node.fulfillments ?? []).map((fulfillment) => ({
    createdAt: localTime(fulfillment.createdAt, timeZone),
    tracking: (fulfillment.trackingInfo ?? []).map((info) => ({
      company: plain(info.company),
      number: plain(info.number),
      url: plain(info.url),
    })),
  }))
  const tracking = fulfillments.flatMap((fulfillment) => fulfillment.tracking)
  const lineItems = (node.lineItems?.edges ?? []).map((edge) => ({
    sku: plain(edge.node.sku),
    title: plain(edge.node.title),
    variant: plain(edge.node.variantTitle),
    quantity: Number(edge.node.quantity ?? 0),
    unitPrice: amount(edge.node.originalUnitPriceSet),
    total: amount(edge.node.discountedTotalSet),
  }))
  const address = node.shippingAddress ?? {}
  const refunds = (node.refunds ?? []).map((refund) => ({
    createdAt: plain(refund.createdAt),
    amount: amount(refund.totalRefundedSet),
  }))
  return {
    id: node.id,
    name: plain(node.name),
    createdAt: plain(node.createdAt),
    updatedAt: plain(node.updatedAt),
    processedAt: plain(node.processedAt),
    cancelledAt: plain(node.cancelledAt),
    financialStatus: plain(node.displayFinancialStatus),
    fulfillmentStatus: plain(node.displayFulfillmentStatus),
    currency: plain(node.totalPriceSet?.shopMoney?.currencyCode),
    subtotal: amount(node.subtotalPriceSet),
    shipping: amount(node.totalShippingPriceSet),
    tax: amount(node.totalTaxSet),
    discount: amount(node.totalDiscountsSet),
    total: amount(node.totalPriceSet),
    refunds,
    refunded: refunds.reduce((sum, refund) => sum + refund.amount, 0),
    customer: plain(node.customer?.displayName),
    email: plain(node.customer?.email),
    phone: plain(node.customer?.phone ?? address.phone),
    recipient: plain(address.name),
    address1: plain(address.address1),
    address2: plain(address.address2),
    city: plain(address.city),
    province: plain(address.province),
    country: plain(address.country),
    zip: plain(address.zip),
    trackingCompany: tracking.map((item) => item.company).filter(Boolean).join('; '),
    trackingNumber: tracking.map((item) => item.number).filter(Boolean).join('; '),
    trackingUrl: tracking.map((item) => item.url).filter(Boolean)[0] ?? '',
    shippedAt: fulfillments.map((item) => item.createdAt).filter(Boolean).sort()[0] ?? '',
    tags: Array.isArray(node.tags) ? node.tags.join(', ') : '',
    note: plain(node.note),
    channel: plain(node.channelInformation?.channelDefinition?.channelName),
    lineItems,
  }
}

/**
 * 分页拉取订单。since 为 ISO 时间；cursor 用于断点续拉。
 * 返回按 updatedAt 升序的记录与新游标。
 */
export async function fetchOrders(client, { since = '', cursor = null, maxPages = 40, onProgress } = {}) {
  const condition = since === '' ? '' : `updated_at:>=${since}`
  const records = []
  let next = cursor
  let pages = 0
  for (; pages < maxPages; pages += 1) {
    const data = await client.graphql(ORDER_QUERY, {
      first: 50,
      cursor: next,
      q: condition === '' ? null : condition,
    })
    const connection = data.orders
    for (const edge of connection.edges ?? []) records.push(edge.node)
    if (typeof onProgress === 'function') onProgress({ pages: pages + 1, fetched: records.length })
    if (!connection.pageInfo?.hasNextPage) {
      next = null
      break
    }
    next = connection.pageInfo.endCursor
  }
  return { nodes: records, cursor: next, pages: pages + 1 }
}

/** 拉取某时间点之后创建的订单（新订单提醒用）。 */
export async function ordersSince(client, { since, first = 10 } = {}) {
  const q = `created_at:>${since}`
  const data = await client.graphql(ORDER_QUERY, { first, cursor: null, q })
  return (data.orders.edges ?? []).map((edge) => edge.node)
}

/** 按创建时间区间拉订单（对账用）。 */export async function fetchOrderRange(client, { from = '', to = '', maxPages = 40, onProgress } = {}) {
  const conditions = []
  if (from !== '') conditions.push(`created_at:>=${from}`)
  if (to !== '') conditions.push(`created_at:<${to}`)
  const q = conditions.join(' ')
  const nodes = []
  let cursor = null
  let pages = 0
  for (; pages < maxPages; pages += 1) {
    const data = await client.graphql(ORDER_QUERY, { first: 50, cursor, q: q === '' ? null : q })
    const connection = data.orders
    for (const edge of connection.edges ?? []) nodes.push(edge.node)
    if (typeof onProgress === 'function') onProgress({ pages: pages + 1, fetched: nodes.length })
    if (!connection.pageInfo?.hasNextPage) {
      cursor = null
      break
    }
    cursor = connection.pageInfo.endCursor
  }
  return { nodes, pages: pages + 1 }
}

/** 合并进数据集：按订单 id upsert，返回新增/更新计数。 */
export function mergeOrders(dataset, records) {
  let added = 0
  let updated = 0
  const orders = { ...(dataset.orders ?? {}) }
  for (const record of records) {
    const existing = orders[record.id]
    if (existing === undefined) {
      orders[record.id] = record
      added += 1
      continue
    }
    if (existing.updatedAt !== record.updatedAt) {
      orders[record.id] = record
      updated += 1
    }
  }
  return { dataset: { ...dataset, orders }, added, updated }
}

export function orderList(dataset) {
  return Object.values(dataset.orders ?? {}).sort((left, right) =>
    left.createdAt === right.createdAt ? left.name.localeCompare(right.name) : left.createdAt.localeCompare(right.createdAt))
}

export function financialLabel(value) {
  return FINANCIAL[value] ?? value
}

export function fulfillmentLabel(value) {
  return FULFILLMENT[value] ?? value
}

export { ORDER_QUERY }
