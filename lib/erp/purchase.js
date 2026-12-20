/**
 * 采购：供应商、采购单、到货入库。
 *
 * 状态：draft → ordered → partial → received → closed / cancelled
 * 入库：先写本地（pending），再调 Shopify，成功后 confirmed 并写成本批次。
 */
import { erpPaths, appendLedger, listJson, nextId, readJson, readLedger, writeJson } from './store.js'
import { addLayer } from './cost.js'
import { adjustQuantities, defaultLocation, variantIndex } from './inventory-api.js'

const PO_STATUS = ['draft', 'ordered', 'partial', 'received', 'closed', 'cancelled']

export async function listSuppliers(dataRoot) {
  const value = await readJson(erpPaths(dataRoot).suppliers, { items: [] })
  return value.items ?? []
}

export async function saveSupplier(dataRoot, input) {
  const value = await readJson(erpPaths(dataRoot).suppliers, { items: [] })
  const items = Array.isArray(value.items) ? value.items : []
  if (input?.id) {
    const index = items.findIndex((item) => item.id === input.id)
    if (index < 0) throw new Error('供应商不存在')
    items[index] = { ...items[index], ...input, updatedAt: new Date().toISOString() }
    await writeJson(erpPaths(dataRoot).suppliers, { items })
    return items[index]
  }
  const supplier = {
    id: nextId('SUP', items.map((item) => item.id)),
    name: String(input?.name ?? '').trim() || '未命名供应商',
    contact: String(input?.contact ?? ''),
    email: String(input?.email ?? ''),
    currency: String(input?.currency ?? 'USD'),
    leadDays: Number(input?.leadDays ?? 30) || 30,
    note: String(input?.note ?? ''),
    createdAt: new Date().toISOString(),
  }
  items.push(supplier)
  await writeJson(erpPaths(dataRoot).suppliers, { items })
  return supplier
}

export async function deleteSupplier(dataRoot, id) {
  const orders = await listOrders(dataRoot)
  if (orders.some((order) => order.supplierId === id)) throw new Error('该供应商已被采购单引用，不能删除')
  const value = await readJson(erpPaths(dataRoot).suppliers, { items: [] })
  value.items = (value.items ?? []).filter((item) => item.id !== id)
  await writeJson(erpPaths(dataRoot).suppliers, value)
  return { ok: true }
}

function poPath(dataRoot, id) {
  return `${erpPaths(dataRoot).poDir}/${id}.json`
}

export async function listOrders(dataRoot) {
  return listJson(erpPaths(dataRoot).poDir)
}

export async function getOrder(dataRoot, id) {
  return readJson(poPath(dataRoot, id), null)
}

