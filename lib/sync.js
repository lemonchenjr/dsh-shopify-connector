/**
 * 商品同步：扫描 → 生成计划 → 执行。
 *
 * 原则：文件即真相；只发有变化的商品；每一步都能单独跑；
 * 失败只影响当前商品，不回滚其它商品。
 */
import { mkdir, readdir, readFile } from './fsx.js'
import { basename, join } from 'node:path'
import { contentHash, fileHash, parseProductMd, readImages, stripOrderPrefix, toMoney, toOptionValues, validateProduct } from './product.js'

function isDirEntry(entry) {
  return entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.')
}

/** 扫描 products/，返回全部商品及其校验结果。 */
export async function scan(store) {
  const root = store.paths.products
  const items = []
  const categories = []
  let categoryEntries
  try {
    categoryEntries = await readdir(root, { withFileTypes: true })
  } catch {
    // 目录不存在：自动建出来，交给用户往里放商品
    await mkdir(root, { recursive: true })
    return { items, categories, created: true, empty: true }
  }

  for (const categoryEntry of categoryEntries.filter(isDirEntry)) {
    const categoryDir = join(root, categoryEntry.name)
    categories.push(categoryEntry.name)
    let productEntries
    try {
      productEntries = await readdir(categoryDir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const productEntry of productEntries.filter(isDirEntry)) {
      const dir = join(categoryDir, productEntry.name)
      const mdPath = join(dir, 'product.md')
      let mdText
      try {
        mdText = await readFile(mdPath, 'utf8')
      } catch (cause) {
        // Windows 上文件可能被编辑器/杀软占用：不要静默跳过，标出来
        const empty = parseProductMd('')
        items.push({
          handle: stripOrderPrefix(productEntry.name),
          folder: productEntry.name,
          dir,
          category: productEntry.name,
          categoryFolder: categoryEntry.name,
          product: { ...empty, handle: stripOrderPrefix(productEntry.name) },
          images: [],
          hash: '',
          issues: [{
            level: 'error',
            code: 'P013',
            message: `无法读取 product.md，可能被其它程序占用（${cause instanceof Error ? cause.message : String(cause)}）`,
          }],
        })
        continue
      }
      const product = parseProductMd(mdText)
      const images = await readImages(dir)
      for (const image of images) image.hash = await fileHash(image.path)
      const hash = await contentHash(mdText, images)
      const issues = validateProduct(product, productEntry.name, images)
      // Windows：长路径与保留名会直接导致文件不可访问，提前给警告
      if (dir.length > 200) {
        issues.push({ level: 'warn', code: 'P012', message: `商品目录路径较长（${dir.length} 字符），Windows 可能无法读写` })
      }
      for (const image of images) {
        if (image.path.length > 240) {
          issues.push({ level: 'warn', code: 'P012', message: `图片路径过长（${image.path.length} 字符）：${image.name}` })
        }
      }
      items.push({
        handle: product.handle !== '' ? product.handle : stripOrderPrefix(productEntry.name),
        folder: productEntry.name,
        dir,
        category: productEntry.name,
        categoryFolder: categoryEntry.name,
        product,
        images,
        hash,
        issues,
      })
    }
  }
  items.sort((a, b) => a.handle.localeCompare(b.handle, 'en'))
  return { items, categories, created: false, empty: items.length === 0 }
}

/** 远端索引：handle / id 两张表。 */
export async function remoteIndex(client) {
  const products = await client.allProducts()
  const byHandle = new Map()
  const byId = new Map()
  for (const product of products) {
    byHandle.set(product.handle, product)
    byId.set(product.id, product)
  }
  return { products, byHandle, byId }
}

function summariseIssues(issues) {
  return issues.filter((issue) => issue.level === 'error').length
}

/** 生成同步计划：create / update / unchanged / conflict。 */
export function buildPlan(scanResult, remote, state) {
  const items = []
  for (const item of scanResult.items) {
    const errors = summariseIssues(item.issues)
    const remoteByHandle = remote.byHandle.get(item.handle)
    const stored = state.products[item.handle]
    const storedRemote = stored?.productId ? remote.byId.get(stored.productId) : undefined
    const target = storedRemote ?? remoteByHandle

    let action = 'create'
    let note = ''
    if (errors > 0) {
      action = 'invalid'
      note = `${errors} 个校验错误`
    } else if (target) {
      if (stored?.productId === undefined) {
        action = 'adopt'
        note = '首次认领：只记录 id 与哈希，不写线上'
      } else {
        action = stored?.contentHash === item.hash ? 'unchanged' : 'update'
        if (remoteByHandle && stored.productId === remoteByHandle.id
          && remoteByHandle.updatedAt !== stored.remoteUpdatedAt) {
          note = action === 'update' ? '线上在本地同步后被改过，本次以本地为准' : '线上在本地同步后被改过'
        }
      }
    }

    items.push({
      handle: item.handle,
      action,
      note,
      categoryFolder: item.categoryFolder,
      title: item.product.title,
      productId: target?.id ?? '',
      remoteUpdatedAt: target?.updatedAt ?? '',
      variants: item.product.variants.length,
      images: item.images.length,
      newImages: item.images.filter((image) => stored?.media?.[image.name]?.id === undefined).length,
      errors,
      warn: item.issues.filter((issue) => issue.level === 'warn').length,
      issues: item.issues,
      item,
      target,
    })
  }

  const result = { items }
  const summary = { total: items.length, create: 0, update: 0, adopt: 0, unchanged: 0, invalid: 0 }
  for (const item of items) summary[item.action] = (summary[item.action] ?? 0) + 1
  result.summary = summary
  return result
}

function mediaName(url) {
  if (typeof url !== 'string' || url === '') return ''
  try {
    const clean = url.split('?')[0]
    return decodeURIComponent(basename(clean))
  } catch {
    return ''
  }
}

function altFor(product, image, index) {
  const name = image.name.replace(/\.[^.]+$/, '')
  return `${product.title} — ${name || `image ${index + 1}`}`.slice(0, 500)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 媒体刚写入时 image.url 可能还是 null（处理中），轮询几次拿到文件名。 */
async function loadMedia(client, productId, attempts = 6) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const data = await client.graphql(
      `query Media($id: ID!) { product(id: $id) {
        media(first: 100) { nodes { id alt ... on MediaImage { image { url } } } }
      } }`,
      { id: productId },
    )
    const nodes = data.product?.media?.nodes ?? []
    const ready = nodes.some((node) => typeof node.image?.url === 'string' && node.image.url !== '')
    if (ready || attempt === attempts - 1) return nodes
    await sleep(500 * (attempt + 1))
  }
  return []
}

