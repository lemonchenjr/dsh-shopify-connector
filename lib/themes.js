/**
 * 主题备份与发布。
 *
 * 主题资产只有 REST Asset API（GraphQL 无等价接口）。备份把每个资产下载下来
 * 打进 zip，并附一份 manifest（key / size / sha256 / 类型）；发布按 manifest
 * 逐个 PUT，写回后回读校验哈希。
 */
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, stat, writeFile } from './fsx.js'
import { join } from 'node:path'
import { unzipArchive, zipArchive } from './zip.js'

/** 默认保护：改错会让店铺前台白屏或丢设置。 */
export const PROTECTED_ASSETS = new Set(['config/settings_data.json'])

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

function stamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

export async function listThemes(client) {
  const data = await client.rest('themes.json')
  return (data.themes ?? []).map((theme) => ({
    id: String(theme.id),
    name: theme.name,
    role: theme.role,
    updatedAt: theme.updated_at ?? '',
  }))
}

export async function listAssets(client, themeId) {
  const assets = []
  for (let page = 1; page <= 20; page += 1) {
    const data = await client.rest(
      `themes/${themeId}/assets.json?fields=key,size,updated_at&limit=250&page=${page}`,
    )
    const batch = data.assets ?? []
    assets.push(...batch)
    if (batch.length < 250) break
  }
  return assets
}

async function fetchAsset(client, themeId, key) {
  const data = await client.rest(
    `themes/${themeId}/assets.json?asset[key]=${encodeURIComponent(key)}&fields=key,value,attachment,size,updated_at`,
  )
  return data.asset ?? null
}

function assetBytes(detail) {
  if (detail === null || detail === undefined) return { bytes: Buffer.alloc(0), binary: false }
  if (typeof detail.attachment === 'string' && detail.attachment !== '') {
    return { bytes: Buffer.from(detail.attachment, 'base64'), binary: true }
  }
  return { bytes: Buffer.from(detail.value ?? '', 'utf8'), binary: false }
}

/** 全局限速：REST 的漏桶是 2 次/秒，主动排队比撞 429 再退避快得多。 */
const limiter = (() => {
  let next = 0
  return async (task) => {
    const now = Date.now()
    const wait = Math.max(0, next - now)
    next = Math.max(now, next) + 420
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    return task()
  }
})()

/** 默认只备份「代码与配置」：主题崩溃都发生在这里；图片字体体积大且可从 CDN 重新下载。 */
const CODE_PREFIXES = ['layout/', 'sections/', 'snippets/', 'templates/', 'config/', 'locales/', 'assets/']
const TEXT_ASSET = /\.(liquid|json|css|scss|js|svg|txt|xml|map)$/i

export function inBackupScope(key, includeBinaries = false) {
  if (includeBinaries) return true
  if (!CODE_PREFIXES.some((prefix) => key.startsWith(prefix))) return false
  if (key.startsWith('assets/')) return TEXT_ASSET.test(key)
  return true
}

/** 并发上限内处理数组，保持结果顺序。 */
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await worker(items[index], index)
    }
  })
  await Promise.all(runners)
  return results
}

/** 备份一个主题：按范围筛选资产 → 下载 → zip + manifest + 同名 .json 侧车。 */
export async function backupTheme({ client, theme, dir, shop, includeBinaries = false, onProgress }) {
  await mkdir(dir, { recursive: true })
  const all = await listAssets(client, theme.id)
  const assets = all.filter((asset) => inBackupScope(asset.key, includeBinaries))
  if (assets.length === 0) throw new Error('该主题没有可备份的代码资产')
  if (assets.length > 600) {
    throw new Error(`范围内有 ${assets.length} 个资产，太多了；请取消「包含图片/字体」再试`)
  }
  let done = 0
  const details = await mapLimit(assets, 2, async (asset) => {
    const detail = await limiter(() => fetchAsset(client, theme.id, asset.key))
    done += 1
    if (typeof onProgress === 'function') onProgress({ done, total: assets.length, key: asset.key })
    return detail
  })

  const entries = []
  const files = []
  for (const [index, asset] of assets.entries()) {
    const { bytes, binary } = assetBytes(details[index])
    entries.push({
      key: asset.key,
      size: bytes.length,
      sha256: sha256(bytes),
      kind: binary ? 'binary' : 'text',
      updatedAt: details[index]?.updated_at ?? '',
    })
    files.push({ name: `files/${asset.key}`, data: bytes })
  }

  const manifest = {
    version: 1,
    shop,
    themeId: theme.id,
    themeName: theme.name,
    role: theme.role,
    includeBinaries,
    totalAssets: all.length,
    createdAt: new Date().toISOString(),
    files: entries,
  }
  const name = `${theme.id}-${stamp()}.zip`
  const file = join(dir, name)
  files.push({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) })
  const buffer = zipArchive(files)
  await writeFile(file, buffer)
  await writeFile(`${file}.json`, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  return { file, name, manifest, bytes: buffer.length }
}

