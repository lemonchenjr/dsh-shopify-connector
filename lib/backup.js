/**
 * 数据快照：把订单、客户、商品、折扣码导出成 JSON，存到本地目录，可下载与对比。
 *
 * 只读导出，不含凭据；默认保留最近 8 份。
 */
import { mkdir, readdir, readFile, rm, stat, writeFile } from './fsx.js'
import { join } from 'node:path'

const DEFAULT_KEEP = 8

const ORDERS_QUERY = `query BackupOrders($cursor: String) {
  orders(first: 100, after: $cursor, sortKey: CREATED_AT, reverse: true) {
    nodes {
      id name createdAt updatedAt
      displayFinancialStatus displayFulfillmentStatus
      email contactEmail phone
      totalPriceSet { shopMoney { amount currencyCode } }
      lineItems(first: 50) { nodes { sku title quantity } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

const CUSTOMERS_QUERY = `query BackupCustomers($cursor: String) {
  customers(first: 100, after: $cursor) {
    nodes { id email firstName lastName createdAt numberOfOrders amountSpent { amount currencyCode } }
    pageInfo { hasNextPage endCursor }
  }
}`

const PRODUCTS_QUERY = `query BackupProducts($cursor: String) {
  products(first: 100, after: $cursor) {
    nodes {
      id title handle status productType vendor updatedAt
      variants(first: 100) { nodes { id sku price inventoryQuantity } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

const DISCOUNTS_QUERY = `query BackupDiscounts($cursor: String) {
  discountNodes(first: 100, after: $cursor) {
    nodes {
      id
      discount {
        ... on DiscountCodeBasic { title status startsAt endsAt codes(first: 5) { nodes { code } } }
        ... on DiscountCodeFreeShipping { title status startsAt endsAt }
        ... on DiscountAutomaticBasic { title status startsAt endsAt }
      }
    }
    pageInfo { hasNextPage endCursor }
  }
}`

async function paginate(client, query, pick, limitPages = 20) {
  const items = []
  let cursor = null
  for (let page = 0; page < limitPages; page += 1) {
    const data = await client.graphql(query, { cursor })
    const connection = pick(data)
    if (!connection) break
    for (const node of connection.nodes ?? []) items.push(node)
    if (!connection.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor
  }
  return items
}

function stamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

export function backupRoot(dataRoot) {
  return join(dataRoot, 'backups')
}

export async function runBackup(client, dataRoot, { keep = DEFAULT_KEEP } = {}) {
  const startedAt = new Date().toISOString()
  const name = stamp()
  const dir = join(backupRoot(dataRoot), name)
  await mkdir(dir, { recursive: true })

  const [orders, customers, products, discounts] = await Promise.all([
    paginate(client, ORDERS_QUERY, (data) => data.orders).catch(() => []),
    paginate(client, CUSTOMERS_QUERY, (data) => data.customers, 5).catch(() => []),
    paginate(client, PRODUCTS_QUERY, (data) => data.products, 5).catch(() => []),
    paginate(client, DISCOUNTS_QUERY, (data) => data.discountNodes, 5).catch(() => []),
  ])

  const files = [
    ['orders.json', orders],
    ['customers.json', customers],
    ['products.json', products],
    ['discounts.json', discounts],
  ]
  let bytes = 0
  for (const [file, value] of files) {
    const text = `${JSON.stringify(value, null, 2)}\n`
    await writeFile(join(dir, file), text, 'utf8')
    bytes += Buffer.byteLength(text)
  }

  const manifest = {
    name,
    startedAt,
    counts: {
      orders: orders.length,
      customers: customers.length,
      products: products.length,
      discounts: discounts.length,
    },
    files: files.map(([file]) => file),
    bytes,
  }
  await writeFile(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

  await prune(dataRoot, keep)
  return manifest
}

async function prune(dataRoot, keep) {
  const list = await listBackups(dataRoot)
  for (const entry of list.slice(keep)) {
    try {
      await rm(join(backupRoot(dataRoot), entry.name), { recursive: true, force: true })
    } catch {
      /* 删除失败不影响本次备份 */
    }
  }
}

export async function listBackups(dataRoot) {
  const root = backupRoot(dataRoot)
  let names = []
  try {
    names = (await readdir(root)).filter((name) => /^\d{8}-\d{6}$/.test(name))
  } catch {
    return []
  }
  const items = []
  for (const name of names.sort().reverse()) {
    try {
      const manifest = JSON.parse(await readFile(join(root, name, 'manifest.json'), 'utf8'))
      items.push(manifest)
    } catch {
      items.push({ name, startedAt: '', counts: {}, bytes: 0, broken: true })
    }
  }
  return items
}

export async function backupSize(dataRoot, name) {
  try {
    const info = await stat(join(backupRoot(dataRoot), name))
    return info.size
  } catch {
    return 0
  }
}
