/**
 * 日报：按店铺时区统计昨日单量/GMV/缺货 SKU/待处理退货，并推送到钉钉、企业微信或其它 webhook。
 *
 * 指标全部现算，不依赖订单数据集；退货运单来自 order.returns。
 */
import { createHmac } from 'node:crypto'

const PENDING_RETURN = new Set(['REQUESTED', 'OPEN', 'IN_PROGRESS'])

function tzOffsetMinutes(date, timeZone) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    const parts = Object.fromEntries(
      formatter.formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]),
    )
    const asUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour === '24' ? '00' : parts.hour),
      Number(parts.minute),
      Number(parts.second),
    )
    return (asUtc - date.getTime()) / 60000
  } catch {
    return 0
  }
}

/** 某一天（默认昨天）在店铺时区里的起止时刻与日期标签。 */
export function dayRange(timeZone, daysAgo = 1) {
  const now = new Date()
  const offset = tzOffsetMinutes(now, timeZone) * 60000
  const wall = new Date(now.getTime() + offset)
  const startOfToday = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) - offset
  const start = new Date(startOfToday - daysAgo * 86_400_000)
  const end = new Date(startOfToday - (daysAgo - 1) * 86_400_000)
  const label = new Date(start.getTime() + offset).toISOString().slice(0, 10)
  return { start, end, label, startIso: start.toISOString(), endIso: end.toISOString() }
}

/** 店铺时区下的日期与时刻（用于定时判断）。 */
export function localClock(date = new Date(), timeZone = 'Asia/Shanghai') {
  try {
    const text = new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date)
    const [day, time] = text.split(' ')
    return { date: day, time }
  } catch {
    const iso = date.toISOString()
    return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
  }
}

const ORDERS_QUERY = `query Daily($cursor: String, $q: String) {
  orders(first: 100, after: $cursor, query: $q, sortKey: CREATED_AT) {
    edges { node {
      id name createdAt cancelledAt displayFinancialStatus
      totalPriceSet { shopMoney { amount currencyCode } }
      returns(first: 10) { nodes { status } }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`

const STOCK_QUERY = `query Stock($cursor: String) {
  products(first: 100, after: $cursor) {
    edges { node {
      title
      variants(first: 100) { nodes { sku inventoryQuantity } }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`

async function allOrders(client, query) {
  const nodes = []
  let cursor = null
  for (let page = 0; page < 40; page += 1) {
    const data = await client.graphql(ORDERS_QUERY, { cursor, q: query })
    for (const edge of data.orders.edges ?? []) nodes.push(edge.node)
    if (!data.orders.pageInfo?.hasNextPage) break
    cursor = data.orders.pageInfo.endCursor
  }
  return nodes
}

async function allProducts(client) {
  const nodes = []
  let cursor = null
  for (let page = 0; page < 40; page += 1) {
    const data = await client.graphql(STOCK_QUERY, { cursor })
    for (const edge of data.products.edges ?? []) nodes.push(edge.node)
    if (!data.products.pageInfo?.hasNextPage) break
    cursor = data.products.pageInfo.endCursor
  }
  return nodes
}

function money(value, currency) {
  const symbol = currency === 'USD' ? '$' : `${currency} `
  return `${symbol}${Number(value).toFixed(2)}`
}

/** 计算一份日报。 */
export async function collectDailyReport(client, { timeZone = 'Asia/Shanghai', daysAgo = 1 } = {}) {
  const range = dayRange(timeZone, daysAgo)
  const query = `created_at:>=${range.startIso} created_at:<${range.endIso}`
  const orders = await allOrders(client, query)
  const valid = orders.filter((order) => order.cancelledAt === null || order.cancelledAt === undefined)
  const currency = valid[0]?.totalPriceSet?.shopMoney?.currencyCode ?? 'USD'
  const gmv = valid.reduce((sum, order) => sum + Number(order.totalPriceSet?.shopMoney?.amount ?? 0), 0)
  const pendingReturns = valid.filter((order) =>
    (order.returns?.nodes ?? []).some((item) => PENDING_RETURN.has(String(item.status ?? ''))),
  ).length
  const refunded = valid.filter((order) =>
    ['REFUNDED', 'PARTIALLY_REFUNDED'].includes(String(order.displayFinancialStatus ?? '')),
  ).length

  const products = await allProducts(client)
  const outOfStock = []
  for (const product of products) {
    for (const variant of product.variants?.nodes ?? []) {
      const quantity = Number(variant.inventoryQuantity ?? 0)
      const sku = String(variant.sku ?? '').trim()
      if (sku === '') continue
      if (quantity <= 0) outOfStock.push({ sku, quantity, title: String(product.title ?? '') })
    }
  }

  return {
    date: range.label,
    timeZone,
    range: { start: range.startIso, end: range.endIso },
    orders: valid.length,
    cancelled: orders.length - valid.length,
    gmv,
    currency,
    gmvText: money(gmv, currency),
    pendingReturns,
    refunded,
    outOfStockCount: outOfStock.length,
    outOfStock: outOfStock.slice(0, 8),
  }
}