/** 读取备份目录：zip + sidecar json。 */
export async function listBackups(dir) {
  let names = []
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const backups = []
  for (const name of names) {
    if (!name.endsWith('.zip')) continue
    const file = join(dir, name)
    try {
      const manifest = JSON.parse(await readFile(`${file}.json`, 'utf8'))
      const info = await stat(file)
      backups.push({
        file,
        name,
        bytes: info.size,
        themeId: manifest.themeId,
        themeName: manifest.themeName,
        role: manifest.role,
        createdAt: manifest.createdAt,
        files: Array.isArray(manifest.files) ? manifest.files.length : 0,
      })
    } catch {
      backups.push({ file, name, bytes: 0, themeId: '', themeName: '(manifest 缺失)', role: '', createdAt: '', files: 0 })
    }
  }
  return backups.sort((left, right) => right.createdAt.localeCompare(left.createdAt))
}

export async function readManifest(file) {
  return JSON.parse(await readFile(`${file}.json`, 'utf8'))
}

/** 两个备份之间按 key 比对。 */
export function compareManifests(left, right) {
  const leftMap = new Map(left.files.map((file) => [file.key, file]))
  const rightMap = new Map(right.files.map((file) => [file.key, file]))
  const added = []
  const removed = []
  const changed = []
  for (const [key, file] of rightMap) {
    if (!leftMap.has(key)) added.push({ key, size: file.size })
    else if (leftMap.get(key).sha256 !== file.sha256) changed.push({ key, from: leftMap.get(key).size, to: file.size })
  }
  for (const [key, file] of leftMap) if (!rightMap.has(key)) removed.push({ key, size: file.size })
  return { added, removed, changed }
}

/** 备份与当前线上的差异：按 key 与 updated_at 判断（Shopify 的 size 不是字节数，不可靠）。 */
export async function compareWithRemote(client, themeId, manifest) {
  const assets = await listAssets(client, themeId)
  const remote = new Map(assets.map((asset) => [asset.key, asset]))
  const local = new Map(manifest.files.map((file) => [file.key, file]))
  const added = []
  const removed = []
  const changed = []
  for (const [key, asset] of remote) {
    if (!local.has(key)) {
      added.push({ key, size: asset.size ?? 0 })
      continue
    }
    const localFile = local.get(key)
    if (localFile.updatedAt !== (asset.updated_at ?? '')) {
      changed.push({ key, from: localFile.size, to: asset.size ?? 0 })
    }
  }
  for (const [key, file] of local) if (!remote.has(key)) removed.push({ key, size: file.size })
  return { added, removed, changed }
}

/** 按备份发布到主题；返回每个文件的写入结果与校验结论。 */
export async function publishBackup({ client, themeId, file, keys = null, allowSettings = false, onProgress }) {
  const archive = unzipArchive(await readFile(file))
  const manifestRaw = archive.get('manifest.json')
  if (!manifestRaw) throw new Error('备份缺少 manifest.json')
  const manifest = JSON.parse(manifestRaw.toString('utf8'))
  const selected = manifest.files.filter((entry) => keys === null || keys.includes(entry.key))
  const results = []

  for (const [index, entry] of selected.entries()) {
    if (typeof onProgress === 'function') onProgress({ done: index + 1, total: selected.length, key: entry.key })
    if (!allowSettings && PROTECTED_ASSETS.has(entry.key)) {
      results.push({ key: entry.key, ok: false, skipped: true, error: '受保护文件，未写入' })
      continue
    }
    const bytes = archive.get(`files/${entry.key}`)
    if (bytes === undefined) {
      results.push({ key: entry.key, ok: false, error: 'zip 中缺少该文件' })
      continue
    }
    try {
      const asset = entry.kind === 'binary'
        ? { key: entry.key, attachment: bytes.toString('base64') }
        : { key: entry.key, value: bytes.toString('utf8') }
      await limiter(() => client.rest(`themes/${themeId}/assets.json`, { method: 'PUT', body: { asset } }))
      const check = await limiter(() => fetchAsset(client, themeId, entry.key))
      const { bytes: remoteBytes } = assetBytes(check)
      const ok = sha256(remoteBytes) === sha256(bytes)
      results.push({ key: entry.key, ok, error: ok ? '' : '写入后校验不一致' })
    } catch (cause) {
      results.push({ key: entry.key, ok: false, error: cause instanceof Error ? cause.message : String(cause) })
    }
  }
  return { results, total: selected.length }
}
