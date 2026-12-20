/** 日对账：本地账面 vs Shopify available；差异 > 1 才标红。 */
import { allLedgerRows, bookFromLatest, erpPaths, readJson, writeJson } from './store.js'
import { variantIndex } from './inventory-api.js'

const THRESHOLD = 1

export async function runReconcile(dataRoot, client) {
  const rows = await allLedgerRows(dataRoot)
  const book = bookFromLatest(rows)
  const skus = [...book.keys()].filter((sku) => sku !== '')
  const variants = skus.length === 0 ? new Map() : await variantIndex(client, skus)
  const items = skus.map((sku) => {
    const local = book.get(sku) ?? 0
    const variant = variants.get(sku)
    const remote = variant === undefined ? null : Number(variant.inventoryQuantity ?? 0)
    const diff = remote === null ? null : local - remote
    let status = 'ok'
    if (remote === null) status = 'missing'
    else if (Math.abs(diff) > THRESHOLD) status = diff > 0 ? 'localHigh' : 'localLow'
    return { sku, local, shopify: remote, diff, status }
  })
  const snapshot = {
    date: new Date().toISOString().slice(0, 10),
    at: new Date().toISOString(),
    threshold: THRESHOLD,
    items,
    summary: {
      total: items.length,
      ok: items.filter((item) => item.status === 'ok').length,
      localHigh: items.filter((item) => item.status === 'localHigh').length,
      localLow: items.filter((item) => item.status === 'localLow').length,
      missing: items.filter((item) => item.status === 'missing').length,
    },
  }
  await writeJson(`${erpPaths(dataRoot).reconcileDir}/${snapshot.date}.json`, snapshot)
  return snapshot
}

export async function lastReconcile(dataRoot) {
  const path = `${erpPaths(dataRoot).reconcileDir}/${new Date().toISOString().slice(0, 10)}.json`
  return readJson(path, null)
}
