/**
 * product.md 解析、校验与内容指纹。
 *
 * 文件格式由工作区现有模板决定（## 小节 + "- 键: 值" + Markdown 变体表），
 * 这里只做解析，不改写文件；未知小节原样忽略，方便以后加字段。
 */
import { createHash } from 'node:crypto'
import { readdir, readFile } from './fsx.js'
import { join } from 'node:path'

const STATUS_MAP = { draft: 'DRAFT', active: 'ACTIVE', archived: 'ARCHIVED', unlisted: 'UNLISTED' }
export const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])
const SEO_TITLE_MAX = 70
const SEO_DESC_MAX = 160

function normalizeText(text) {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
}

function splitSections(text) {
  const lines = text.split('\n')
  let title = ''
  const sections = []
  let current = null
  for (const raw of lines) {
    const line = raw.trimEnd()
    if (title === '' && /^#\s+/.test(line)) {
      title = line.replace(/^#\s+/, '').trim()
      continue
    }
    const heading = /^##\s+(.+?)\s*$/.exec(line)
    if (heading) {
      current = { name: heading[1].trim(), lines: [] }
      sections.push(current)
      continue
    }
    if (current !== null) current.lines.push(line)
  }
  return { title, sections }
}

function pickSection(sections, keyword) {
  return sections.find((section) => section.name.includes(keyword)) ?? null
}

function parseKeyValues(lines) {
  const values = {}
  for (const line of lines) {
    const match = /^\s*[-*]\s*([^:：]+)[:：]\s?(.*)$/.exec(line)
    if (!match) continue
    const key = match[1].trim()
    const value = match[2].trim()
    if (key !== '') values[key] = value
  }
  return values
}

function parseVariants(lines) {
  const rows = []
  for (const line of lines) {
    if (!/^\s*\|/.test(line)) continue
    const cells = line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
    if (cells.length < 4) continue
    if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue
    if (cells[0].includes('变体') || cells[1].includes('价格')) continue
    rows.push({
      name: cells[0],
      price: cells[1] ?? '',
      compareAtPrice: cells[2] ?? '',
      sku: cells[3] ?? '',
      stock: cells[4] ?? '',
    })
  }
  return rows
}

function parseList(lines) {
  const items = []
  for (const line of lines) {
    const match = /^\s*[-*]\s+(.+)$/.exec(line)
    if (match) items.push(match[1].trim())
  }
  return items
}

function parseKeyValueList(lines) {
  const items = []
  for (const line of lines) {
    const match = /^\s*[-*]\s*([^:：]+)[:：]\s?(.*)$/.exec(line)
    if (match) items.push({ name: match[1].trim(), value: match[2].trim() })
  }
  return items
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderInline(value) {
  let out = escapeHtml(String(value))
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
  return out.replace(/\n/g, '<br>')
}

function renderBlocks(markdown) {
  const parts = []
  const blocks = String(markdown ?? '').split(/\n{2,}/).map((block) => block.trim()).filter((block) => block !== '')
  for (const block of blocks) {
    if (/^#{2,3}\s+/.test(block)) {
      parts.push(`<h3>${renderInline(block.replace(/^#{2,3}\s+/, ''))}</h3>`)
      continue
    }
    const lines = block.split('\n')
    if (lines.every((line) => /^[-*]\s+/.test(line.trim()))) {
      parts.push('<ul>')
      for (const line of lines) parts.push(`<li>${renderInline(line.trim().replace(/^[-*]\s+/, ''))}</li>`)
      parts.push('</ul>')
      continue
    }
    parts.push(`<p>${renderInline(block)}</p>`)
  }
  return parts
}

/** 长描述 + 卖点 + 规格表 + 包装清单 → descriptionHtml。 */
export function buildDescriptionHtml(product) {
  const parts = []
  parts.push(...renderBlocks(product.longDescription))
  if (product.sellingPoints.length > 0) {
    parts.push('<ul>')
    for (const point of product.sellingPoints) parts.push(`<li>${escapeHtml(point)}</li>`)
    parts.push('</ul>')
  }
  if (product.specs.length > 0) {
    parts.push('<h3>Specifications</h3>')
    parts.push('<table>')
    for (const spec of product.specs) {
      parts.push(`<tr><td>${escapeHtml(spec.name)}</td><td>${escapeHtml(spec.value)}</td></tr>`)
    }
    parts.push('</table>')
  }
  if (product.boxItems.length > 0) {
    parts.push('<h3>In the box</h3>')
    parts.push('<ul>')
    for (const item of product.boxItems) parts.push(`<li>${escapeHtml(item)}</li>`)
    parts.push('</ul>')
  }
  return parts.join('\n')
}

/** 解析一份 product.md。 */
export function parseProductMd(text) {
  const { title, sections } = splitSections(normalizeText(text))
  const basic = pickSection(sections, '基本信息')
  const seo = pickSection(sections, '标题与 SEO')
  const selling = pickSection(sections, '卖点')
  const specs = pickSection(sections, '规格')
  const variants = pickSection(sections, '变体')
  const box = pickSection(sections, '包装清单')
  const video = pickSection(sections, '视频')
  const long = pickSection(sections, '长描述')

  const basicValues = basic ? parseKeyValues(basic.lines) : {}
  const seoValues = seo ? parseKeyValues(seo.lines) : {}
  const englishTitle = (seoValues['英文标题'] ?? '').trim() || title

  const product = {
    title: englishTitle,
    handle: (basicValues.Handle ?? '').trim(),
    category: (basicValues['分类'] ?? '').trim(),
    status: (basicValues['状态'] ?? 'draft').trim().toLowerCase(),
    productType: (basicValues['产品类型'] ?? '').trim(),
    vendor: (basicValues['厂商'] ?? '').trim(),
    tags: (basicValues['标签'] ?? '')
      .split(/[,，]/)
      .map((tag) => tag.trim())
      .filter((tag) => tag !== ''),
    keep: (basicValues['去留'] ?? '').trim(),
    seoTitle: (seoValues['SEO 标题'] ?? '').trim(),
    seoDescription: (seoValues['SEO 描述'] ?? '').trim(),
    sellingPoints: (selling ? parseList(selling.lines) : []).filter((item) => item !== ''),
    specs: (specs ? parseKeyValueList(specs.lines) : []).filter(
      (item) => item.value !== '' && item.value.toUpperCase() !== 'N/A',
    ),
    variants: variants ? parseVariants(variants.lines) : [],
    boxItems: box ? parseList(box.lines).filter((item) => item !== '') : [],
    video: video ? parseList(video.lines)[0] ?? '' : '',
    longDescription: long ? long.lines.join('\n').trim() : '',
  }
  product.descriptionHtml = buildDescriptionHtml(product)
  return product
}

/** 读取商品目录里的图片，按文件名排序。 */
export async function readImages(productDir) {
  const dir = join(productDir, 'images')
  let entries = []
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const images = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const lower = entry.name.toLowerCase()
    const dot = lower.lastIndexOf('.')
    if (dot < 0 || !IMAGE_EXT.has(lower.slice(dot))) continue
    images.push({ name: entry.name, path: join(dir, entry.name) })
  }
  images.sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return images
}

/** 单张图片的内容哈希（用于判断是否需要重传）。 */
export async function fileHash(path) {
  const bytes = await readFile(path)
  return createHash('sha256').update(bytes).digest('hex')
}

/** 内容指纹：md 原文 + 每张图片的内容哈希。文件没改就不发请求。 */
export async function contentHash(mdText, images) {
  const hash = createHash('sha256')
  hash.update(normalizeText(mdText).trim())
  for (const image of images) {
    hash.update(`\u0000${image.name}\u0000`)
    hash.update(image.hash ?? (await fileHash(image.path)))
  }
  return hash.digest('hex')
}

/** 目录名去掉「序号-」前缀，得到真正的 handle。 */
export function stripOrderPrefix(name) {
  return String(name).replace(/^\d{1,3}-/, '')
}

/** 静态校验：错误阻断同步，警告只提示。 */
export function validateProduct(product, dirName, images) {
  const issues = []
  const add = (level, code, message) => issues.push({ level, code, message })

  const expected = stripOrderPrefix(dirName)
  if (product.handle === '') add('error', 'P001', `缺少 Handle；文件夹「${dirName}」对应的 handle 应为「${expected}」`)
  else if (product.handle !== expected) {
    add('error', 'P001', `Handle「${product.handle}」与文件夹「${dirName}」（去掉序号后为「${expected}」）不一致`)
  }
  if (product.title === '') add('error', 'P002', '英文标题为空')
  else if (product.title.length > 120) add('warn', 'P002', `英文标题 ${product.title.length} 字符，可能过长`)

  const status = STATUS_MAP[product.status]
  if (status === undefined) add('error', 'P007', `状态「${product.status}」不合法，只支持 draft / active / archived`)

  if (product.variants.length === 0) add('error', 'P003', '变体表为空')
  const seenSku = new Set()
  for (const variant of product.variants) {
    if (!/^\d+(\.\d{1,2})?$/.test(variant.price)) {
      add('error', 'P005', `变体「${variant.name}」价格「${variant.price}」不合法（只写数字，两位小数）`)
    }
    if (variant.compareAtPrice !== '' && !/^\d+(\.\d{1,2})?$/.test(variant.compareAtPrice)) {
      add('error', 'P005', `变体「${variant.name}」划线价「${variant.compareAtPrice}」不合法`)
    }
    if (variant.sku !== '') {
      if (seenSku.has(variant.sku)) add('error', 'P004', `SKU「${variant.sku}」重复`)
      seenSku.add(variant.sku)
    }
  }

  if (images.length === 0) add('warn', 'P006', 'images/ 为空，商品将没有图片')
  else if (!images.some((image) => image.name.startsWith('01-main'))) {
    add('warn', 'P006', '缺少 01-main 主图，第一张图会作为主图')
  }

  if (product.seoTitle !== '' && product.seoTitle.length > SEO_TITLE_MAX) {
    add('warn', 'P009', `SEO 标题 ${product.seoTitle.length} 字符，超过 ${SEO_TITLE_MAX}`)
  }
  if (product.seoDescription !== '' && product.seoDescription.length > SEO_DESC_MAX) {
    add('warn', 'P009', `SEO 描述 ${product.seoDescription.length} 字符，超过 ${SEO_DESC_MAX}`)
  }
  if (product.specs.length === 0) add('warn', 'P010', '规格全空，GEO 结构化数据会缺字段')
  if (product.keep === '下架') add('warn', 'P011', '去留标记为「下架」，同步时不会自动下架线上商品')

  return issues
}

/** 变体名 → Shopify 选项值；单选项模型（选项名 Model）。 */
export function toOptionValues(variant, optionName = 'Model') {
  return [{ optionName: optionName, name: variant.name }]
}

export function toMoney(value) {
  return /^\d+(\.\d{1,2})?$/.test(value) ? value : ''
}