/** 执行一个商品的写入。 */
async function applyOne(entry, client, store, state, options) {
  const { item, target } = entry
  const product = item.product
  const stored = state.products[item.handle] ?? { media: {} }
  const media = { ...(stored.media ?? {}) }
  const existingVariants = new Map()
  for (const variant of target?.variants?.nodes ?? []) {
    if (variant.sku) existingVariants.set(variant.sku, variant.id)
  }

  const files = []
  const uploaded = []
  const pendingDelete = []

  for (const [index, image] of item.images.entries()) {
    const known = media[image.name]
    if (known?.hash === image.hash && known.id) continue
    if (known?.id) pendingDelete.push(known.id)
    const staged = await client.stagedUpload(image.path)
    files.push({ originalSource: staged.resourceUrl, contentType: 'IMAGE', alt: altFor(product, image, index) })
    uploaded.push(image.name)
  }

  const variants = []
  for (const variant of product.variants) {
    const input = {
      optionValues: toOptionValues(variant, target?.options?.[0]?.name ?? 'Model'),
      price: toMoney(variant.price),
      sku: variant.sku === '' ? null : variant.sku,
      inventoryPolicy: 'DENY',
    }
    const compareAt = toMoney(variant.compareAtPrice)
    if (compareAt !== '') input.compareAtPrice = compareAt
    const existingId = existingVariants.get(variant.sku)
    if (existingId) input.id = existingId
    variants.push(input)
  }

  const input = {
    handle: product.handle,
    title: product.title,
    descriptionHtml: product.descriptionHtml,
    vendor: product.vendor === '' ? undefined : product.vendor,
    productType: product.productType === '' ? undefined : product.productType,
    tags: product.tags,
    status: { draft: 'DRAFT', active: 'ACTIVE', archived: 'ARCHIVED', unlisted: 'UNLISTED' }[product.status] ?? 'DRAFT',
    productOptions: [{
      ...(target?.options?.[0]?.id ? { id: target.options[0].id } : {}),
      name: target?.options?.[0]?.name ?? 'Model',
      values: product.variants.map((variant) => ({ name: variant.name })),
    }],
    variants,
    seo: {
      title: product.seoTitle === '' ? product.title.slice(0, 70) : product.seoTitle,
      description: product.seoDescription === '' ? product.sellingPoints.join(' ').slice(0, 160) : product.seoDescription,
    },
  }
  if (target?.id) input.id = target.id
  if (files.length > 0) input.files = files

  const data = await client.graphql(
    `mutation Set($input: ProductSetInput!, $sync: Boolean) {
      productSet(input: $input, synchronous: $sync) {
        product {
          id
          handle
          updatedAt
          media(first: 100) { nodes { id alt ... on MediaImage { image { url } } } }
        }
        userErrors { field message }
      }
    }`,
    { input, sync: true },
  )
  const payload = data.productSet
  const userErrors = payload?.userErrors ?? []
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((item) => `${(item.field ?? []).join('.')} ${item.message}`).join(' | '))
  }
  const productResult = payload?.product
  if (!productResult?.id) throw new Error('productSet 没有返回商品 id')

  // 用 CDN 文件名回填媒体映射；写入后媒体可能仍在处理，轮询到 url 出现为止
  const remoteMedia = await loadMedia(client, productResult.id)
  const byName = new Map()
  for (const node of remoteMedia) {
    const name = mediaName(node.image?.url ?? '')
    if (name !== '') byName.set(name, node.id)
  }
  for (const image of item.images) {
    const id = byName.get(image.name)
    if (id) media[image.name] = { id, hash: image.hash }
  }

  const uniqueDeletes = [...new Set(pendingDelete)].filter((id) => id !== undefined)
  if (uniqueDeletes.length > 0) {
    const removed = await client.graphql(
      `mutation DeleteMedia($productId: ID!, $mediaIds: [ID!]!) {
        productDeleteMedia(productId: $productId, mediaIds: $mediaIds) {
          deletedMediaIds
          userErrors { field message }
        }
      }`,
      { productId: productResult.id, mediaIds: uniqueDeletes },
    )
    const errors = removed.productDeleteMedia?.userErrors ?? []
    if (errors.length > 0 && options?.onWarn) {
      options.onWarn(`删除旧图片失败：${errors.map((item) => item.message).join('; ')}`)
    }
  }

  // 清理已删除文件的状态
  const alive = new Set(item.images.map((image) => image.name))
  for (const name of Object.keys(media)) {
    if (!alive.has(name)) delete media[name]
  }

  state.products[item.handle] = {
    productId: productResult.id,
    handle: productResult.handle,
    fields: baselineOf(item),
    contentHash: item.hash,
    remoteUpdatedAt: productResult.updatedAt,
    media,
    syncedAt: new Date().toISOString(),
  }

  return {
    handle: item.handle,
    productId: productResult.id,
    uploaded: uploaded.length,
    deleted: uniqueDeletes.length,
  }
}

