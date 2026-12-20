/** 商品目录操作：新建、删除（回收站）、图片上传。 */
import { mkdir, readdir, readFile, rename, writeFile } from './fsx.js'
import { join } from 'node:path'
import { DEFAULT_PRODUCT_TEMPLATE } from './template.js'
import { stripOrderPrefix } from './product.js'
import { scan } from './sync.js'

function pad2(value) {
  return String(value).padStart(2, '0')
}

function nextOrder(names) {
  let max = 0
  for (const name of names) {
    const match = /^(\d{2})-/.exec(name)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return max + 1
}

export async function createProduct(store, input) {
  const root = store.paths.products
  const handle = String(input?.handle ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  if (handle === '') throw new Error('Handle 不能为空（只能小写字母、数字、连字符）')
  const title = String(input?.title ?? '').trim() || handle
  const categoryName = String(input?.category ?? '').trim() || 'uncategorized'

  let categories = []
  try {
    categories = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  } catch {
    categories = []
  }
  let categoryFolder = categories.find((name) => stripOrderPrefix(name) === stripOrderPrefix(categoryName))
  if (categoryFolder === undefined) {
    categoryFolder = `${pad2(nextOrder(categories))}-${stripOrderPrefix(categoryName)}`
    await mkdir(join(root, categoryFolder), { recursive: true })
  }
  const categoryDir = join(root, categoryFolder)
  const entries = await readdir(categoryDir, { withFileTypes: true })
  const existing = entries.map((entry) => entry.name)
  if (existing.some((name) => stripOrderPrefix(name) === handle)) throw new Error(`商品已存在：${handle}`)
  const folder = `${pad2(nextOrder(existing))}-${handle}`
  const dir = join(categoryDir, folder)
  await mkdir(join(dir, 'images'), { recursive: true })

  const price = String(input?.price ?? '0.00')
  const status = String(input?.status ?? 'draft').toLowerCase()
  const sku = String(input?.sku ?? '')
  const text = DEFAULT_PRODUCT_TEMPLATE
    .replace(/^# .*$/m, `# ${title}`)
    .replace(/^- Handle: .*$/m, `- Handle: ${handle}`)
    .replace(/^- 分类: .*$/m, `- 分类: ${stripOrderPrefix(categoryName)}`)
    .replace(/^- 状态: .*$/m, `- 状态: ${status}`)
    .replace(/^- 英文标题: .*$/m, `- 英文标题: ${title}`)
    .replace(/\| Default \| 0\.00 \| \| \| 0 \|/, `| Default | ${price} | | ${sku} | 0 |`)
  await writeFile(join(dir, 'product.md'), text.replace(/\n/g, '\r\n'), 'utf8')
  return { handle, title, folder, categoryFolder, dir }
}

/** 删除：本地移到 .trash；可选同时删线上。 */
export async function deleteProducts(store, client, handles, { deleteRemote = false } = {}) {
  const scanned = await scan(store)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const trash = join(store.settings.dataRoot, '.trash', stamp)
  const syncState = await store.loadState()
  const results = []
  for (const handle of handles) {
    const item = scanned.items.find((entry) => entry.handle === handle)
    if (item === undefined) {
      results.push({ handle, ok: false, error: '本地找不到该商品' })
      continue
    }
    try {
      if (deleteRemote === true && client !== null && client !== undefined) {
        let productId = syncState.products[handle]?.productId
        if (productId === undefined) {
          const data = await client.graphql(
            `query ByHandle($query: String!) { products(first: 1, query: $query) { nodes { id } } }`,
            { query: `handle:${handle}` },
          )
          productId = data.products?.nodes?.[0]?.id
        }
        if (productId !== undefined) {
          const data = await client.graphql(
            `mutation Delete($input: ProductDeleteInput!) {
              productDelete(input: $input) { deletedProductId userErrors { field message } }
            }`,
            { input: { id: productId } },
          )
          const errors = data.productDelete?.userErrors ?? []
          if (errors.length > 0) throw new Error(errors.map((entry) => entry.message).join('; '))
        }
        delete syncState.products[handle]
      }
      const target = join(trash, item.categoryFolder, item.folder)
      await mkdir(join(trash, item.categoryFolder), { recursive: true })
      await rename(item.dir, target)
      results.push({ handle, ok: true, trashed: target, remote: deleteRemote === true })
    } catch (cause) {
      results.push({ handle, ok: false, error: cause instanceof Error ? cause.message : String(cause) })
    }
  }
  if (deleteRemote === true) await store.saveState(syncState)
  return { results, ok: results.filter((entry) => entry.ok).length, failed: results.filter((entry) => !entry.ok).length }
}

export async function uploadImage(store, handle, filename, base64) {
  const scanned = await scan(store)
  const item = scanned.items.find((entry) => entry.handle === handle)
  if (item === undefined) throw new Error('找不到该商品')
  const safe = String(filename ?? '').replace(/[\\/:*?"<>|]/g, '-')
  if (safe === '') throw new Error('文件名不能为空')
  const bytes = Buffer.from(String(base64 ?? '').replace(/^data:[^;]+;base64,/, ''), 'base64')
  if (bytes.length === 0) throw new Error('图片内容为空')
  const target = join(item.dir, 'images', safe)
  await writeFile(target, bytes)
  return { name: safe, bytes: bytes.length }
}

export { DEFAULT_PRODUCT_TEMPLATE }