/** 新订单提醒文本。 */
export function formatAlert(orders, { shop = '', timeZone = 'Asia/Shanghai' } = {}) {
  const currency = orders[0]?.currency ?? 'USD'
  const total = orders.reduce((sum, order) => sum + Number(order.total ?? 0), 0)
  const lines = [`### 🛒 新订单 · ${shop === '' ? 'Shopify' : shop}`, '']
  lines.push(`- **单量**：${orders.length} 单`)
  lines.push(`- **金额**：${money(total, currency)}`)
  lines.push('')
  for (const order of orders.slice(0, 5)) {
    const items = (order.lineItems ?? []).reduce((sum, line) => sum + Number(line.quantity ?? 0), 0)
    const created = localClock(new Date(order.createdAt), timeZone)
    lines.push(`- \`${order.name}\` ${money(Number(order.total ?? 0), order.currency)} · ${items} 件 · ${created.time}`)
  }
  if (orders.length > 5) lines.push(`- …还有 ${orders.length - 5} 单`)
  return lines.join('\n')
}

/** 生成 Markdown 文本（钉钉/企业微信都支持）。 */
export function formatReport(metrics, { shop = '' } = {}) {
  const date = metrics.date
  const lines = []
  lines.push(`### ${shop === '' ? 'Shopify' : shop} 日报 · ${date}`)
  lines.push('')
  lines.push(`- **昨日单量**：${metrics.orders} 单`)
  lines.push(`- **GMV**：${metrics.gmvText}`)
  lines.push(`- **缺货 SKU**：${metrics.outOfStockCount} 个`)
  if (metrics.outOfStock.length > 0) {
    lines.push(`  ${metrics.outOfStock.map((item) => `${item.sku}(${item.quantity})`).join('、')}`)
  }
  lines.push(`- **待处理退款/退货**：${metrics.pendingReturns} 单`)
  if (metrics.refunded > 0) lines.push(`  （昨日已退款 ${metrics.refunded} 单）`)
  lines.push('')
  const startLabel = localClock(new Date(metrics.range.start), metrics.timeZone)
  const endLabel = localClock(new Date(metrics.range.end), metrics.timeZone)
  lines.push(`> 统计区间：${startLabel.date} ${startLabel.time} ~ ${endLabel.date} ${endLabel.time}（${metrics.timeZone}）`)
  return lines.join('\n')
}

function signDingtalk(secret) {
  const timestamp = Date.now()
  const stringToSign = `${timestamp}\n${secret}`
  const sign = createHmac('sha256', secret).update(stringToSign).digest('base64')
  return `&timestamp=${timestamp}&sign=${encodeURIComponent(sign)}`
}

/**
 * 推送一条消息。
 * channel: dingtalk | wecom | serverchan | pushplus | webhook
 * target: webhook 完整地址 / SendKey / token
 * secret: 仅钉钉加签需要
 */
export async function pushMessage({ channel, target, secret = '' }, title, text) {
  if (typeof target !== 'string' || target === '') throw new Error('缺少推送地址或 Key')
  let url = ''
  let body
  let headers = { 'Content-Type': 'application/json' }

  if (channel === 'dingtalk') {
    url = target.includes('access_token=') ? target : `https://oapi.dingtalk.com/robot/send?access_token=${encodeURIComponent(target)}`
    if (secret !== '') url += signDingtalk(secret)
    body = { msgtype: 'markdown', markdown: { title, text } }
  } else if (channel === 'wecom') {
    url = target.startsWith('http')
      ? target
      : `https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=${encodeURIComponent(target)}`
    body = { msgtype: 'markdown', markdown: { content: text } }
  } else if (channel === 'serverchan') {
    url = target.startsWith('http') ? target : `https://sctapi.ftqq.com/${encodeURIComponent(target)}.send`
    headers = { 'Content-Type': 'application/x-www-form-urlencoded' }
    body = new URLSearchParams({ title, desp: text }).toString()
  } else if (channel === 'pushplus') {
    url = 'https://www.pushplus.plus/send'
    body = { token: target, title, content: text, template: 'markdown' }
  } else if (channel === 'webhook') {
    url = target
    body = { title, text, channel: 'webhook' }
  } else {
    throw new Error(`不支持的推送渠道：${channel}`)
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const raw = await response.text()
  let parsed = null
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = null
  }
  const failed = parsed !== null && (
    parsed.errcode !== undefined && Number(parsed.errcode) !== 0
    || parsed.code !== undefined && Number(parsed.code) !== 200 && Number(parsed.code) !== 0
  )
  if (!response.ok || failed) {
    throw new Error(`推送失败（HTTP ${response.status}）：${raw.slice(0, 200)}`)
  }
  return { ok: true, status: response.status, detail: raw.slice(0, 200) }
}