/** 记录发布时的字段基线，供后续逐字段差异比较。 */
function baselineOf(item) {
  const product = item.product ?? {}
  return {
    title: product.title ?? '',
    handle: product.handle ?? '',
    status: String(product.status ?? '').toLowerCase(),
    vendor: product.vendor ?? '',
    category: product.category ?? '',
    tags: (product.tags ?? []).join(', '),
    seoTitle: product.seoTitle ?? '',
    seoDescription: product.seoDescription ?? '',
    longDescription: product.longDescription ?? '',
    variants: (product.variants ?? []).map((variant) => ({
      name: variant.name,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice ?? '',
      sku: variant.sku ?? '',
    })),
    sellingPoints: product.sellingPoints ?? [],
    specs: product.specs ?? [],
    boxItems: product.boxItems ?? [],
    video: product.video ?? '',
  }
}

/** 首次认领：只记录线上 id 与当前指纹，不写任何东西。 */
function adoptOne(entry, state) {
  const media = {}
  const byName = new Map()
  for (const node of entry.target?.media?.nodes ?? []) {
    const name = mediaName(node.image?.url ?? '')
    if (name !== '') byName.set(name, node.id)
  }
  for (const image of entry.item.images) {
    const id = byName.get(image.name)
    if (id) media[image.name] = { id, hash: image.hash }
  }
  state.products[entry.handle] = {
    productId: entry.target.id,
    handle: entry.handle,
    fields: {
      title: entry.target.title ?? '',
      handle: entry.target.handle ?? '',
      status: String(entry.target.status ?? '').toLowerCase(),
      vendor: entry.target.vendor ?? '',
      category: entry.target.productType ?? '',
      tags: (entry.target.tags ?? []).join(', '),
      seoTitle: entry.target.seo?.title ?? '',
      seoDescription: entry.target.seo?.description ?? '',
    },
    contentHash: entry.item.hash,
    remoteUpdatedAt: entry.target.updatedAt ?? '',
    media,
    syncedAt: new Date().toISOString(),
    adopted: true,
  }
  return { handle: entry.handle, productId: entry.target.id, uploaded: 0, deleted: 0, adopted: true }
}

/** 执行整份计划；只处理 adopt / create / update。 */
export async function applyPlan(plan, { client, store, state, only = null, onProgress }) {
  const results = []
  const filter = Array.isArray(only) && only.length > 0 ? new Set(only) : null
  for (const entry of plan.items) {
    if (entry.action !== 'adopt' && entry.action !== 'create' && entry.action !== 'update') continue
    if (filter !== null && !filter.has(entry.handle)) continue
    if (typeof onProgress === 'function') onProgress({ handle: entry.handle, action: entry.action })
    if (entry.action === 'adopt') {
      try {
        const result = adoptOne(entry, state)
        results.push({ ...result, action: entry.action, ok: true })
      } catch (cause) {
        results.push({
          handle: entry.handle,
          action: entry.action,
          ok: false,
          error: cause instanceof Error ? cause.message : String(cause),
        })
      }
      await store.saveState(state)
      continue
    }
    try {
      const result = await applyOne(entry, client, store, state)
      results.push({ ...result, action: entry.action, ok: true })
    } catch (cause) {
      results.push({
        handle: entry.handle,
        action: entry.action,
        ok: false,
        error: cause instanceof Error ? cause.message : String(cause),
      })
    }
    await store.saveState(state)
  }
  return results
}
