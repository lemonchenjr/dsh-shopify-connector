/**
 * 商品编辑器：草稿、图片元数据、逐字段差异、发布、历史与回滚。
 *
 * 数据仍以文件为准：
 *   products/<分类>/<商品>/product.md         主数据
 *   products/<分类>/<商品>/product.draft.json 草稿（独立文件）
 *   products/<分类>/<商品>/images/metadata.json 图片 alt 等元数据
 *   .shopify-plugin/history/<handle>/<stamp>.json 发布前快照（保留 10 份）
 */
import { mkdir, readFile, readdir, rm, writeFile } from './fsx.js'
import { dirname, join } from 'node:path'
import { applyPlan, buildPlan, remoteIndex, scan } from './sync.js'
import { pushVideo, readVideoMeta } from './video.js'

const HISTORY_KEEP = 10

export const FIELD_KEYS = ['title', 'handle', 'status', 'vendor', 'tags', 'seoTitle', 'seoDescription', 'longDescription', 'variants']

export function draftPath(dir) {
  return join(dir, 'product.draft.json')
}

export function metaPath(dir) {
  return join(dir, 'images', 'metadata.json')
}

export function historyDir(dataRoot, handle) {
  return join(dataRoot, '.shopify-plugin', 'history', handle)
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function localFields(product) {
  return {
    title: product.title ?? '',
    handle: product.handle ?? '',
    status: product.status ?? '',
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
  }
}

function remoteFields(remote) {
  if (remote === undefined || remote === null) return null
  return {
    title: remote.title ?? '',
    handle: remote.handle ?? '',
    status: String(remote.status ?? '').toLowerCase(),
    vendor: remote.vendor ?? '',
    category: remote.productType ?? '',
    tags: (remote.tags ?? []).join(', '),
    seoTitle: remote.seo?.title ?? '',
    seoDescription: remote.seo?.description ?? '',
  }
}

/** 找商品：按 handle 扫本地目录。 */
export async function findItem(store, handle) {
  const scanned = await scan(store)
  return scanned.items.find((item) => item.handle === handle) ?? null
}

export async function findAnyItem(store, handle) {
  const scanned = await scan(store)
  return { scanned, item: scanned.items.find((entry) => entry.handle === handle) ?? null }
}

export async function loadMeta(dir) {
  return readJson(metaPath(dir), {})
}

export async function saveMeta(dir, meta) {
  await writeJson(metaPath(dir), meta)
}

export async function readDraft(dir) {
  return readJson(draftPath(dir), null)
}

export async function saveDraft(store, handle, fields) {
  const { item } = await findAnyItem(store, handle)
  if (item === null) throw new Error(`找不到商品：${handle}`)
  const draft = { handle, fields, savedAt: new Date().toISOString() }
  await writeJson(draftPath(item.dir), draft)
  return draft
}

export async function discardDraft(store, handle) {
  const { item } = await findAnyItem(store, handle)
  if (item === null) throw new Error(`找不到商品：${handle}`)
  await rm(draftPath(item.dir), { force: true })
  return { ok: true }
}

function gitStyleDiff(local, remote, baseline) {
  const rows = []
  // 长描述与变体：线上字段与本地结构不同，只和上次发布基线比较
  const baselineOnly = new Set(['longDescription', 'variants', 'sellingPoints', 'specs', 'boxItems'])
  for (const key of FIELD_KEYS) {
    if (baselineOnly.has(key)) {
      const localValue = local[key]
      const baseValue = baseline === null ? null : baseline[key]
      const same = baseValue === null
        ? false
        : JSON.stringify(localValue ?? '') === JSON.stringify(baseValue ?? '')
      rows.push({
        field: key,
        local: localValue,
        remote: remote === null ? null : remote[key],
        status: baseValue !== null && same ? 'unchanged' : 'local',
      })
      continue
    }
    const l = typeof local[key] === 'string' || local[key] === undefined ? String(local[key] ?? '') : local[key]
    const r = remote === null ? '' : (typeof remote[key] === 'string' || remote[key] === undefined ? String(remote[key] ?? '') : remote[key])
    const b = baseline === null ? null : String(baseline[key] ?? '')
    const equal = Array.isArray(local[key]) || Array.isArray(remote?.[key])
      ? JSON.stringify(local[key] ?? []) === JSON.stringify(remote?.[key] ?? [])
      : l.trim().toLowerCase() === r.trim().toLowerCase()
    if (equal) { rows.push({ field: key, local: l, remote: r, status: 'unchanged' }); continue }
    let status = 'local'
    if (baseline !== null) {
      const localChanged = l !== b
      const remoteChanged = r !== b
      if (localChanged && remoteChanged) status = 'conflict'
      else if (!localChanged && remoteChanged) status = 'remote'
      else status = 'local'
    } else if (l === '' || r === '') {
      status = 'local'
    }
    rows.push({ field: key, local: l, remote: r, baseline: baseline === null ? null : b, status })
  }
  return rows
}

function diffImages(localNames, remoteNames) {
  const local = new Set(localNames)
  const remote = new Set(remoteNames)
  const added = localNames.filter((name) => !remote.has(name))
  const removed = remoteNames.filter((name) => !local.has(name))
  const status = added.length === 0 && removed.length === 0 ? 'unchanged' : 'local'
  return { field: 'images', added, removed, status }
}

export async function loadEditor(store, client, handle) {
  const { item } = await findAnyItem(store, handle)
  if (item === null) throw new Error(`找不到商品：${handle}`)
  const draft = await readDraft(item.dir)
  const meta = await loadMeta(item.dir)
  const base = localFields(item.product)
  const local = draft === null ? base : { ...base, ...draft.fields }
  const syncState = await store.loadState()
  const stored = syncState.products[handle] ?? null
  const baseline = stored?.fields ?? null

  let remote = null
  if (client !== null && client !== undefined) {
    const data = await client.graphql(
      `query ProductByHandle($query: String!) {
        products(first: 1, query: $query) {
          nodes {
            id title handle status vendor productType tags updatedAt
            seo { title description }
            media(first: 50) { nodes { id alt ... on MediaImage { image { url } } } }
            variants(first: 100) { nodes { id sku price inventoryQuantity } }
          }
        }
      }`,
      { query: `handle:${handle}` },
    )
    remote = data.products?.nodes?.[0] ?? null
  }

  const localImageNames = item.images.map((image) => image.name)
  const remoteImages = (remote?.media?.nodes ?? [])
    .map((node) => {
      const url = String(node.image?.url ?? '')
      const name = url === '' ? '' : decodeURIComponent(url.split('/').pop().split('?')[0])
      return { name, alt: String(node.alt ?? '') }
    })
    .filter((image) => image.name !== '')
  const remoteImageNames = remoteImages.map((image) => image.name)
  const localImages = localImageNames
    .map((name, index) => ({
      name,
      alt: String(meta[name]?.alt ?? ''),
      position: Number.isFinite(Number(meta[name]?.position)) ? Number(meta[name].position) : index,
    }))
    .sort((left, right) => left.position - right.position)
  const remoteView = remoteFields(remote)
  const diff = gitStyleDiff(local, remoteView, baseline)
  diff.push(diffImages(localImageNames, remoteImageNames))

  return {
    handle,
    dir: item.dir,
    folder: item.folder,
    source: draft === null ? 'md' : 'draft',
    draft,
    fields: local,
    baseFields: base,
    remoteFields: remoteView,
    baseline,
    remoteId: remote?.id ?? null,
    remoteUpdatedAt: remote?.updatedAt ?? '',
    inventoryBySku: Object.fromEntries((remote?.variants?.nodes ?? [])
      .filter((variant) => variant.sku)
      .map((variant) => [variant.sku, Number(variant.inventoryQuantity ?? 0)])),
    variantOptions: (remote?.options ?? []).map((option) => option.name),
    images: localImages,
    video: await readVideoMeta(item.dir),
    remoteImages,
    remoteImageNames,
    diff,
    updatedAt: stored?.syncedAt ?? '',
  }
}

/** 列表：不调用线上，只读本地 + 状态。 */
export async function listProducts(store) {
  const scanned = await scan(store)
  const syncState = await store.loadState()
  const items = []
  for (const item of scanned.items) {
    const draft = await readDraft(item.dir)
    const meta = await loadMeta(item.dir)
    const stored = syncState.products[item.handle] ?? null
    const errors = item.issues.filter((issue) => issue.level === 'error')
    items.push({
      handle: item.handle,
      title: item.product.title,
      dir: item.dir,
      folder: item.folder,
      categoryFolder: item.categoryFolder,
      status: item.product.status,
      price: item.product.variants?.[0]?.price ?? '',
      images: item.images.length,
      imageAlt: item.images.filter((image) => String(meta[image.name]?.alt ?? '') !== '').length,
      hasDraft: draft !== null,
      draftSavedAt: draft?.savedAt ?? '',
      synced: stored !== null && stored.productId !== undefined,
      lastSync: stored?.syncedAt ?? '',
      invalid: errors.length,
      invalidCodes: errors.map((issue) => issue.code),
      remoteUpdatedAt: stored?.remoteUpdatedAt ?? '',
    })
  }
  return { items, total: items.length }
}

function setLine(text, label, value) {
  const pattern = new RegExp(`^- ${label}:.*$`, 'm')
  if (pattern.test(text)) return text.replace(pattern, `- ${label}: ${value}`)
  return text
}

/** 把编辑后的字段写回 product.md（只改已有行，不重排结构）。 */
export function applyFieldsToMd(mdText, fields) {
  let text = mdText.replace(/^\uFEFF/, '')
  text = setLine(text, 'Handle', fields.handle)
  text = setLine(text, '状态', fields.status)
  text = setLine(text, '厂商', fields.vendor)
  text = setLine(text, '标签', fields.tags)
  text = setLine(text, '英文标题', fields.title)
  text = setLine(text, 'SEO 标题', fields.seoTitle)
  text = setLine(text, 'SEO 描述', fields.seoDescription)
  if (/^# .*$/m.test(text)) text = text.replace(/^# .*$/m, `# ${fields.title}`)
  if (typeof fields.longDescription === 'string') {
    const heading = text.includes('## 长描述（英文）') ? '长描述（英文）' : '长描述'
    text = replaceSection(text, heading, fields.longDescription.trim().split(/\r?\n/))
  }
  if (Array.isArray(fields.sellingPoints)) {
    text = replaceSection(text, '卖点（英文，5 条以内）', fields.sellingPoints.map((point) => `- ${point}`))
  }
  if (Array.isArray(fields.specs)) {
    text = replaceSection(text, '规格', fields.specs.map((spec) => `- ${spec.name}: ${spec.value}`))
  }
  if (Array.isArray(fields.boxItems)) {
    text = replaceSection(text, '包装清单', fields.boxItems.map((item) => `- ${item}`))
  }
  if (typeof fields.video === 'string') {
    text = replaceSection(text, '视频链接', fields.video === '' ? [] : [fields.video])
  }
  if (Array.isArray(fields.variants)) {
    const rows = ['| 变体 | 价格 | 划线价 | SKU | 库存 |', '| --- | --- | --- | --- | --- |']
    for (const variant of fields.variants) {
      rows.push(`| ${variant.name} | ${variant.price} | ${variant.compareAtPrice ?? ''} | ${variant.sku ?? ''} | ${variant.stock ?? ''} |`)
    }
    text = replaceSection(text, '变体', rows)
  }
  return text
}

/** 替换某个 ## 小节的内容；找不到就追加到文末。 */
function replaceSection(mdText, heading, lines) {
  const all = mdText.replace(/\r\n/g, '\n').split('\n')
  const target = `## ${heading}`
  const startIndex = all.findIndex((line) => line.trim() === target)
  const body = [...lines, '']
  if (startIndex === -1) {
    return `${mdText.replace(/\s*$/, '')}\n\n${target}\n${body.join('\n')}\n`
  }
  let endIndex = all.length
  for (let index = startIndex + 1; index < all.length; index += 1) {
    if (/^##\s/.test(all[index])) { endIndex = index; break }
  }
  return [...all.slice(0, startIndex + 1), ...body, ...all.slice(endIndex)].join('\n')
}

async function snapshot(store, item, draft, meta) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = historyDir(store.settings.dataRoot, item.handle)
  const mdText = await readFile(join(item.dir, 'product.md'), 'utf8')
  await writeJson(join(dir, `${stamp}.json`), {
    stamp,
    handle: item.handle,
    savedAt: new Date().toISOString(),
    md: mdText,
    draft,
    meta,
  })
  const names = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort()
  for (const name of names.slice(0, Math.max(0, names.length - HISTORY_KEEP))) {
    await rm(join(dir, name), { force: true })
  }
  return stamp
}

export async function listHistory(store, handle) {
  const dir = historyDir(store.settings.dataRoot, handle)
  let names = []
  try {
    names = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort().reverse()
  } catch {
    return []
  }
  const items = []
  for (const name of names) {
    const record = await readJson(join(dir, name), null)
    if (record === null) continue
    items.push({ stamp: record.stamp ?? name.replace(/\.json$/, ''), savedAt: record.savedAt })
  }
  return items
}

export async function rollback(store, handle, stamp) {
  const { item } = await findAnyItem(store, handle)
  if (item === null) throw new Error(`找不到商品：${handle}`)
  const record = await readJson(join(historyDir(store.settings.dataRoot, handle), `${stamp}.json`), null)
  if (record === null) throw new Error('找不到该历史快照')
  await writeFile(join(item.dir, 'product.md'), record.md, 'utf8')
  if (record.draft === null || record.draft === undefined) await rm(draftPath(item.dir), { force: true })
  else await writeJson(draftPath(item.dir), record.draft)
  if (record.meta !== null && record.meta !== undefined) await writeJson(metaPath(item.dir), record.meta)
  return { ok: true, handle, stamp, note: '已写回文件，尚未发布' }
}

function chosenFields(diff, local, choices) {
  const result = { ...local }
  for (const row of diff) {
    if (row.field === 'images' || row.status === 'unchanged') continue
    const choice = choices?.[row.field] ?? (row.status === 'conflict' ? 'remote' : row.status === 'remote' ? 'remote' : 'local')
    if (choice === 'remote') result[row.field] = row.remote
  }
  return result
}

/** 让线上媒体顺序与本地一致；接口不可用时返回警告。 */
async function pushOrder(client, syncState, handle, localImages) {
  const record = syncState.products[handle] ?? {}
  const media = record.media ?? {}
  const productId = record.productId
  if (productId === undefined) return []
  const moves = []
  localImages.forEach((image, index) => {
    const id = media[image.name]?.id
    if (id !== undefined) moves.push({ id, newPosition: String(index) })
  })
  if (moves.length < 2) return []
  try {
    const data = await client.graphql(
      `mutation Reorder($id: ID!, $moves: [MoveInput!]!) {
        productReorderMedia(id: $id, moves: $moves) {
          job { id }
          mediaUserErrors { field message }
        }
      }`,
      { id: productId, moves },
    )
    const errors = data.productReorderMedia?.mediaUserErrors ?? []
    if (errors.length > 0) throw new Error(errors.map((item) => item.message).join('; '))
    return []
  } catch (cause) {
    return [`图片顺序未同步：${cause instanceof Error ? cause.message : String(cause)}`]
  }
}

/** 把本地 alt 推到线上；productUpdateMedia 不行就退回 fileUpdate。 */
async function pushAlt(client, syncState, handle, meta) {
  const record = syncState.products[handle] ?? {}
  const media = record.media ?? {}
  const productId = record.productId
  if (productId === undefined) return []
  const warnings = []
  for (const [name, info] of Object.entries(media)) {
    const alt = String(meta?.[name]?.alt ?? '').trim()
    if (alt === '' || info?.id === undefined) continue
    try {
      const data = await client.graphql(
        `mutation UpdateMedia($productId: ID!, $media: [UpdateMediaInput!]!) {
          productUpdateMedia(productId: $productId, media: $media) {
            media { id alt }
            userErrors { field message }
          }
        }`,
        { productId, media: [{ id: info.id, alt }] },
      )
      const errors = data.productUpdateMedia?.userErrors ?? []
      if (errors.length > 0) throw new Error(errors.map((item) => item.message).join('; '))
    } catch {
      try {
        const data = await client.graphql(
          `mutation FileUpdate($files: [FileUpdateInput!]!) {
            fileUpdate(files: $files) { files { id alt } userErrors { field message } }
          }`,
          { files: [{ id: info.id, alt }] },
        )
        const errors = data.fileUpdate?.userErrors ?? []
        if (errors.length > 0) throw new Error(errors.map((item) => item.message).join('; '))
      } catch (cause) {
        warnings.push(`${name}: ${cause instanceof Error ? cause.message : String(cause)}`)
      }
    }
  }
  return warnings
}

/** 扫描线上变更：线上 updatedAt 与基线不同，且本地文件没改过。 */
export async function listRemoteChanges(store, client) {
  const scanned = await scan(store)
  const syncState = await store.loadState()
  const remote = await remoteIndex(client)
  const rows = []
  for (const item of scanned.items) {
    const stored = syncState.products[item.handle]
    if (stored === undefined || stored.productId === undefined) continue
    const remoteProduct = remote.byId.get(stored.productId) ?? remote.byHandle.get(item.handle)
    if (remoteProduct === undefined) {
      rows.push({ handle: item.handle, title: item.product.title, status: 'deletedOnline' })
      continue
    }
    if (String(remoteProduct.updatedAt ?? '') !== String(stored.remoteUpdatedAt ?? '')) {
      rows.push({
        handle: item.handle,
        title: item.product.title,
        status: stored.contentHash === item.hash ? 'remote' : 'both',
        remoteUpdatedAt: remoteProduct.updatedAt ?? '',
        baselineUpdatedAt: stored.remoteUpdatedAt ?? '',
      })
    }
  }
  return rows
}

/** 把线上字段拉进草稿（不直接改 product.md）。 */
export async function pullRemote(store, client, handle) {
  const { item } = await findAnyItem(store, handle)
  if (item === null) throw new Error(`找不到商品：${handle}`)
  const data = await client.graphql(
    `query Pull($query: String!) {
      products(first: 1, query: $query) {
        nodes { title status vendor tags seo { title description } }
      }
    }`,
    { query: `handle:${handle}` },
  )
  const remote = data.products?.nodes?.[0]
  if (remote === undefined) throw new Error('线上找不到该商品')
  const base = localFields(item.product)
  const current = await readDraft(item.dir)
  const fields = {
    ...base,
    ...(current?.fields ?? {}),
    title: remote.title ?? base.title,
    status: String(remote.status ?? base.status).toLowerCase(),
    vendor: remote.vendor ?? '',
    tags: (remote.tags ?? []).join(', '),
    seoTitle: remote.seo?.title ?? '',
    seoDescription: remote.seo?.description ?? '',
  }
  await writeJson(draftPath(item.dir), { handle, fields, savedAt: new Date().toISOString(), source: 'remote' })
  return { handle, fields }
}

export async function publishProducts({ store, client, handles, choicesByHandle }) {
  const syncState = await store.loadState()
  const results = []
  for (const handle of handles) {
    const { item } = await findAnyItem(store, handle)
    if (item === null) {
      results.push({ handle, ok: false, error: '找不到商品' })
      continue
    }
    try {
      const draft = await readDraft(item.dir)
      const meta = await loadMeta(item.dir)
      const editor = await loadEditor(store, client, handle)
      const fields = chosenFields(editor.diff, editor.fields, choicesByHandle?.[handle])
      const stamp = await snapshot(store, item, draft, meta)

      const mdText = await readFile(join(item.dir, 'product.md'), 'utf8')
      await writeFile(join(item.dir, 'product.md'), applyFieldsToMd(mdText, fields), 'utf8')
      await rm(draftPath(item.dir), { force: true })

      const scanned = await scan(store)
      const scannedItem = scanned.items.find((entry) => entry.handle === handle)
      if (scannedItem !== undefined) {
        scannedItem.images.sort((left, right) => {
          const leftPosition = Number(meta[left.name]?.position)
          const rightPosition = Number(meta[right.name]?.position)
          return (Number.isFinite(leftPosition) ? leftPosition : 9999) - (Number.isFinite(rightPosition) ? rightPosition : 9999)
        })
      }
      const remote = await remoteIndex(client)
      const plan = buildPlan(scanned, remote, syncState)
      const target = plan.items.filter((entry) => entry.handle === handle)
      const invalid = target.find((entry) => entry.action === 'invalid')
      if (invalid !== undefined) {
        const messages = (invalid.item.issues ?? []).filter((issue) => issue.level === 'error').map((issue) => `${issue.code} ${issue.message}`)
        throw new Error(`校验未通过：${messages.join('；') || '存在错误'}`)
      }
      const applied = await applyPlan({ ...plan, items: target }, { client, store, state: syncState })
      const ok = applied.length === 0 ? target.every((entry) => entry.action === 'unchanged') : applied.every((entry) => entry.ok)
      let videoResult = null
      const warnings = ok
        ? [...await pushAlt(client, syncState, handle, meta), ...await pushOrder(client, syncState, handle, editor.images ?? [])]
        : []
      if (ok) {
        try {
          videoResult = await pushVideo(client, syncState.products[handle]?.productId, item.dir, syncState.products[handle]?.videoSource ?? '')
          if (videoResult.skipped !== true) {
            syncState.products[handle].videoSource = videoResult.source
            syncState.products[handle].videoId = videoResult.mediaId
            await store.saveState(syncState)
          }
        } catch (cause) {
          warnings.push(`视频未发布：${cause instanceof Error ? cause.message : String(cause)}`)
        }
      }
      results.push({
        handle,
        ok,
        stamp,
        action: target[0]?.action ?? '',
        video: videoResult,
        results: applied,
        warnings,
        error: ok ? '' : (applied.find((entry) => !entry.ok)?.error ?? '写入被跳过'),
      })
    } catch (cause) {
      results.push({ handle, ok: false, error: cause instanceof Error ? cause.message : String(cause) })
    }
  }
  return { results, ok: results.filter((entry) => entry.ok).length, failed: results.filter((entry) => !entry.ok).length }
}
