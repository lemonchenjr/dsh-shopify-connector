/**
 * 多店铺注册表：shops.json。
 * 每店一条记录，凭据按店铺存 DSH 凭据库（键 shopify-connector/admin-token-<域名点转连字符>）。
 */
import { mkdir, readFile, writeFile } from './fsx.js'
import { dirname, join } from 'node:path'

export const DEFAULT_CREDENTIAL_PREFIX = 'shopify-connector/admin-token'

export function registryPath(dataRoot) {
  return join(dataRoot, 'shops.json')
}

function normalizeDomain(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
}

/**
 * 把店铺域名压成 DSH 合法的分量：小写、点号等一律转成连字符。
 * DSH 凭据 key 形如 `<scope>/<id>`，每段必须匹配 /^[a-z][a-z0-9-]*$/，
 * 不能包含点号、冒号、下划线或大写，否则 parseCredentialKey 抛错、插件无法激活。
 */
function keySegmentFromDomain(domain) {
  const slug = domain
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `admin-token-${slug}`
}

export function credentialKeyOf(adminDomain, primary = false) {
  const domain = normalizeDomain(adminDomain)
  if (domain === '') return DEFAULT_CREDENTIAL_PREFIX
  return `shopify-connector/${keySegmentFromDomain(domain)}`
}

export async function loadRegistry(dataRoot, settings) {
  const file = registryPath(dataRoot)
  let parsed = null
  try {
    parsed = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    parsed = null
  }
  if (parsed === null || !Array.isArray(parsed.stores) || parsed.stores.length === 0) {
    const primary = {
      adminDomain: normalizeDomain(settings.adminDomain),
      publicDomain: normalizeDomain(settings.publicDomain),
      currency: 'USD',
      timezone: 'Asia/Shanghai',
      primary: true,
      addedAt: new Date().toISOString(),
    }
    parsed = { version: 1, defaultShop: primary.adminDomain, stores: [primary] }
    await saveRegistry(dataRoot, parsed)
    return parsed
  }
  if (typeof parsed.defaultShop !== 'string' || parsed.defaultShop === '') {
    parsed.defaultShop = parsed.stores[0].adminDomain
  }
  return parsed
}

export async function saveRegistry(dataRoot, registry) {
  const file = registryPath(dataRoot)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(registry, null, 2)}\n`, 'utf8')
}

export function findStore(registry, domain) {
  const normalized = normalizeDomain(domain)
  return registry.stores.find((item) => item.adminDomain === normalized) ?? null
}

export async function addStore(dataRoot, registry, input) {
  const adminDomain = normalizeDomain(input.adminDomain)
  if (adminDomain === '' || !adminDomain.includes('.')) {
    throw new Error('店铺域名不合法，需要形如 xxx.myshopify.com')
  }
  if (findStore(registry, adminDomain) !== null) throw new Error('这个店铺已经在列表里了')
  const entry = {
    adminDomain,
    publicDomain: normalizeDomain(input.publicDomain ?? ''),
    currency: String(input.currency ?? 'USD').trim() || 'USD',
    timezone: String(input.timezone ?? 'Asia/Shanghai').trim() || 'Asia/Shanghai',
    primary: registry.stores.length === 0,
    addedAt: new Date().toISOString(),
  }
  registry.stores.push(entry)
  await saveRegistry(dataRoot, registry)
  return entry
}

export async function removeStore(dataRoot, registry, domain) {
  const normalized = normalizeDomain(domain)
  const entry = findStore(registry, normalized)
  if (entry === null) throw new Error('没有这个店铺')
  if (entry.primary) throw new Error('主店铺不能移除，可以新增店铺后改默认')
  registry.stores = registry.stores.filter((item) => item.adminDomain !== normalized)
  if (registry.defaultShop === normalized) registry.defaultShop = registry.stores[0].adminDomain
  await saveRegistry(dataRoot, registry)
  return true
}

export async function setDefaultStore(dataRoot, registry, domain) {
  const entry = findStore(registry, domain)
  if (entry === null) throw new Error('没有这个店铺')
  registry.defaultShop = entry.adminDomain
  await saveRegistry(dataRoot, registry)
  return entry
}

/** 更新店铺的公开域名/币种/时区（不改令牌）。 */
export async function updateStore(dataRoot, registry, domain, patch = {}) {
  const entry = findStore(registry, domain)
  if (entry === null) throw new Error('没有这个店铺')
  if (typeof patch.publicDomain === 'string') entry.publicDomain = normalizeDomain(patch.publicDomain)
  if (typeof patch.currency === 'string' && patch.currency.trim() !== '') entry.currency = patch.currency.trim()
  if (typeof patch.timezone === 'string' && patch.timezone.trim() !== '') entry.timezone = patch.timezone.trim()
  await saveRegistry(dataRoot, registry)
  return entry
}

/** 切换店铺后，把该店的公开域名、币种覆盖到设置上（其余仍是全局设置）。 */
export function settingsForShop(settings, shop) {
  if (shop === null || shop === undefined) return settings
  return {
    ...settings,
    adminDomain: shop.adminDomain || settings.adminDomain,
    publicDomain: shop.publicDomain || settings.publicDomain,
    currency: shop.currency || settings.currency,
    ianaTimezone: shop.timezone || settings.ianaTimezone,
  }
}
