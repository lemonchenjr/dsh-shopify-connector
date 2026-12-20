/** 手工调整与盘点：写入 Shopify 成功后记流水。 */
import { appendLedger, allLedgerRows, bookFromLedger, erpPaths, listJson, nextId, readJson, writeJson } from './store.js'
import { adjustQuantities, defaultLocation, variantForSku, variantIndex } from './inventory-api.js'
import { consume } from './cost.js'

async function bookBefore(dataRoot, sku) {
  const rows = await allLedgerRows(dataRoot)
  return bookFromLedger(rows).get(sku) ?? 0
}

export async function adjustStock(dataRoot, client, { sku, delta, reason = 'correction', note = '', docId = '' }) {
  const amount = Math.round(Number(delta))
  if (!Number.isFinite(amount) || amount === 0) throw new Error('调整数量不能为 0')
  const variant = await variantForSku(client, sku)
  if (variant === null) throw new Error(`线上找不到 SKU：${sku}`)
  const location = await defaultLocation(client)
  if (location === null) throw new Error('店铺没有 location')

  const before = Number(variant.inventoryQuantity ?? 0)
  const id = `ADJ-${Date.now()}`
  try {
    await adjustQuantities(client, {
      locationId: location.id,
      reason: reason === 'damaged' ? 'damaged' : 'correction',
      key: id,
      changes: [{ delta: amount, inventoryItemId: variant.inventoryItem.id, from: Number(variant.inventoryQuantity ?? 0) }],
    })
  } catch (cause) {
    await appendLedger(dataRoot, {
      id, at: new Date().toISOString(), sku, delta: amount, reason, docType: 'manual',
      docId: docId || id, before, after: before, note, status: 'failed',
      shopify: { ok: false, error: cause instanceof Error ? cause.message : String(cause) },
    })
    throw cause
  }

  await appendLedger(dataRoot, {
    id, at: new Date().toISOString(), sku, delta: amount, reason, docType: 'manual',
    docId: docId || id, before, after: before + amount, note, status: 'confirmed',
    shopify: { ok: true, at: new Date().toISOString(), locationId: location.id },
  })
  if (amount < 0) await consume(dataRoot, sku, -amount)
  return { id, sku, delta: amount, before, after: before + amount }
}

/** 盘点预览：本地账面 + 线上数量。 */
export async function stocktakePreview(dataRoot, client) {
  const rows = await allLedgerRows(dataRoot)
  const book = bookFromLedger(rows)
  const skus = [...book.keys()].filter((sku) => sku !== '')
  const variants = await variantIndex(client, skus)
  const items = skus.map((sku) => {
    const local = book.get(sku) ?? 0
    const remote = variants.get(sku)?.inventoryQuantity
    return {
      sku,
      local,
      shopify: remote === undefined ? null : Number(remote),
      diff: remote === undefined ? null : local - Number(remote),
    }
  })
  return { items }
}

/** 提交盘点：只处理有差异的行。 */
export async function stocktakeConfirm(dataRoot, client, counts) {
  const results = []
  for (const item of counts ?? []) {
    const actual = Math.round(Number(item?.actual))
    const local = Math.round(Number(item?.local))
    if (!Number.isFinite(actual) || !Number.isFinite(local) || actual === local) continue
    try {
      const result = await adjustStock(dataRoot, client, {
        sku: String(item.sku),
        delta: actual - local,
        reason: 'stocktake',
        note: '盘点调整',
      })
      results.push({ sku: item.sku, ok: true, delta: result.delta })
    } catch (cause) {
      results.push({ sku: item.sku, ok: false, error: cause instanceof Error ? cause.message : String(cause) })
    }
  }
  const id = nextId('ST', (await listJson(erpPaths(dataRoot).stocktakeDir).catch(() => [])).map((entry) => entry.id))
  await writeJson(`${erpPaths(dataRoot).stocktakeDir}/${id}.json`, {
    id,
    at: new Date().toISOString(),
    results,
    count: results.length,
  })
  return { id, results, ok: results.filter((row) => row.ok).length, failed: results.filter((row) => !row.ok).length }
}

export { readJson }
