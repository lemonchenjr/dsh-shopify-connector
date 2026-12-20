/**
 * 订单报表：把数据集渲染成三张工作表。
 *
 * 时间列写成 "YYYY-MM-DD HH:mm" 文本而不是 Excel 日期序列：
 * 这样不论谁打开，显示的都是店铺时区的时间，且文本排序等价于时间排序。
 */
import { financialLabel, fulfillmentLabel, orderList } from './orders.js'

const ORDER_COLUMNS = [
  { header: '订单号', width: 14 },
  { header: '下单时间', width: 17 },
  { header: '支付时间', width: 17 },
  { header: '支付状态', width: 10 },
  { header: '履约状态', width: 10 },
  { header: '币种', width: 7 },
  { header: '商品金额', width: 11 },
  { header: '运费', width: 9 },
  { header: '税费', width: 9 },
  { header: '折扣', width: 9 },
  { header: '实付', width: 11 },
  { header: '客户', width: 16 },
  { header: '邮箱', width: 24 },
  { header: '电话', width: 14 },
  { header: '收货人', width: 16 },
  { header: '国家', width: 14 },
  { header: '省/州', width: 12 },
  { header: '城市', width: 14 },
  { header: '地址1', width: 30 },
  { header: '地址2', width: 18 },
  { header: '邮编', width: 10 },
  { header: '物流公司', width: 16 },
  { header: '运单号', width: 22 },
  { header: '物流链接', width: 30 },
  { header: '发货时间', width: 17 },
  { header: '标签', width: 22 },
  { header: '备注', width: 26 },
  { header: '渠道', width: 14 },
]

const ITEM_COLUMNS = [
  { header: '订单号', width: 14 },
  { header: 'SKU', width: 18 },
  { header: '商品名', width: 42 },
  { header: '变体', width: 18 },
  { header: '数量', width: 8 },
  { header: '单价', width: 11 },
  { header: '小计', width: 11 },
]

const META_COLUMNS = [
  { header: '项', width: 20 },
  { header: '值', width: 52 },
]

function maskEmail(value) {
  if (typeof value !== 'string' || value === '') return ''
  const at = value.indexOf('@')
  if (at <= 1) return value
  return `${value[0]}***${value.slice(at)}`
}

function maskPhone(value) {
  if (typeof value !== 'string' || value === '') return ''
  const digits = value.replace(/\D/g, '')
  if (digits.length <= 4) return '****'
  return `****${digits.slice(-4)}`
}

function maskName(value) {
  if (typeof value !== 'string' || value === '') return ''
  if (value.length === 1) return '*'
  return `${value[0]}${'*'.repeat(Math.min(2, value.length - 1))}`
}

function money(value) {
  return { money: Math.round(Number(value ?? 0) * 100) / 100 }
}

function text(value) {
  return typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value)
}

/** @returns {{name: string, columns: any[], rows: any[][]}[]} */
export function buildOrderSheets(records, meta) {
  const mask = meta.maskPII === true
  const orderRows = records.map((order) => [
    text(order.name),
    text(order.createdAt ? meta.local(order.createdAt) : ''),
    text(order.processedAt ? meta.local(order.processedAt) : ''),
    financialLabel(text(order.financialStatus)),
    fulfillmentLabel(text(order.fulfillmentStatus)),
    text(order.currency),
    money(order.subtotal),
    money(order.shipping),
    money(order.tax),
    money(order.discount),
    money(order.total),
    mask ? maskName(text(order.customer)) : text(order.customer),
    mask ? maskEmail(text(order.email)) : text(order.email),
    mask ? maskPhone(text(order.phone)) : text(order.phone),
    mask ? maskName(text(order.recipient)) : text(order.recipient),
    text(order.country),
    text(order.province),
    text(order.city),
    text(order.address1),
    text(order.address2),
    text(order.zip),
    text(order.trackingCompany),
    text(order.trackingNumber),
    text(order.trackingUrl),
    text(order.shippedAt),
    text(order.tags),
    { text: text(order.note), style: 'wrap' },
    text(order.channel),
  ])

  const itemRows = []
  for (const order of records) {
    for (const item of order.lineItems ?? []) {
      itemRows.push([
        text(order.name),
        text(item.sku),
        text(item.title),
        text(item.variant),
        item.quantity,
        money(item.unitPrice),
        money(item.total),
      ])
    }
  }

  const total = records.reduce((sum, order) => sum + (Number(order.total) || 0), 0)
  const metaRows = [
    ['导出时间', { date: new Date() }],
    ['店铺', text(meta.shop)],
    ['时区', text(meta.timeZone)],
    ['币种', text(meta.currency)],
    ['订单数', records.length],
    ['明细行数', itemRows.length],
    ['实付合计', money(total)],
    ['数据游标', text(meta.since || '全量')],
    ['脱敏', mask ? '开启（邮箱打码、电话留后四位、姓名保留首字）' : '关闭'],
    ['插件版本', text(meta.version)],
    ['说明', { text: '本文件由插件从本地数据集生成；请勿直接编辑，重新导出会覆盖。', style: 'wrap' }],
  ]

  return [
    { name: '订单', columns: ORDER_COLUMNS, rows: orderRows, selected: true },
    { name: '明细', columns: ITEM_COLUMNS, rows: itemRows },
    { name: '元信息', columns: META_COLUMNS, rows: metaRows },
  ]
}

export { ORDER_COLUMNS, ITEM_COLUMNS, META_COLUMNS }
