/** 采购单 Excel：汇总 + 明细。 */
export function poSheets(order, supplier) {
  const lines = order.lines ?? []
  const goods = lines.reduce((sum, line) => sum + line.qty * line.price, 0)
  const total = goods + Number(order.shipping ?? 0) + Number(order.duty ?? 0)
  const summary = [
    ['采购单号', order.id],
    ['供应商', supplier?.name ?? ''],
    ['供应商联系人', supplier?.contact ?? ''],
    ['币种', order.currency],
    ['状态', order.status],
    ['下单日期', order.orderedAt === '' ? '' : { date: new Date(order.orderedAt) }],
    ['预计到货', order.expectedAt === '' ? '' : { date: new Date(order.expectedAt) }],
    ['货款', Number(goods.toFixed(2))],
    ['运费', Number(order.shipping ?? 0)],
    ['关税', Number(order.duty ?? 0)],
    ['合计', Number(total.toFixed(2))],
    ['备注', { text: order.note ?? '', style: 'wrap' }],
  ]
  const details = lines.map((line, index) => [
    index + 1,
    line.sku,
    { text: line.title ?? '', style: 'wrap' },
    line.qty,
    line.received,
    line.price,
    Number((line.qty * line.price).toFixed(2)),
  ])
  return [
    {
      name: '采购单',
      columns: [
        { header: '项', width: 22 },
        { header: '值', width: 34 },
      ],
      rows: summary,
    },
    {
      name: '明细',
      columns: [
        { header: '#', width: 6 },
        { header: 'SKU', width: 24 },
        { header: '商品', width: 40 },
        { header: '数量', width: 10 },
        { header: '已到', width: 10 },
        { header: '单价', width: 12 },
        { header: '金额', width: 12 },
      ],
      rows: details,
    },
  ]
}
