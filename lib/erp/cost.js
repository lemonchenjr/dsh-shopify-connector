/**
 * 成本：批次 + 移动加权平均。
 *
 * layers: [{ sku, batch, qty, unitCost, landedUnitCost, receivedAt }]
 * 加权成本 = Σ(剩余数量 × 到岸单价) / Σ(剩余数量)
 */
import { erpPaths, readJson, writeJson, appendLedger, readLedger } from './store.js'

async function load(dataRoot) {
  return readJson(erpPaths(dataRoot).costLayers, { layers: [] })
}

async function save(dataRoot, value) {
  await writeJson(erpPaths(dataRoot).costLayers, value)
}

export async function addLayer(dataRoot, { sku, batch, qty, unitCost, share = 0 }) {
  const value = await load(dataRoot)
  const landedUnitCost = qty === 0 ? 0 : Number(((unitCost * qty + share) / qty).toFixed(4))
  value.layers.push({
    sku,
    batch,
    qty,
    unitCost: Number(unitCost),
    landedUnitCost,
    receivedAt: new Date().toISOString(),
  })
  await save(dataRoot, value)
  return { sku, batch, qty, landedUnitCost }
}

/** 消耗库存时按批次先进先出扣减。 */
export async function consume(dataRoot, sku, qty) {
  const value = await load(dataRoot)
  let remaining = Math.abs(Number(qty))
  const layers = value.layers.filter((layer) => layer.sku === sku && layer.qty > 0)
  let cost = 0
  for (const layer of layers) {
    if (remaining <= 0) break
    const take = Math.min(layer.qty, remaining)
    cost += take * layer.landedUnitCost
    layer.qty -= take
    remaining -= take
  }
  await save(dataRoot, value)
  return Number(cost.toFixed(2))
}

export async function weightedCost(dataRoot, sku) {
  const value = await load(dataRoot)
  const layers = value.layers.filter((layer) => layer.sku === sku && layer.qty > 0)
  const totalQty = layers.reduce((sum, layer) => sum + layer.qty, 0)
  if (totalQty === 0) return { sku, qty: 0, cost: null, layers: [] }
  const total = layers.reduce((sum, layer) => sum + layer.qty * layer.landedUnitCost, 0)
  return { sku, qty: totalQty, cost: Number((total / totalQty).toFixed(4)), layers }
}

export async function allCosts(dataRoot) {
  const value = await load(dataRoot)
  const skus = [...new Set(value.layers.map((layer) => layer.sku))]
  const items = []
  for (const sku of skus) {
    const item = await weightedCost(dataRoot, sku)
    items.push({ ...item, value: item.cost === null ? null : Number((item.cost * item.qty).toFixed(2)) })
  }
  return items
}

/** 用最近一次调整生成成本记录（盘点/手工调整不改变单价，只扣减数量）。 */
export async function recordConsumption(dataRoot, { sku, qty, docId }) {
  const total = await consume(dataRoot, sku, qty)
  if (total > 0) {
    await appendLedger(dataRoot, {
      id: `COST-${Date.now()}`,
      at: new Date().toISOString(),
      sku,
      delta: 0,
      reason: 'cost-consume',
      docType: 'manual',
      docId,
      cost: total,
      status: 'confirmed',
    })
  }
  return total
}