export async function saveOrder(dataRoot, input) {
  const id = String(input?.id ?? '')
  if (id === '') {
    const existing = await listOrders(dataRoot)
    const order = {
      id: nextId('PO', existing.map((item) => item.id)),
      supplierId: String(input?.supplierId ?? ''),
      status: 'draft',
      currency: String(input?.currency ?? 'USD'),
      orderedAt: '',
      expectedAt: String(input?.expectedAt ?? ''),
      shipping: Number(input?.shipping ?? 0) || 0,
      duty: Number(input?.duty ?? 0) || 0,
      note: String(input?.note ?? ''),
      lines: normalizeLines(input?.lines),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await writeJson(poPath(dataRoot, order.id), order)
    return order
  }
  const current = await getOrder(dataRoot, id)
  if (current === null) throw new Error('采购单不存在')
  if (current.status !== 'draft') throw new Error(`当前状态 ${current.status} 不允许编辑`)
  const next = {
    ...current,
    ...input,
    lines: normalizeLines(input?.lines ?? current.lines),
    status: 'draft',
    updatedAt: new Date().toISOString(),
  }
  await writeJson(poPath(dataRoot, id), next)
  return next
}

function normalizeLines(lines) {
  if (!Array.isArray(lines)) return []
  return lines
    .filter((line) => String(line?.sku ?? '').trim() !== '')
    .map((line) => ({
      sku: String(line.sku).trim(),
      title: String(line.title ?? ''),
      variantId: String(line.variantId ?? ''),
      qty: Math.max(0, Math.round(Number(line.qty ?? 0))),
      received: Math.max(0, Math.round(Number(line.received ?? 0))),
      price: Number(line.price ?? 0) || 0,
    }))
}

export async function markOrdered(dataRoot, id) {
  const order = await getOrder(dataRoot, id)
  if (order === null) throw new Error('采购单不存在')
  if (order.status !== 'draft') throw new Error('只有草稿可以下单')
  order.status = 'ordered'
  order.orderedAt = new Date().toISOString()
  await writeJson(poPath(dataRoot, id), order)
  await writeJson(`${erpPaths(dataRoot).poDir}/${id}.json`, order)
  return order
}

export async function cancelOrder(dataRoot, id) {
  const order = await getOrder(dataRoot, id)
  if (order === null) throw new Error('采购单不存在')
  if (!['draft', 'ordered'].includes(order.status)) throw new Error('当前状态不能取消')
  if (order.lines.some((line) => line.received > 0)) throw new Error('已有到货，不能取消')
  order.status = 'cancelled'
  order.updatedAt = new Date().toISOString()
  await writeJson(poPath(dataRoot, id), order)
  return order
}

/** 到货入库：写本地 → 调 Shopify → 成本批次 → 更新采购单。 */
export async function receiveOrder(dataRoot, client, input) {
  const id = String(input?.poId ?? '')
  const order = await getOrder(dataRoot, id)
  if (order === null) throw new Error('采购单不存在')
  if (!['ordered', 'partial'].includes(order.status)) throw new Error('采购单尚未下单或已结束')

  const operationId = String(input?.operationId ?? `RCPT-${id}-${Date.now()}`)
  const receiptsDir = erpPaths(dataRoot).receiptDir
  const existing = (await listJson(receiptsDir)).find((item) => item.operationId === operationId)
  if (existing?.status === 'confirmed') return existing

  const requested = normalizeLines(input?.lines).filter((line) => line.qty > 0)
  if (requested.length === 0) throw new Error('没有到货数量')
  const lines = []
  for (const line of requested) {
    const poLine = order.lines.find((item) => item.sku === line.sku)
    if (poLine === undefined) throw new Error(`采购单里没有 ${line.sku}`)
    const pending = poLine.qty - poLine.received
    if (line.qty > pending) throw new Error(`${line.sku} 到货 ${line.qty} 超过未到数量 ${pending}`)
    lines.push({ ...poLine, qty: line.qty, unitCost: Number(line.price ?? poLine.price) || 0 })
  }

  const totalQty = lines.reduce((sum, line) => sum + line.qty, 0)
  const shipping = Number(input?.shipping ?? 0) || 0
  const duty = Number(input?.duty ?? 0) || 0
  const shareTotal = shipping + duty

  const variants = await variantIndex(client, lines.map((line) => line.sku))
  const missing = lines.filter((line) => !variants.has(line.sku))
  if (missing.length > 0) throw new Error(`线上找不到 SKU：${missing.map((line) => line.sku).join('、')}`)

  const receiptId = existing?.id ?? nextId('RCPT', (await listJson(receiptsDir)).map((item) => item.id))
  const receipt = {
    id: receiptId,
    poId: id,
    supplierId: order.supplierId,
    receivedAt: new Date().toISOString(),
    operationId,
    shippingShare: shipping,
    dutyShare: duty,
    lines: lines.map((line) => {
      const share = totalQty === 0 ? 0 : (shareTotal * line.qty) / totalQty
      return {
        sku: line.sku,
        qty: line.qty,
        unitCost: line.unitCost,
        share: Number(share.toFixed(2)),
        landedUnitCost: line.qty === 0 ? 0 : Number(((line.unitCost * line.qty + share) / line.qty).toFixed(4)),
      }
    }),
    status: 'pending',
  }
  await writeJson(`${receiptsDir}/${receiptId}.json`, receipt)

  const location = await defaultLocation(client)
  if (location === null) throw new Error('店铺没有 location，无法写入库存')

  try {
    await adjustQuantities(client, {
      locationId: location.id,
      reason: 'received',
      key: operationId,
      changes: lines.map((line) => ({
        delta: line.qty,
        inventoryItemId: variants.get(line.sku).inventoryItem.id,
        from: Number(variants.get(line.sku).inventoryQuantity ?? 0),
      })),
    })
  } catch (cause) {
    receipt.status = 'failed'
    receipt.error = cause instanceof Error ? cause.message : String(cause)
    await writeJson(`${receiptsDir}/${receiptId}.json`, receipt)
    throw new Error(`Shopify 写入失败：${receipt.error}`)
  }

  receipt.status = 'confirmed'
  receipt.locationId = location.id
  receipt.confirmedAt = new Date().toISOString()
  await writeJson(`${receiptsDir}/${receiptId}.json`, receipt)

  // Shopify 成功后写本地流水（confirmed）
  for (const line of receipt.lines) {
    const before = Number(variants.get(line.sku)?.inventoryQuantity ?? 0)
    await appendLedger(dataRoot, {
      id: `LED-${Date.now()}-${line.sku}`,
      at: new Date().toISOString(),
      sku: line.sku,
      delta: line.qty,
      reason: 'received',
      docType: 'receipt',
      docId: receiptId,
      before,
      after: before + line.qty,
      operationId,
      status: 'confirmed',
      shopify: { ok: true, at: new Date().toISOString() },
    })
  }

  for (const line of receipt.lines) {
    await addLayer(dataRoot, {
      sku: line.sku,
      batch: receiptId,
      qty: line.qty,
      unitCost: line.unitCost,
      share: line.share,
    })
    const remaining = order.lines.filter((item) => item.sku !== line.sku)
    const target = order.lines.find((item) => item.sku === line.sku)
    order.lines = [...remaining, { ...target, received: target.received + line.qty }].sort((a, b) => a.sku.localeCompare(b.sku))
  }
  const allReceived = order.lines.every((line) => line.received >= line.qty)
  order.status = allReceived ? 'received' : 'partial'
  order.updatedAt = new Date().toISOString()
  await writeJson(poPath(dataRoot, id), order)
  return receipt
}

export async function retryReceipt(dataRoot, client, receiptId) {
  const receipt = await readJson(`${erpPaths(dataRoot).receiptDir}/${receiptId}.json`, null)
  if (receipt === null) throw new Error('到货单不存在')
  if (receipt.status === 'confirmed') return receipt
  const order = await getOrder(dataRoot, receipt.poId)
  return receiveOrder(dataRoot, client, {
    poId: receipt.poId,
    operationId: receipt.operationId,
    shipping: receipt.shippingShare,
    duty: receipt.dutyShare,
    lines: receipt.lines.map((line) => ({ sku: line.sku, qty: line.qty, price: line.unitCost })),
    orderHint: order,
  })
}

/** 从补货建议生成采购草稿。 */
export async function createFromSuggestions(dataRoot, items, { supplierId = '', currency = 'USD' } = {}) {
  const lines = (items ?? [])
    .filter((item) => Number(item.suggested ?? 0) > 0)
    .map((item) => ({
      sku: String(item.sku),
      title: String(item.title ?? ''),
      qty: Number(item.suggested),
      price: Number(item.cost ?? 0),
    }))
  if (lines.length === 0) throw new Error('没有需要补货的 SKU')
  return saveOrder(dataRoot, { supplierId, currency, lines, note: '由补货建议生成' })
}

export async function listReceipts(dataRoot) {
  return listJson(erpPaths(dataRoot).receiptDir)
}

export { PO_STATUS }
