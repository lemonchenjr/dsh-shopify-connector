/** 商品视频：外链（YouTube / Vimeo）或本地文件，发布为 Shopify 商品媒体。 */
import { mkdir, readFile, rm, writeFile } from './fsx.js'
import { join } from 'node:path'

export function videoMetaPath(dir) {
  return join(dir, 'video.json')
}

export async function readVideoMeta(dir) {
  try {
    return JSON.parse(await readFile(videoMetaPath(dir), 'utf8'))
  } catch {
    return null
  }
}

async function writeMeta(dir, value) {
  await mkdir(dir, { recursive: true })
  await writeFile(videoMetaPath(dir), `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

export function normalizeVideoUrl(url) {
  const value = String(url ?? '').trim()
  if (value === '') throw new Error('视频链接不能为空')
  if (/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(value)) return value
  if (/^https?:\/\/(www\.)?vimeo\.com\//i.test(value)) return value
  throw new Error('只支持 YouTube 或 Vimeo 链接')
}

export async function setVideoLink(dir, url) {
  const value = normalizeVideoUrl(url)
  await writeMeta(dir, { type: 'external', url: value, savedAt: new Date().toISOString() })
  return { type: 'external', url: value }
}

export async function uploadVideoFile(dir, filename, base64) {
  const safe = String(filename ?? '').replace(/[\\/:*?"<>|]/g, '-')
  if (!/\.(mp4|mov|webm)$/i.test(safe)) throw new Error('只支持 mp4 / mov / webm')
  const bytes = Buffer.from(String(base64 ?? '').replace(/^data:[^;]+;base64,/, ''), 'base64')
  if (bytes.length === 0) throw new Error('视频内容为空')
  await mkdir(join(dir, 'videos'), { recursive: true })
  await writeFile(join(dir, 'videos', safe), bytes)
  await writeMeta(dir, { type: 'file', file: `videos/${safe}`, name: safe, savedAt: new Date().toISOString() })
  return { type: 'file', file: `videos/${safe}`, name: safe }
}

export async function clearVideo(dir) {
  const meta = await readVideoMeta(dir)
  await rm(videoMetaPath(dir), { force: true })
  if (meta?.type === 'file' && typeof meta.file === 'string') {
    await rm(join(dir, meta.file), { force: true }).catch(() => {})
  }
  return { ok: true }
}

export function videoSource(meta) {
  if (meta === null) return ''
  if (meta.type === 'external') return `external:${meta.url}`
  if (meta.type === 'file') return `file:${meta.file}`
  return ''
}

const CREATE_MEDIA = `mutation CreateMedia($productId: ID!, $media: [CreateMediaInput!]!) {
  productCreateMedia(productId: $productId, media: $media) {
    media { id mediaContentType status }
    mediaUserErrors { field message }
  }
}`

/** 发布视频：外链直接建媒体；文件先暂存上传。 */
export async function pushVideo(client, productId, dir, previousSource = '') {
  const meta = await readVideoMeta(dir)
  const source = videoSource(meta)
  if (source === '') return { skipped: true, source, previousSource }
  if (source === previousSource) return { skipped: true, source, previousSource }

  let originalSource = ''
  let mediaContentType = 'EXTERNAL_VIDEO'
  if (meta.type === 'external') {
    originalSource = meta.url
  } else {
    const uploaded = await client.stagedUpload(join(dir, meta.file), { resource: 'VIDEO', mimeType: 'video/mp4' })
    originalSource = uploaded.resourceUrl
    mediaContentType = 'VIDEO'
  }

  const data = await client.graphql(CREATE_MEDIA, {
    productId,
    media: [{ originalSource, mediaContentType }],
  })
  const payload = data.productCreateMedia
  const errors = payload?.mediaUserErrors ?? []
  if (errors.length > 0) throw new Error(errors.map((item) => `${(item.field ?? []).join('.')} ${item.message}`).join(' | '))
  const media = payload?.media?.[0]
  return { source, mediaId: media?.id ?? '', content: mediaContentType, status: media?.status ?? '' }
}
