/**
 * 物流视图：从订单数据集派生发货清单。
 *
 * 基础层只用 Shopify 履约数据（承运商、单号、官方追踪链接），不依赖第三方；
 * 第三方轨迹（17TRACK / 快递100）留出 provider 接缝，等拿到 Key 再接。
 */

export const SHIPMENT_STATUS = {
  pending: '待发货',
  shipped: '已发货',
  missing: '缺单号',
}

const CARRIER_NAMES = {
  usps: 'USPS',
  ups: 'UPS',
  fedex: 'FedEx',
  dhl: 'DHL',
  'dhl express': 'DHL Express',
  'china post': 'China Post',
  'china ems': 'China EMS',
  yunexpress: 'YunExpress',
  '4px': '4PX',
  sfexpress: '顺丰',
  'sf express': '顺丰',
}

function carrierName(value) {
  if (typeof value !== 'string' || value === '') return ''
  const key = value.trim().toLowerCase()
  return CARRIER_NAMES[key] ?? value
}

/** 官方追踪链接兜底：只有单号没有 URL 时，按承运商拼一个。 */
function trackingUrl(carrier, number, provided) {
  if (typeof provided === 'string' && provided !== '') return provided
  if (number === '') return ''
  const key = carrier.toLowerCase()
  if (key.includes('usps')) return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(number)}`
  if (key.includes('ups')) return `https://www.ups.com/track?tracknum=${encodeURIComponent(number)}`
  if (key.includes('fedex')) return `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(number)}`
  if (key.includes('dhl')) return `https://www.dhl.com/global-en/home/tracking.html?tracking-id=${encodeURIComponent(number)}`
  return ''
}

/** 订单 → 发货条目。 */
export function shipmentOf(order) {
  const status = order.fulfillmentStatus
  const shipped = order.shippedAt !== ''
    || status === 'FULFILLED' || status === 'PARTIALLY_FULFILLED'
  const hasTracking = order.trackingNumber !== ''
  const state = shipped ? (hasTracking ? 'shipped' : 'missing') : 'pending'
  const carrier = carrierName(order.trackingCompany)
    || (hasTracking ? '未知承运商' : '')
  return {
    orderId: order.id,
    orderName: order.name,
    createdAt: order.createdAt,
    shippedAt: order.shippedAt,
    status: state,
    statusLabel: SHIPMENT_STATUS[state],
    carrier,
    trackingNumber: order.trackingNumber,
    trackingUrl: trackingUrl(carrier, order.trackingNumber, order.trackingUrl),
    customer: order.customer,
    country: order.country,
    city: order.city,
    currency: order.currency,
    total: order.total,
    itemCount: (order.lineItems ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    tags: order.tags,
  }
}

export function shipmentList(orders) {
  return orders.map(shipmentOf).sort((left, right) => {
    if (left.shippedAt !== right.shippedAt) return right.shippedAt.localeCompare(left.shippedAt)
    return right.createdAt.localeCompare(left.createdAt)
  })
}

export function shipmentStats(shipments) {
  const stats = { total: shipments.length, shipped: 0, pending: 0, missing: 0 }
  for (const shipment of shipments) stats[shipment.status] += 1
  return stats
}

export function filterShipments(shipments, { status = 'all', query = '' } = {}) {
  const needle = String(query ?? '').trim().toLowerCase()
  return shipments.filter((shipment) => {
    if (status !== 'all' && shipment.status !== status) return false
    if (needle === '') return true
    const haystack = [shipment.orderName, shipment.carrier, shipment.trackingNumber, shipment.customer, shipment.country]
      .join(' ')
      .toLowerCase()
    return haystack.includes(needle)
  })
}
