/**
 * 轻量 ERP 存储层：JSON 文件 + 追加式流水。
 *
 * 目录（相对 dataRoot）：
 *   purchases/suppliers.json / po/<id>.json / receipts/<id>.json
 *   inventory/ledger.jsonl / cost-layers.json / stocktakes/<id>.json
 *   reconciliations/<date>.json
 */
import { appendFile, mkdir, readFile, readdir, rename, writeFile } from '../fsx.js'
import { dirname, join } from 'node:path'

export function erpPaths(dataRoot) {
  return {
    root: join(dataRoot, 'purchases'),
    suppliers: join(dataRoot, 'purchases', 'suppliers.json'),
    poDir: join(dataRoot, 'purchases', 'po'),
    receiptDir: join(dataRoot, 'purchases', 'receipts'),
    inventoryDir: join(dataRoot, 'inventory'),
    ledger: join(dataRoot, 'inventory', 'ledger.jsonl'),
    costLayers: join(dataRoot, 'inventory', 'cost-layers.json'),
    stocktakeDir: join(dataRoot, 'inventory', 'stocktakes'),
    reconcileDir: join(dataRoot, 'reconciliations'),
    productMetaDir: join(dataRoot, 'inventory', 'meta'),
  }
}

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

export async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true })
  const temporary = `${file}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await rename(temporary, file)
}

export async function listJson(dir) {
  let names = []
  try {
    names = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort().reverse()
  } catch {
    return []
  }
  const items = []
  for (const name of names) {
    const value = await readJson(join(dir, name), null)
    if (value !== null) items.push(value)
  }
  return items
}

export function nextId(prefix, existing) {
  const year = new Date().getFullYear()
  const pattern = new RegExp(`^${prefix}-${year}-(\\d{4})$`)
  let max = 0
  for (const id of existing) {
    const match = pattern.exec(String(id ?? ''))
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `${prefix}-${year}-${String(max + 1).padStart(4, '0')}`
}

/** 追加一条库存流水；只追加，不修改。 */
export async function appendLedger(dataRoot, entry) {
  const file = erpPaths(dataRoot).ledger
  await mkdir(dirname(file), { recursive: true })
  await appendFile(file, `${JSON.stringify(entry)}\n`, 'utf8')
  return entry
}

export async function readLedger(dataRoot, { sku = '', docId = '', limit = 200 } = {}) {
  const file = erpPaths(dataRoot).ledger
  let text = ''
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return []
  }
  const rows = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    try {
      rows.push(JSON.parse(line))
    } catch {
      /* 跳过损坏行 */
    }
  }
  const filtered = rows.filter((row) => (sku === '' || row.sku === sku) && (docId === '' || row.docId === docId))
  return filtered.slice(-limit).reverse()
}

/** 本地账面数量：Σ 已确认流水 delta。 */
export function bookFromLedger(rows) {
  const map = new Map()
  for (const row of rows) {
    if (row.status !== 'confirmed') continue
    map.set(row.sku, (map.get(row.sku) ?? 0) + Number(row.delta ?? 0))
  }
  return map
}

/** 账面数量：取每个 SKU 最新一条已确认流水的 after（含期初）。 */
export function bookFromLatest(rows) {
  const map = new Map()
  for (const row of rows) {
    if (row.status !== 'confirmed') continue
    const current = map.get(row.sku)
    if (current === undefined || String(row.at) >= String(current.at)) map.set(row.sku, row)
  }
  const values = new Map()
  for (const [sku, row] of map) values.set(sku, Number(row.after ?? 0))
  return values
}

export async function allLedgerRows(dataRoot) {
  const file = erpPaths(dataRoot).ledger
  let text = ''
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return []
  }
  const rows = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    try {
      rows.push(JSON.parse(line))
    } catch {
      /* ignore */
    }
  }
  return rows
}
