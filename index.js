/**
 * shopify-connector — Shopify 独立站运营插件的 Host 半边。 *
 * P0：设置页可打开、凭据可保存、连接可测试。 * P1：扫描 products/ 下的 product.md，生成同步计划，写入商品（含图片）。 *
 * 浏览器半边（client.js）只通过同源 /api/shopify/* 调用这里。 * Client Secret 永远不出本机进程。 */
import { mkdir, readFile, readdir, stat, writeFile } from './lib/fsx.js'
import { join } from 'node:path'
import { createStore } from './lib/store.js'
import { createShopifyClient, ShopifyError } from './lib/shopify.js'
import { applyPlan, buildPlan, remoteIndex, scan } from './lib/sync.js'
import { stripOrderPrefix } from './lib/product.js'
import { fetchOrders, fetchOrderRange, localTime, mergeOrders, normalizeOrder, orderList, ordersSince } from './lib/orders.js'
import { buildOrderSheets } from './lib/orders-report.js'
import { filterShipments, shipmentList, shipmentStats } from './lib/shipping.js'
import { backupTheme, compareWithRemote, listBackups, listThemes, publishBackup, readManifest } from './lib/themes.js'
import { childSitemaps, fetchText, runAudit, sitemapUrls } from './lib/seo.js'
import { buildSeoSheets } from './lib/seo-report.js'
import { collectDailyReport, formatAlert, formatReport, localClock, pushMessage } from './lib/report.js'
import { buildLlmsTxt, runGeoAudit } from './lib/geo.js'
import { buildGeoSheets } from './lib/geo-report.js'
import { runAdminAudit } from './lib/audit.js'
import { buildAuditSheets } from './lib/audit-report.js'
import { buildInventoryReport, inventorySheets, loadRules, saveRules } from './lib/inventory.js'
import { buildAftersaleReport, aftersaleSheets } from './lib/aftersale.js'
import { runBackup, listBackups as listDataBackups, backupRoot } from './lib/backup.js'
import { parseServiceAccount, runReport as runGa4Report } from './lib/ga4.js'
import {
  cancelOrder,
  deleteSupplier,
  getOrder,
  listOrders,
  listReceipts,
  listSuppliers,
  markOrdered,
  receiveOrder,
  retryReceipt,
  saveOrder,
  saveSupplier,
} from './lib/erp/purchase.js'
import { allLedgerRows, erpPaths, readJson, writeJson } from './lib/erp/store.js'
import { adjustStock, stocktakeConfirm, stocktakePreview } from './lib/erp/stock.js'
import { allCosts, weightedCost } from './lib/erp/cost.js'
import { lastReconcile, runReconcile } from './lib/erp/reconcile.js'
import { poSheets } from './lib/erp/po-report.js'
import { buildProfitReport } from './lib/erp/profit.js'
import { listRemoteChanges, pullRemote } from './lib/editor.js'
import { buildTurnover } from './lib/erp/turnover.js'
import { createFromSuggestions } from './lib/erp/purchase.js'
import {
  discardDraft,
  listHistory,
  listProducts,
  loadEditor,
  publishProducts,
  rollback,
  saveDraft,
  saveMeta,
} from './lib/editor.js'
import { buildReconcile, COST_TEMPLATE, ensureCostsDir, readCosts, readShippingCosts, SHIPPING_TEMPLATE } from './lib/reconcile.js'
import { buildReconcileSheets } from './lib/reconcile-report.js'
import { addStore, credentialKeyOf, findStore, loadRegistry, removeStore, saveRegistry, setDefaultStore, settingsForShop, updateStore } from './lib/stores.js'
import { writeXlsx } from './lib/xlsx.js'
import { DEFAULT_PRODUCT_TEMPLATE } from './lib/template.js'
import { createProduct, deleteProducts, uploadImage } from './lib/catalog.js'
import { clearVideo, readVideoMeta, setVideoLink, uploadVideoFile } from './lib/video.js'

export const name = 'shopify-connector'
export const inject = ['webServer']

const CREDENTIAL_KEY = 'shopify-connector/client-credentials'
const ROUTE_PREFIX = '/api/shopify'

const VERSION = '0.45.0'

function orderOf(name) {
  const match = /^(\d{1,3})-/.exec(String(name))
  return match === null ? 0 : Number(match[1])
}

function nextOrder(names) {
  return Math.max(0, ...names.map(orderOf)) + 1
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function slugifyName(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

async function listDirs(dir) {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

function serviceOf(ctx, key) {
  try {
    return ctx.get?.(key)
  } catch {
    return undefined
  }
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

async function readBody(request) {
  const text = await request.text()
  if (text.trim() === '') return {}
  try {
    const parsed = JSON.parse(text)
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    throw new ShopifyError('请求体不是合法 JSON', { code: 'BAD_BODY' })
  }
}

async function readJsonFile(file) {
  try {
    const text = await readFile(file, 'utf8')
    const parsed = JSON.parse(text)
    return parsed !== null && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

async function pathExists(target) {
  try {
    await stat(target)
    return true
  } catch {
    return false
  }
}

export function apply(ctx, config) {
  const store = createStore(config)
  const state = { settings: { ...store.settings }, shop: null, scopes: [], busy: null, lastSync: '', client: null, clientKey: '', seoJob: null, geoJob: null, ga4Report: null, requestShop: null }

  // 尽早建出 .shopify-plugin/ 与 logs，避免第一次写设置前目录不存在
  store.ensure().catch(() => {})

  /** 凭据来源：当前店铺的凭据键优先，其次主店铺键，最后工作区的 .shopify_app.json。 */
  async function loadCredentials() {
    const credentials = serviceOf(ctx, 'credentials')
    const shop = state.requestShop
    if (credentials && typeof credentials.readRecord === 'function') {
      const keys = []
      if (shop !== null && shop !== undefined) keys.push(credentialKeyOf(shop.adminDomain))
      if (shop === null || shop === undefined || shop.primary === true) keys.push(CREDENTIAL_KEY)
      for (const key of keys) {
        try {
          const record = await credentials.readRecord(key)
          const payload = record?.kind === 'grant' ? record.payload : undefined
          if (payload && typeof payload.clientId === 'string' && payload.clientId !== '') {
            return { clientId: payload.clientId, clientSecret: String(payload.clientSecret ?? ''), source: 'credentials' }
          }
        } catch {
          /* 换下一个键 */
        }
      }
    }
    if (state.requestShop === null || state.requestShop === undefined || state.requestShop.primary === true) {
      const file = join(store.settings.dataRoot, '.shopify_app.json')
      const legacy = await readJsonFile(file)
      if (legacy && typeof legacy.client_id === 'string') {
        return { clientId: legacy.client_id, clientSecret: String(legacy.client_secret ?? ''), source: 'file' }
      }
    }
    return { clientId: '', clientSecret: '', source: 'none' }
  }

  async function saveCredentials(clientId, clientSecret, adminDomain = '') {
    const credentials = serviceOf(ctx, 'credentials')
    if (!credentials || typeof credentials.modifyRecord !== 'function') {
      throw new ShopifyError('当前 profile 没有可用的凭据库，无法安全保存 secret', { code: 'NO_CREDENTIALS_SERVICE' })
    }
    const payload = { clientId, clientSecret, savedAt: new Date().toISOString() }
    await credentials.modifyRecord(CREDENTIAL_KEY, async () => ({ kind: 'grant', payload }))
    // 按店铺单独存一份：多店切换时不会互相覆盖
    const domain = String(adminDomain ?? '').trim().toLowerCase()
    if (domain !== '') {
      await credentials.modifyRecord(credentialKeyOf(domain), async () => ({ kind: 'grant', payload }))
    }
  }

  function clientFor(credentials) {
    const effective = settingsForShop(store.settings, state.requestShop)
    const key = `${credentials.clientId}\u0000${effective.adminDomain}\u0000${effective.apiVersion}`
    if (state.client !== null && state.clientKey === key) return state.client
    state.client = createShopifyClient({
      settings: effective,
      credentials,
      log: (entry) => store.log(entry).catch(() => {}),
    })
    state.clientKey = key
    return state.client
  }

  async function loadSettings() {
    const merged = await store.loadSettings()
    Object.assign(store.settings, merged)
    state.settings = store.settings
    return settingsForShop(store.settings, state.requestShop)
  }

  function siteOrigin(settings) {
    const host = String(settings.publicDomain || settings.adminDomain || '')
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
    if (host === '') throw new ShopifyError('还没有配置店铺域名（公开域名或后台域名）', { code: 'NO_DOMAIN' })
    return `https://${host}`
  }

  async function status() {
    const settings = await loadSettings()
    const credentials = await loadCredentials()
    const syncState = await store.loadState()
    let shop = null
    let scopes = []
    let connectionError = ''
    if (credentials.clientId !== '') {
      try {
        const client = clientFor(credentials)
        shop = await client.shopInfo()
        scopes = await client.appScopes()
        state.shop = shop
        state.scopes = scopes
      } catch (cause) {
        connectionError = cause instanceof Error ? cause.message : String(cause)
      }
    }
    const products = Object.values(syncState.products)
    return {
      ok: true,
      configured: credentials.clientId !== '' && credentials.clientSecret !== '',
      credentialSource: credentials.source,
      settings: {
        adminDomain: settings.adminDomain,
        publicDomain: settings.publicDomain,
        dataRoot: settings.dataRoot,
        productsDir: settings.productsDir,
        syncConcurrency: settings.syncConcurrency,
        enableThemeWrite: settings.enableThemeWrite === true,
      },
      shop,
      scopes,
      connectionError,
      synced: {
        products: products.length,
        lastSync: products
          .map((entry) => entry.syncedAt ?? '')
          .filter((value) => value !== '')
          .sort()
          .pop() ?? '',
      },
      hasOrdersScope: scopes.includes('read_orders'),
      hasFulfillmentScope: scopes.includes('read_fulfillments'),
    }
  }

  /** 目录为空时补出「序号-分类」，并按需从线上导入商品目录（序号-handle）。 */
  async function bootstrapProductTree() {
    const root = store.paths.products
    await mkdir(root, { recursive: true })
    let entries = []
    try {
      entries = await readdir(root, { withFileTypes: true })
    } catch {
      entries = []
    }
    const dirs = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
    const existing = new Set(dirs.map((entry) => stripOrderPrefix(entry.name)))
    let order = nextOrder(dirs.map((entry) => entry.name))
    const created = []
    for (const name of DEFAULT_CATEGORIES) {
      if (existing.has(name)) continue
      const dir = join(root, `${pad2(order)}-${name}`)
      await mkdir(dir, { recursive: true })
      created.push(dir)
      order += 1
    }
    return created
  }

  /** 本地没有商品目录时，从线上商品生成 99-online-import/NN-handle/。 */
  async function importOnlineProducts(limit = 50) {
    const credentials = await loadCredentials()
    if (credentials.clientId === '') return { imported: [], error: '店铺未连接，跳过线上导入' }
    const client = clientFor(credentials)
    const remote = await client.allProducts()
    const root = store.paths.products
    const category = join(root, '99-online-import')
    await mkdir(category, { recursive: true })
    let entries = []
    try {
      entries = await readdir(category, { withFileTypes: true })
    } catch {
      entries = []
    }
    const existing = new Set(entries.map((entry) => stripOrderPrefix(entry.name)))
    let order = nextOrder(entries.map((entry) => entry.name))
    const imported = []
    for (const product of remote.slice(0, limit)) {
      if (product.handle === undefined || existing.has(product.handle)) continue
      const dir = join(category, `${pad2(order)}-${product.handle}`)
      await mkdir(join(dir, 'images'), { recursive: true })
      const variant = product.variants?.nodes?.[0]
      const title = String(product.title ?? product.handle)
      const status = String(product.status ?? 'DRAFT').toLowerCase()
      const text = DEFAULT_PRODUCT_TEMPLATE
        .replace(/^# .*$/m, `# ${title}`)
        .replace(/^- Handle: .*$/m, `- Handle: ${product.handle}`)
        .replace(/^- 分类: .*$/m, '- 分类: online-import')
        .replace(/^- 状态: .*$/m, `- 状态: ${status}`)
        .replace(/^- 英文标题: .*$/m, `- 英文标题: ${title}`)
        .replace(/\| Default \| 0\.00 \| \| \| 0 \|/, `| Default | ${variant?.price ?? '0.00'} | | ${variant?.sku ?? ''} | 0 |`)
      await writeFile(join(dir, 'product.md'), text.replace(/\n/g, '\r\n'), 'utf8')
      imported.push(dir)
      order += 1
    }
    return { imported, error: '' }
  }

  async function scanOnly() {
    await loadSettings()
    let result = await scan(store)
    let createdDirs = []
    let importedDirs = []
    let notice = ''
    if (result.created === true || result.empty === true) {
      createdDirs = await bootstrapProductTree()
      if (result.empty === true) {
        try {
          const imported = await importOnlineProducts()
          importedDirs = imported.imported
          notice = imported.error
        } catch (cause) {
          notice = `线上导入失败：${cause instanceof Error ? cause.message : String(cause)}`
        }
      }
      result = await scan(store)
    }
    const errors = result.items.reduce((sum, item) => sum + item.issues.filter((issue) => issue.level === 'error').length, 0)
    const warns = result.items.reduce((sum, item) => sum + item.issues.filter((issue) => issue.level === 'warn').length, 0)
    return {
      ok: true,
      categories: result.categories ?? [],
      total: result.items.length,
      errors,
      warns,
      created: result.created === true || createdDirs.length > 0,
      empty: result.empty === true,
      createdDirs,
      importedDirs,
      notice,
      error: result.error ?? '',
      items: result.items.map((item) => ({
        handle: item.handle,
        title: item.product.title,
        status: item.product.status,
        category: item.categoryFolder,
        variants: item.product.variants.length,
        images: item.images.length,
        issues: item.issues,
      })),
    }
  }

  async function preview() {
    const settings = await loadSettings()
    const credentials = await loadCredentials()
    if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
    const client = clientFor(credentials)
    const scanned = await scan(store)
    const remote = await remoteIndex(client)
    const syncState = await store.loadState()
    const plan = buildPlan(scanned, remote, syncState)
    return {
      ok: true,
      shop: state.shop,
      summary: plan.summary,
      dataRoot: settings.dataRoot,
      items: plan.items.map((entry) => ({
        handle: entry.handle,
        title: entry.title,
        action: entry.action,
        note: entry.note,
        productId: entry.productId,
        variants: entry.variants,
        images: entry.images,
        newImages: entry.newImages,
        errors: entry.errors,
        warn: entry.warn,
        issues: entry.issues,
      })),
    }
  }

  async function apply(body) {
    if (state.busy !== null) throw new ShopifyError('已有同步正在执行，请等待完成', { code: 'BUSY' })
    if (body?.confirm !== true) throw new ShopifyError('写入线上需要显式确认（confirm: true）', { code: 'CONFIRM_REQUIRED' })
    const settings = await loadSettings()
    const credentials = await loadCredentials()
    if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
    const only = Array.isArray(body?.handles) ? body.handles : null

    state.busy = 'apply'
    const startedAt = Date.now()
    try {
      const client = clientFor(credentials)
      const scanned = await scan(store)
      const remote = await remoteIndex(client)
      const syncState = await store.loadState()
      syncState.shop = settings.adminDomain
      const plan = buildPlan(scanned, remote, syncState)
      const selected = only === null ? plan.items : plan.items.filter((entry) => only.includes(entry.handle))
      const results = await applyPlan(
        { ...plan, items: selected },
        { client, store, state: syncState },
      )
      const ok = results.filter((entry) => entry.ok).length
      const failed = results.filter((entry) => !entry.ok)
      await store.log({
        action: 'products.apply',
        trigger: 'ui',
        shop: settings.adminDomain,
        summary: `成功 ${ok} · 失败 ${failed.length}`,
        items: results.map((entry) => ({ handle: entry.handle, action: entry.action, ok: entry.ok })),
        durationMs: Date.now() - startedAt,
        result: failed.length === 0 ? 'ok' : 'partial',
      })
      state.lastSync = new Date().toISOString()
      return {
        ok: true,
        applied: ok,
        failed: failed.length,
        durationMs: Date.now() - startedAt,
        results,
        summary: plan.summary,
      }
    } finally {
      state.busy = null
    }
  }

  const DEFAULT_CATEGORIES = ['portable-solar-chargers', 'camping-solar-power', 'outdoor-tools']

  const ordersRoot = () => join(store.settings.dataRoot, store.settings.ordersDir)
  const datasetPath = () => join(ordersRoot(), 'dataset.json')

  async function loadDataset() {
    const base = { version: 1, shop: '', currency: 'USD', timeZone: '', lastSyncAt: '', orders: {} }
    const raw = await readJsonFile(datasetPath())
    if (raw === null) return base
    return { ...base, ...raw, orders: raw.orders !== null && typeof raw.orders === 'object' ? raw.orders : {} }
  }

  async function saveDataset(dataset) {
    await mkdir(ordersRoot(), { recursive: true })
    await writeFile(datasetPath(), `${JSON.stringify(dataset, null, 2)}\n`, 'utf8')
  }

  async function ordersSummary() {
    const dataset = await loadDataset()
    const records = orderList(dataset)
    const file = join(ordersRoot(), `orders-${new Date().getFullYear()}.xlsx`)
    let fileBytes = 0
    try {
      const { stat } = await import('node:fs/promises')
      fileBytes = (await stat(file)).size
    } catch {
      fileBytes = 0
    }
    return {
      ok: true,
      total: records.length,
      items: records.reduce((sum, order) => sum + (order.lineItems?.length ?? 0), 0),
      lastSyncAt: dataset.lastSyncAt ?? '',
      currency: dataset.currency ?? 'USD',
      timeZone: dataset.timeZone ?? '',
      file: records.length > 0 ? file : '',
      bytes: fileBytes,
      masked: true,
    }
  }

  /** 拉取并合并订单到数据集；导出与物流页共用。 */
  async function pullOrders(body) {
    const settings = await loadSettings()
    const credentials = await loadCredentials()
    if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
    const client = clientFor(credentials)
    const shop = state.shop ?? await client.shopInfo()
    state.shop = shop

    const dataset = await loadDataset()
    const full = body?.full === true
    const sinceDays = Number(body?.sinceDays ?? 30)
    let since = ''
    if (!full) {
      if (typeof dataset.lastSyncAt === 'string' && dataset.lastSyncAt !== '') {
        const from = new Date(dataset.lastSyncAt)
        from.setMinutes(from.getMinutes() - 10)
        since = from.toISOString()
      } else if (Number.isFinite(sinceDays) && sinceDays > 0) {
        since = new Date(Date.now() - sinceDays * 86_400_000).toISOString()
      }
    }

    const fetched = await fetchOrders(client, { since })
    const merged = mergeOrders(dataset, fetched.nodes)
    const next = {
      ...merged.dataset,
      version: 1,
      shop: settings.adminDomain,
      currency: shop.currencyCode,
      timeZone: shop.ianaTimezone,
      lastSyncAt: new Date().toISOString(),
    }
    await saveDataset(next)
    return { settings, shop, dataset: next, added: merged.added, updated: merged.updated, fetched: fetched.nodes.length, since }
  }

  async function exportOrders(body) {
    const pulled = await pullOrders(body)
    const maskPII = body?.maskPII === undefined ? true : body.maskPII === true
    const records = orderList(pulled.dataset)
    const sheets = buildOrderSheets(records, {
      shop: pulled.settings.publicDomain,
      timeZone: pulled.shop.ianaTimezone,
      currency: pulled.shop.currencyCode,
      since: pulled.since,
      maskPII,
      version: VERSION,
      local: (iso) => localTime(iso, pulled.shop.ianaTimezone),
    })
    const file = join(ordersRoot(), `orders-${new Date().getFullYear()}.xlsx`)
    await mkdir(ordersRoot(), { recursive: true })
    const buffer = writeXlsx(sheets)
    await writeFile(file, buffer)
    await store.log({
      action: 'orders.export',
      trigger: 'ui',
      shop: pulled.settings.adminDomain,
      summary: `订单 ${records.length} · 新增 ${pulled.added} · 更新 ${pulled.updated}`,
      result: 'ok',
    })
    return {
      ok: true,
      total: records.length,
      added: pulled.added,
      updated: pulled.updated,
      fetched: pulled.fetched,
      file,
      bytes: buffer.length,
      since: pulled.since,
      maskPII,
      timeZone: pulled.shop.ianaTimezone,
    }
  }

  async function shippingList(url) {
    const dataset = await loadDataset()
    const all = shipmentList(orderList(dataset))
    const items = filterShipments(all, {
      status: url.searchParams.get('status') ?? 'all',
      query: url.searchParams.get('query') ?? '',
    })
    return {
      ok: true,
      stats: shipmentStats(all),
      timeZone: dataset.timeZone ?? '',
      lastSyncAt: dataset.lastSyncAt ?? '',
      items,
    }
  }

  async function shippingSync(body) {
    const pulled = await pullOrders(body)
    const all = shipmentList(orderList(pulled.dataset))
    await store.log({
      action: 'shipping.sync',
      trigger: 'ui',
      shop: pulled.settings.adminDomain,
      summary: `发货 ${shipmentStats(all).shipped} · 待发货 ${shipmentStats(all).pending}`,
      result: 'ok',
    })
    return {
      ok: true,
      stats: shipmentStats(all),
      added: pulled.added,
      updated: pulled.updated,
      fetched: pulled.fetched,
    }
  }

  const seoRoot = () => join(store.settings.dataRoot, store.settings.seoDir, 'audits')

  /** 审计是长任务：立即返回，后台跑，界面轮询 /seo/last。 */
  async function startSeoAudit(body) {
    if (state.seoJob !== null && state.seoJob !== undefined && state.seoJob.status === 'running') {
      return { ok: true, running: true, job: state.seoJob }
    }
    const settings = await loadSettings()
    const origin = siteOrigin(settings)
    const job = {
      status: 'running',
      startedAt: new Date().toISOString(),
      done: 0,
      total: 0,
      error: '',
      result: null,
    }
    state.seoJob = job

    const run = async () => {
      const index = await fetchText(`${origin}/sitemap.xml`)
      if (index.status !== 200) throw new ShopifyError(`sitemap 抓取失败（HTTP ${index.status}）`, { code: 'SITEMAP' })
      const children = childSitemaps(index.text).filter((url) => /sitemap_(products|collections|pages)/.test(url))
      const urls = new Map()
      const remember = (value) => {
        try {
          const parsed = new URL(value)
          parsed.hash = ''
          const key = parsed.href.replace(/\/$/, '')
          if (!urls.has(key)) urls.set(key, parsed.href)
        } catch {
          /* 忽略非法 URL */
        }
      }
      remember(`${origin}/`)
      for (const child of children) {
        const sub = await fetchText(child)
        if (sub.status !== 200) continue
        for (const url of sitemapUrls(sub.text)) if (url.startsWith(origin)) remember(url)
      }
      const requested = Number(body?.limit)
      const limit = Number.isFinite(requested) ? Math.max(1, Math.min(200, requested)) : 60
      const list = [...urls.values()].slice(0, limit)
      if (list.length === 0) throw new ShopifyError('sitemap 里没有可审计的页面', { code: 'NO_URLS' })

      job.total = list.length
      const audit = await runAudit(list, { onProgress: (progress) => { job.done = progress.done } })
      const startedAt = job.startedAt
      const stamp = startedAt.slice(0, 19).replace(/[:]/g, '-')
      await mkdir(seoRoot(), { recursive: true })
      const jsonFile = join(seoRoot(), `${stamp}.json`)
      const xlsxFile = join(seoRoot(), `${stamp}.xlsx`)
      const record = { startedAt, origin, summary: audit.summary, pages: audit.pages, issues: audit.issues }
      await writeFile(jsonFile, `${JSON.stringify(record, null, 2)}\n`, 'utf8')
      await writeFile(xlsxFile, writeXlsx(buildSeoSheets(audit, { startedAt, origin })))
      await store.log({
        action: 'seo.audit',
        trigger: 'ui',
        shop: settings.publicDomain,
        summary: `页面 ${audit.pages.length} · 错误 ${audit.summary.errors} · 警告 ${audit.summary.warns} · 评分 ${audit.summary.score}`,
        result: 'ok',
      })
      job.status = 'done'
      job.result = {
        startedAt,
        origin,
        summary: audit.summary,
        pages: audit.pages.length,
        issues: audit.issues.slice(0, 400),
        jsonFile,
        xlsxFile,
      }
    }

    run().catch((cause) => {
      job.status = 'error'
      job.error = cause instanceof Error ? cause.message : String(cause)
    })
    return { ok: true, started: true, job: { status: job.status, total: job.total, done: job.done, startedAt: job.startedAt } }
  }

  async function seoLast() {
    const job = state.seoJob
    if (job !== null && job !== undefined) {
      if (job.status === 'running') {
        return { ok: true, running: true, done: job.done, total: job.total, startedAt: job.startedAt }
      }
      if (job.status === 'error') {
        return { ok: true, running: false, failed: true, error: job.error, startedAt: job.startedAt }
      }
      if (job.status === 'done' && job.result !== null) {
        return { ok: true, running: false, empty: false, ...job.result }
      }
    }
    let names = []
    try {
      names = (await readdir(seoRoot())).filter((name) => name.endsWith('.json')).sort()
    } catch {
      return { ok: true, empty: true }
    }
    if (names.length === 0) return { ok: true, empty: true }
    const latest = names[names.length - 1]
    try {
      const record = JSON.parse(await readFile(join(seoRoot(), latest), 'utf8'))
      return {
        ok: true,
        running: false,
        empty: false,
        startedAt: record.startedAt,
        origin: record.origin,
        summary: record.summary,
        pages: typeof record.pages === 'number' ? record.pages : (Array.isArray(record.pages) ? record.pages.length : 0),
        issues: Array.isArray(record.issues) ? record.issues.slice(0, 400) : [],
        jsonFile: join(seoRoot(), latest),
        xlsxFile: join(seoRoot(), latest.replace(/\.json$/, '.xlsx')),
      }
    } catch {
      return { ok: true, empty: true }
    }
  }



  const REPORT_KEY = 'shopify-connector/daily-report'

  async function loadReportConfig() {
    const settings = await loadSettings()
    let target = ''
    let secret = ''
    const credentials = serviceOf(ctx, 'credentials')
    if (credentials && typeof credentials.readRecord === 'function') {
      try {
        const record = await credentials.readRecord(REPORT_KEY)
        const payload = record?.kind === 'grant' ? record.payload : undefined
        if (payload !== null && typeof payload === 'object') {
          target = typeof payload.target === 'string' ? payload.target : ''
          secret = typeof payload.secret === 'string' ? payload.secret : ''
        }
      } catch {
        /* 凭据不可读时按未配置处理 */
      }
    }
    return {
      enabled: settings.reportEnabled === true,
      time: settings.reportTime || '09:00',
      channel: settings.reportChannel || 'dingtalk',
      alertEnabled: settings.alertEnabled === true,
      alertInterval: Number(settings.alertInterval ?? 5) || 5,
      target,
      secret,
      adminDomain: settings.adminDomain,
    }
  }

  async function saveReportConfig(body) {
    const patch = {}
    if (body?.enabled !== undefined) patch.reportEnabled = body.enabled === true
    if (typeof body?.time === 'string' && /^\d{2}:\d{2}$/.test(body.time)) patch.reportTime = body.time
    if (typeof body?.channel === 'string' && body.channel !== '') patch.reportChannel = body.channel
    if (body?.alertEnabled !== undefined) patch.alertEnabled = body.alertEnabled === true
    if (body?.alertInterval !== undefined) {
      const minutes = Number(body.alertInterval)
      if (Number.isFinite(minutes) && minutes >= 1) patch.alertInterval = Math.min(120, Math.round(minutes))
    }
    if (Object.keys(patch).length > 0) await store.saveSettings(patch)

    if (typeof body?.target === 'string' || typeof body?.secret === 'string' || body?.clear === true) {
      const credentials = serviceOf(ctx, 'credentials')
      if (!credentials || typeof credentials.modifyRecord !== 'function') {
        throw new ShopifyError('当前 profile 没有可用的凭据库，无法保存推送 Key', { code: 'NO_CREDENTIALS_SERVICE' })
      }
      if (body?.clear === true) {
        if (typeof credentials.deleteRecord === 'function') await credentials.deleteRecord(REPORT_KEY)
      } else {
        const current = await loadReportConfig()
        await credentials.modifyRecord(REPORT_KEY, async (record) => {
          const payload = record?.kind === 'grant' && record.payload !== null && typeof record.payload === 'object' ? record.payload : {}
          return {
            kind: 'grant',
            payload: {
              channel: patch.reportChannel ?? current.channel,
              target: typeof body.target === 'string' && body.target !== '' ? body.target : (payload.target ?? ''),
              secret: typeof body.secret === 'string' ? body.secret : (payload.secret ?? ''),
            },
          }
        })
      }
    }
    return loadReportConfig()
  }

  async function loadReportState() {
    const raw = await readJsonFile(join(store.settings.dataRoot, store.settings.stateDir, 'report-state.json'))
    return raw === null ? {} : raw
  }

  async function saveReportState(next) {
    const dir = join(store.settings.dataRoot, store.settings.stateDir)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'report-state.json'), `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  }

  async function buildReport() {
    const settings = await loadSettings()
    const credentials = await loadCredentials()
    if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
    const client = clientFor(credentials)
    const shop = state.shop ?? await client.shopInfo()
    state.shop = shop
    const metrics = await collectDailyReport(client, { timeZone: shop.ianaTimezone, daysAgo: 1 })
    const text = formatReport(metrics, { shop: settings.publicDomain })
    return { settings, shop, metrics, text }
  }

  async function reportStatus() {
    const config = await loadReportConfig()
    const reportState = await loadReportState()
    return {
      ok: true,
      enabled: config.enabled,
      time: config.time,
      channel: config.channel,
      configured: config.target !== '',
      targetHint: config.target === '' ? '' : `${config.target.slice(0, 10)}…${config.target.slice(-4)}`,
      lastDate: reportState.lastDate ?? '',
      lastAt: reportState.lastAt ?? '',
      lastResult: reportState.lastResult ?? '',
      alertEnabled: config.alertEnabled === true,
      alertInterval: config.alertInterval ?? 5,
      alertCheckedAt: reportState.alertCheckedAt ?? '',
      alertLastAt: reportState.alertLastAt ?? '',
      alertLastCount: Number(reportState.alertLastCount ?? 0),
    }
  }

  async function reportPreview() {
    const report = await buildReport()
    return { ok: true, metrics: report.metrics, text: report.text, timeZone: report.shop.ianaTimezone }
  }

  async function reportSend(body) {
    const config = await loadReportConfig()
    if (config.target === '') throw new ShopifyError('还没有配置推送地址或 Key', { code: 'NO_PUSH_TARGET' })
    const report = await buildReport()
    const title = `Shopify 日报 · ${report.metrics.date}`
    const result = await pushMessage(
      { channel: config.channel, target: config.target, secret: config.secret },
      title,
      report.text,
    )
    const now = new Date()
    const clock = localClock(now, report.shop.ianaTimezone)
    const previous = await loadReportState()
    await saveReportState({ ...previous, lastDate: clock.date, lastAt: now.toISOString(), lastResult: 'ok' })
    await store.log({
      action: 'report.send',
      trigger: body?.test === true ? 'ui' : 'schedule',
      shop: report.settings.adminDomain,
      summary: `昨日 ${report.metrics.orders} 单 · GMV ${report.metrics.gmvText} · 缺货 ${report.metrics.outOfStockCount}`,
      result: 'ok',
    })
    return { ok: true, channel: config.channel, metrics: report.metrics, text: report.text, detail: result.detail }
  }

  /** 定时检查：到点且今天没发过就发；DSH 晚启动会在下一个整分钟补发。 */
  async function checkDailyReport() {
    const config = await loadReportConfig()
    if (!config.enabled || config.target === '') return
    const credentials = await loadCredentials()
    if (credentials.clientId === '') return
    const client = clientFor(credentials)
    const shop = state.shop ?? await client.shopInfo()
    state.shop = shop
    const clock = localClock(new Date(), shop.ianaTimezone)
    if (clock.time < config.time) return
    const reportState = await loadReportState()
    if (reportState.lastDate === clock.date) return
    await reportSend({ test: false })
  }



  const geoRoot = () => join(store.settings.dataRoot, store.settings.seoDir, 'geo')
  const geoAudits = () => join(geoRoot(), 'audits')

  async function startGeoAudit(body) {
    if (state.geoJob !== null && state.geoJob !== undefined && state.geoJob.status === 'running') {
      return { ok: true, running: true, job: state.geoJob }
    }
    const settings = await loadSettings()
    const origin = siteOrigin(settings)
    const job = { status: 'running', startedAt: new Date().toISOString(), done: 0, total: 0, error: '', result: null }
    state.geoJob = job

    const run = async () => {
      const requested = Number(body?.limit)
      const limit = Number.isFinite(requested) ? Math.max(1, Math.min(30, requested)) : 12
      const audit = await runGeoAudit(origin, {
        limit,
        onProgress: (progress) => {
          job.done = progress.done
          job.total = progress.total
        },
      })
      const startedAt = job.startedAt
      const stamp = startedAt.slice(0, 19).replace(/[:]/g, '-')
      await mkdir(geoAudits(), { recursive: true })
      const jsonFile = join(geoAudits(), `${stamp}.json`)
      const xlsxFile = join(geoAudits(), `${stamp}.xlsx`)
      const record = { startedAt, origin, summary: audit.summary, crawlers: audit.crawlers, pages: audit.pages, issues: audit.issues }
      await writeFile(jsonFile, `${JSON.stringify(record, null, 2)}\n`, 'utf8')
      await writeFile(xlsxFile, writeXlsx(buildGeoSheets(audit, { startedAt, origin })))
      await store.log({
        action: 'geo.audit',
        trigger: 'ui',
        shop: settings.publicDomain,
        summary: `页面 ${audit.summary.pages} · 评分 ${audit.summary.score} · 禁止爬虫 ${audit.summary.blockedAgents}`,
        result: 'ok',
      })
      job.status = 'done'
      job.result = {
        startedAt,
        origin,
        summary: audit.summary,
        pages: audit.pages.length,
        crawlers: audit.crawlers,
        issues: audit.issues.slice(0, 300),
        jsonFile,
        xlsxFile,
      }
    }
    run().catch((cause) => {
      job.status = 'error'
      job.error = cause instanceof Error ? cause.message : String(cause)
    })
    return { ok: true, started: true, job: { status: job.status, total: job.total, done: job.done } }
  }

  async function geoLast() {
    const job = state.geoJob
    if (job !== null && job !== undefined) {
      if (job.status === 'running') return { ok: true, running: true, done: job.done, total: job.total, startedAt: job.startedAt }
      if (job.status === 'error') return { ok: true, running: false, failed: true, error: job.error }
      if (job.status === 'done' && job.result !== null) return { ok: true, running: false, empty: false, ...job.result }
    }
    let names = []
    try {
      names = (await readdir(geoAudits())).filter((name) => name.endsWith('.json')).sort()
    } catch {
      return { ok: true, empty: true }
    }
    if (names.length === 0) return { ok: true, empty: true }
    const latest = names[names.length - 1]
    try {
      const record = JSON.parse(await readFile(join(geoAudits(), latest), 'utf8'))
      const geo = record.geo ?? {}
      return {
        ok: true,
        running: false,
        empty: false,
        startedAt: record.startedAt,
        origin: record.origin,
        summary: geo.summary ?? record.summary,
        pages: geo.summary?.pages ?? (Array.isArray(record.pages) ? record.pages.length : 0),
        crawlers: geo.crawlers ?? record.crawlers ?? [],
        issues: Array.isArray(geo.issues) ? geo.issues.slice(0, 300) : (Array.isArray(record.issues) ? record.issues.slice(0, 300) : []),
        jsonFile: join(geoAudits(), latest),
        xlsxFile: join(geoAudits(), latest.replace(/\.json$/, '.xlsx')),
      }
    } catch {
      return { ok: true, empty: true }
    }
  }

  /** 生成 llms.txt 草稿：品牌摘要 + 集合 + 商品，落到 seo/geo/llms.txt。 */
  async function generateLlms() {
    const settings = await loadSettings()
    const origin = siteOrigin(settings)
    const scanned = await scan(store)
    const home = await fetchText(`${origin}/`).catch(() => ({ status: 0, text: '' }))
    let summary = ''
    if (home.status === 200) {
      const meta = /<meta[^>]+name=["']description["'][^>]*>/i.exec(home.text)
      const content = meta === null ? null : /content\s*=\s*("([^"]*)"|'([^']*)')/i.exec(meta[0])
      summary = content === null ? '' : (content[2] ?? content[3] ?? '')
    }
    const categories = (scanned.categories ?? []).map((folder) => {
      const slug = folder.replace(/^\d+-/, '')
      return {
        title: slug.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
        url: `${origin}/collections/${slug}`,
        note: `${scanned.items.filter((item) => item.categoryFolder === folder).length} products`,
      }
    })
    const products = scanned.items.slice(0, 40).map((item) => ({
      title: item.product.title,
      url: `${origin}/products/${item.handle}`,
      note: (item.product.seoDescription || item.product.sellingPoints[0] || '').slice(0, 120),
    }))
    const text = buildLlmsTxt({
      origin,
      summary,
      categories,
      products,
      generatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
    })
    await mkdir(geoRoot(), { recursive: true })
    const file = join(geoRoot(), 'llms.txt')
    await writeFile(file, `${text}\n`, 'utf8')
    await store.log({
      action: 'geo.llms',
      trigger: 'ui',
      summary: `${products.length} 个商品 · ${categories.length} 个集合`,
      result: 'ok',
    })
    return { ok: true, file, bytes: Buffer.byteLength(text), preview: text.slice(0, 1600), products: products.length, categories: categories.length }
  }

  const backupsRoot = () => join(store.settings.dataRoot, store.settings.themeDir, 'backups')

  async function themeContext() {
    const settings = await loadSettings()
    const credentials = await loadCredentials()
    if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
    const client = clientFor(credentials)
    const shop = state.shop ?? await client.shopInfo()
    state.shop = shop
    return { settings, client, shop }
  }

  async function themesOverview() {
    const { settings, client } = await themeContext()
    const themes = await listThemes(client)
    const backups = await listBackups(backupsRoot())
    return {
      ok: true,
      themes: themes.sort((left, right) => (left.role === 'main' ? -1 : right.role === 'main' ? 1 : 0)),
      writeEnabled: settings.enableThemeWrite === true,
      dir: backupsRoot(),
      backups,
    }
  }

  async function themeBackup(body) {
    const { settings, client, shop } = await themeContext()
    const themes = await listThemes(client)
    const themeId = body?.themeId === undefined || body.themeId === ''
      ? themes.find((theme) => theme.role === 'main')?.id
      : String(body.themeId)
    const theme = themes.find((item) => item.id === themeId)
    if (theme === undefined) throw new ShopifyError('找不到该主题', { code: 'THEME_NOT_FOUND' })
    const result = await backupTheme({
      client,
      theme,
      dir: backupsRoot(),
      shop: settings.adminDomain,
      includeBinaries: body?.includeBinaries === true,
    })
    await store.log({
      action: 'theme.backup',
      trigger: 'ui',
      shop: settings.adminDomain,
      summary: `${theme.name} · ${result.manifest.files.length} 个文件 · ${Math.round(result.bytes / 1024)} KB`,
      result: 'ok',
    })
    return {
      ok: true,
      file: result.file,
      name: result.name,
      bytes: result.bytes,
      files: result.manifest.files.length,
      themeId: theme.id,
      themeName: theme.name,
      role: theme.role,
    }
  }

  async function themeCompare(body) {
    const file = typeof body?.file === 'string' ? body.file : ''
    if (file === '') throw new ShopifyError('缺少备份文件', { code: 'MISSING_FILE' })
    const manifest = await readManifest(file)
    const { client } = await themeContext()
    const diff = await compareWithRemote(client, manifest.themeId, manifest)
    return { ok: true, manifest: { themeId: manifest.themeId, themeName: manifest.themeName, createdAt: manifest.createdAt }, diff, counts: { added: diff.added.length, removed: diff.removed.length, changed: diff.changed.length } }
  }

  async function themePublish(body) {
    const settings = await loadSettings()
    if (settings.enableThemeWrite !== true) {
      throw new ShopifyError('主题写入未开启，请先在设置里打开「允许写主题」', { code: 'THEME_WRITE_DISABLED' })
    }
    if (body?.confirm !== true) throw new ShopifyError('发布需要显式确认（confirm: true）', { code: 'CONFIRM_REQUIRED' })
    const file = typeof body?.file === 'string' ? body.file : ''
    if (file === '') throw new ShopifyError('缺少备份文件', { code: 'MISSING_FILE' })
    const manifest = await readManifest(file)
    const { client, shop } = await themeContext()

    // 写之前先备份当前线上状态，失败也能回滚
    const themes = await listThemes(client)
    const theme = themes.find((item) => item.id === manifest.themeId)
    const safety = theme === undefined ? null : await backupTheme({
      client,
      theme,
      dir: backupsRoot(),
      shop: settings.adminDomain,
      includeBinaries: manifest.includeBinaries === true,
    })

    const keys = Array.isArray(body?.keys) && body.keys.length > 0 ? body.keys : null
    const published = await publishBackup({
      client,
      themeId: manifest.themeId,
      file,
      keys,
      allowSettings: body?.allowSettings === true,
    })
    const ok = published.results.filter((item) => item.ok).length
    const failed = published.results.filter((item) => !item.ok && item.skipped !== true)
    const skipped = published.results.filter((item) => item.skipped === true).length
    await store.log({
      action: 'theme.publish',
      trigger: 'ui',
      shop: settings.adminDomain,
      summary: `写入 ${ok} · 失败 ${failed.length} · 跳过 ${skipped}`,
      items: published.results.slice(0, 50).map((item) => ({ key: item.key, ok: item.ok, error: item.error })),
      result: failed.length === 0 ? 'ok' : 'partial',
    })
    return {
      ok: true,
      written: ok,
      failed: failed.length,
      skipped,
      results: published.results,
      safetyBackup: safety === null ? '' : safety.file,
    }
  }

  async function buildReconcileReport(body) {
    const settings = await loadSettings()
    const credentials = await loadCredentials()
    if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
    const client = clientFor(credentials)
    const shop = state.shop ?? await client.shopInfo()
    state.shop = shop

    const now = new Date()
    const from = typeof body?.from === 'string' && body.from !== ''
      ? body.from
      : new Date(now.getTime() - 7 * 86_400_000).toISOString()
    const to = typeof body?.to === 'string' && body.to !== '' ? body.to : now.toISOString()
    const rate = Number.isFinite(Number(body?.feeRate)) ? Number(body.feeRate) : Number(settings.feeRate ?? 2.9)
    const fixed = Number.isFinite(Number(body?.feeFixed)) ? Number(body.feeFixed) : Number(settings.feeFixed ?? 0.3)

    const nodes = (await fetchOrderRange(client, { from, to })).nodes
    const orders = nodes.map((node) => normalizeOrder(node, shop.ianaTimezone))
    const costs = await readCosts(settings.dataRoot)
    const shippingCosts = await readShippingCosts(settings.dataRoot)
    const report = buildReconcile(orders, costs, shippingCosts, { feeRate: rate / 100, feeFixed: fixed })

    const label = `${from.slice(0, 10)}_${to.slice(0, 10)}`
    const dir = join(settings.dataRoot, settings.ordersDir)
    await mkdir(dir, { recursive: true })
    const file = join(dir, `对账-${label}.xlsx`)
    const buffer = writeXlsx(buildReconcileSheets(report, {
      from: from.slice(0, 10),
      to: to.slice(0, 10),
      timeZone: shop.ianaTimezone,
      feeLabel: `估算（费率 ${rate}% + 每单 ${fixed}）`,
      costSource: costs.size === 0 ? '未找到 costs/sku-costs.csv' : `costs/sku-costs.csv（${costs.size} 个 SKU）`,
      shippingSource: shippingCosts.size === 0
        ? '未找到 costs/shipping-costs.csv（运费成本按 0 计）'
        : `costs/shipping-costs.csv（${shippingCosts.size} 单）`,
    }))
    await writeFile(file, buffer)
    await store.log({
      action: 'reconcile.build',
      trigger: 'ui',
      shop: settings.adminDomain,
      summary: `订单 ${report.totals.orders} · SKU ${report.totals.skus} · 毛利 ${report.totals.profit}`,
      result: 'ok',
    })
    return {
      ok: true,
      file,
      bytes: buffer.length,
      totals: report.totals,
      rows: report.rows.slice(0, 40),
      missing: report.rows.filter((row) => row.missingCost).map((row) => row.sku),
      costsCount: costs.size,
      shippingCount: shippingCosts.size,
      fee: { rate, fixed },
    }
  }

  async function writeCostTemplate(body) {
    const kind = body?.kind === 'shipping' ? 'shipping' : 'sku'
    const dir = await ensureCostsDir(store.settings.dataRoot)
    const file = join(dir, kind === 'shipping' ? 'shipping-costs.csv' : 'sku-costs.csv')
    let exists = true
    try {
      await readFile(file, 'utf8')
    } catch {
      exists = false
    }
    if (!exists) await writeFile(file, kind === 'shipping' ? SHIPPING_TEMPLATE : COST_TEMPLATE, 'utf8')
    return { ok: true, file, created: !exists }
  }

  async function saveStoreCredentials(adminDomain, clientId, clientSecret) {
    const credentials = serviceOf(ctx, 'credentials')
    if (!credentials || typeof credentials.modifyRecord !== 'function') {
      throw new ShopifyError('当前 profile 没有可用的凭据库', { code: 'NO_CREDENTIALS_SERVICE' })
    }
    await credentials.modifyRecord(credentialKeyOf(adminDomain), async () => ({
      kind: 'grant',
      payload: { clientId, clientSecret, savedAt: new Date().toISOString() },
    }))
  }

  async function readStoreCredentials(entry) {
    const credentials = serviceOf(ctx, 'credentials')
    if (credentials && typeof credentials.readRecord === 'function') {
      for (const key of [credentialKeyOf(entry.adminDomain), CREDENTIAL_KEY]) {
        try {
          const record = await credentials.readRecord(key)
          const payload = record?.kind === 'grant' ? record.payload : undefined
          if (payload && typeof payload.clientId === 'string' && payload.clientId !== '') {
            return { clientId: payload.clientId, clientSecret: String(payload.clientSecret ?? ''), source: 'credentials' }
          }
        } catch {
          /* 下一个键 */
        }
      }
    }
    if (entry.primary) {
      const legacy = await readJsonFile(join(store.settings.dataRoot, '.shopify_app.json'))
      if (legacy && typeof legacy.client_id === 'string') {
        return { clientId: legacy.client_id, clientSecret: String(legacy.client_secret ?? ''), source: 'file' }
      }
    }
    return { clientId: '', clientSecret: '', source: 'none' }
  }

  function clientForShop(entry, credentials) {
    return createShopifyClient({
      settings: settingsForShop(store.settings, entry),
      credentials,
      log: (line) => store.log(line).catch(() => {}),
    })
  }

  async function storeStatusList(registry) {
    const stores = []
    for (const entry of registry.stores) {
      const credentials = await readStoreCredentials(entry)
      stores.push({
        adminDomain: entry.adminDomain,
        publicDomain: entry.publicDomain,
        currency: entry.currency,
        timezone: entry.timezone,
        primary: entry.primary === true,
        isDefault: entry.adminDomain === registry.defaultShop,
        configured: credentials.clientId !== '',
      })
    }
    return stores
  }

  /** 跨店汇总：逐店取昨日单量/GMV/缺货/待退款，按币种分组。 */
  async function storesOverview() {
    const registry = await loadRegistry(store.settings.dataRoot, store.settings)
    const rows = []
    for (const entry of registry.stores) {
      const credentials = await readStoreCredentials(entry)
      const base = {
        adminDomain: entry.adminDomain,
        publicDomain: entry.publicDomain,
        currency: entry.currency,
        timezone: entry.timezone,
      }
      if (credentials.clientId === '') {
        rows.push({ ...base, ok: false, error: '未配置令牌' })
        continue
      }
      try {
        const client = clientForShop(entry, credentials)
        const info = await client.shopInfo()
        const timezone = entry.timezone || info.ianaTimezone || 'Asia/Shanghai'
        const metrics = await collectDailyReport(client, { timeZone: timezone })
        rows.push({
          ...base,
          timezone,
          currency: metrics.currency || base.currency,
          ok: true,
          date: metrics.date,
          orders: metrics.orders,
          gmv: Number(metrics.gmv.toFixed(2)),
          gmvText: metrics.gmvText,
          outOfStock: metrics.outOfStockCount,
          pendingReturns: metrics.pendingReturns,
        })
      } catch (cause) {
        rows.push({ ...base, ok: false, error: cause instanceof Error ? cause.message : String(cause) })
      }
    }
    const totals = new Map()
    for (const row of rows) {
      if (row.ok !== true) continue
      const bucket = totals.get(row.currency) ?? { currency: row.currency, stores: 0, orders: 0, gmv: 0, outOfStock: 0, pendingReturns: 0 }
      bucket.stores += 1
      bucket.orders += row.orders
      bucket.gmv = Math.round((bucket.gmv + row.gmv) * 100) / 100
      bucket.outOfStock += row.outOfStock
      bucket.pendingReturns += row.pendingReturns
      totals.set(row.currency, bucket)
    }
    return { ok: true, date: rows.find((row) => row.ok === true)?.date ?? '', stores: rows, totals: [...totals.values()] }
  }

  /** 新订单提醒：按间隔轮询，发现上次检查之后创建的订单就推送。 */
  async function checkNewOrders({ force = false } = {}) {
    const config = await loadReportConfig()
    if (!config.alertEnabled || config.target === '') return { ok: true, skipped: true, pushed: 0 }
    const credentials = await loadCredentials()
    if (credentials.clientId === '') return { ok: true, skipped: true, pushed: 0 }

    const previous = await loadReportState()
    const now = Date.now()
    const lastCheck = typeof previous.alertCheckedAt === 'string' && previous.alertCheckedAt !== ''
      ? Date.parse(previous.alertCheckedAt)
      : 0
    if (!force && lastCheck !== 0 && now - lastCheck < config.alertInterval * 60_000) {
      return { ok: true, skipped: true, pushed: 0 }
    }

    const client = clientFor(credentials)
    const shop = state.shop ?? await client.shopInfo()
    state.shop = shop
    const since = lastCheck === 0 ? new Date(now).toISOString() : previous.alertCheckedAt
    const nodes = await ordersSince(client, { since })
    const orders = nodes
      .map((node) => normalizeOrder(node, shop.ianaTimezone))
      .filter((order) => order.createdAt !== '' && Date.parse(order.createdAt) > Date.parse(since))
      .filter((order) => order.cancelledAt === null || order.cancelledAt === undefined)

    const checkedAt = new Date(now).toISOString()
    if (orders.length === 0) {
      await saveReportState({ ...previous, alertCheckedAt: checkedAt })
      return { ok: true, pushed: 0, checked: true }
    }

    const text = formatAlert(orders, { shop: shop.name, timeZone: shop.ianaTimezone })
    await pushMessage(
      { channel: config.channel, target: config.target, secret: config.secret },
      `🛒 新订单 · ${orders.length} 单`,
      text,
    )
    await saveReportState({
      ...previous,
      alertCheckedAt: checkedAt,
      alertLastAt: checkedAt,
      alertLastCount: orders.length,
    })
    await store.log({
      action: 'report.alert',
      trigger: force ? 'ui' : 'schedule',
      shop: shop.myshopifyDomain ?? shop.name,
      summary: `新订单 ${orders.length} 单 · ${orders.reduce((sum, order) => sum + Number(order.total ?? 0), 0).toFixed(2)}`,
      result: 'ok',
    })
    return {
      ok: true,
      pushed: orders.length,
      text,
      orders: orders.map((order) => ({ name: order.name, total: order.total, currency: order.currency, createdAt: order.createdAt })),
    }
  }

  /** 新建商品目录：从 _template 复制 product.md，并建 images/。 */
  async function createProductDir(body) {
    const settings = await loadSettings()
    const handle = String(body?.handle ?? '').trim().toLowerCase()
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(handle)) {
      throw new ShopifyError('handle 只能用小写字母、数字和连字符，且以字母或数字开头', { code: 'BAD_HANDLE' })
    }
    const category = String(body?.category ?? '').trim()
    const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i
    if (category === '' || /[\\/:*?"<>|]/.test(category) || category.startsWith('_')) {
      throw new ShopifyError('分类名不合法（不能为空、不能包含 \\ / : * ? " < > |）', { code: 'BAD_CATEGORY' })
    }
    if (WINDOWS_RESERVED.test(slugifyName(category)) || /[. ]$/.test(category)) {
      throw new ShopifyError('分类名不能是 Windows 保留名，也不能以点或空格结尾', { code: 'BAD_CATEGORY' })
    }
    const title = String(body?.title ?? '').trim().slice(0, 200)
    const status = ['draft', 'active', 'archived'].includes(String(body?.status)) ? String(body.status) : 'draft'

    const root = store.paths.products
    const categorySlug = slugifyName(category) || 'uncategorized'
    const existingCategory = (await listDirs(root)).find(
      (name) => name === categorySlug || stripOrderPrefix(name) === categorySlug,
    )
    const categoryName = /^\d{1,3}-/.test(category)
      ? category
      : existingCategory ?? `${pad2(nextOrder(await listDirs(root)))}-${categorySlug}`
    const categoryDir = join(root, categoryName)
    await mkdir(join(categoryDir, 'images'), { recursive: true })
    const productOrder = nextOrder(await listDirs(categoryDir))
    const folder = `${pad2(productOrder)}-${handle}`
    const dir = join(categoryDir, folder)
    let exists = false
    try {
      await readFile(join(dir, 'product.md'), 'utf8')
      exists = true
    } catch {
      exists = false
    }
    if (exists) throw new ShopifyError('这个 handle 已经有 product.md 了', { code: 'EXISTS' })

    let template = ''
    try {
      template = await readFile(join(root, '_template', 'product.md'), 'utf8')
    } catch {
      template = DEFAULT_PRODUCT_TEMPLATE
    }
    let text = template
      .replace(/^# .*$/m, `# ${title === '' ? handle : title}`)
      .replace(/^- Handle: .*$/m, `- Handle: ${handle}`)
      .replace(/^- 状态: .*$/m, `- 状态: ${status}`)
    if (/^- 分类:/m.test(text)) text = text.replace(/^- 分类: .*$/m, `- 分类: ${categoryName}`)
    else text = text.replace(/^(- Handle: .*)$/m, `$1\n- 分类: ${categoryName}`)
    if (/^- 英文标题:/m.test(text) && title !== '') {
      text = text.replace(/^- 英文标题: .*$/m, `- 英文标题: ${title}`)
    }

    await mkdir(join(dir, 'images'), { recursive: true })
    // Windows 记事本友好：写 CRLF
    await writeFile(join(dir, 'product.md'), text.replace(/\n/g, '\r\n'), 'utf8')
    await store.log({ action: 'products.create', trigger: 'ui', summary: `${categoryName}/${folder}` })
    return { ok: true, dir, handle, category: categoryName, folder, status }
  }

  /** 工作区目录清单（数据根、商品、订单、成本、备份、报告、状态）。 */
  function workspaceDirs() {
    const settings = store.settings
    return [
      ['数据根目录', settings.dataRoot],
      ['商品目录', store.paths.products],
      ['订单目录', join(settings.dataRoot, settings.ordersDir)],
      ['成本表目录', join(settings.dataRoot, 'costs')],
      ['主题备份', join(settings.dataRoot, settings.themeDir, 'backups')],
      ['SEO 报告', join(settings.dataRoot, settings.seoDir, 'audits')],
      ['GEO 报告', join(settings.dataRoot, settings.seoDir, 'geo', 'audits')],
      ['插件状态', join(settings.dataRoot, settings.stateDir)],
    ]
  }

  async function setupStatus() {
    const dirs = []
    for (const [label, dir] of workspaceDirs()) {
      dirs.push({ label, dir, exists: await pathExists(dir) })
    }
    const costsDir = join(store.settings.dataRoot, 'costs')
    const files = []
    for (const name of ['sku-costs.csv', 'shipping-costs.csv']) {
      const file = join(costsDir, name)
      files.push({ name, file, exists: await pathExists(file) })
    }
    return { ok: true, dirs, files, root: store.settings.dataRoot }
  }

  /** 初始化工作区：补目录、补成本模板、补商品骨架，可选从线上导入商品。 */
  async function initWorkspace(body) {
    const created = []
    const failed = []
    for (const [label, dir] of workspaceDirs()) {
      try {
        if (await pathExists(dir)) continue
        await mkdir(dir, { recursive: true })
        created.push({ label, path: dir })
      } catch (cause) {
        failed.push({ label, path: dir, error: cause instanceof Error ? cause.message : String(cause) })
      }
    }

    const costsDir = join(store.settings.dataRoot, 'costs')
    for (const [name, content] of [['sku-costs.csv', COST_TEMPLATE], ['shipping-costs.csv', SHIPPING_TEMPLATE]]) {
      const file = join(costsDir, name)
      try {
        if (await pathExists(file)) continue
        await writeFile(file, content, 'utf8')
        created.push({ label: `成本模板 ${name}`, path: file })
      } catch (cause) {
        failed.push({ label: name, path: file, error: cause instanceof Error ? cause.message : String(cause) })
      }
    }

    try {
      await loadRegistry(store.settings.dataRoot, store.settings)
    } catch (cause) {
      failed.push({ label: '店铺注册表', path: 'shops.json', error: cause instanceof Error ? cause.message : String(cause) })
    }

    const products = { createdDirs: [], importedDirs: [], notice: '' }
    try {
      const scanned = await scan(store)
      if (scanned.created === true || scanned.empty === true) {
        products.createdDirs = await bootstrapProductTree()
        if (scanned.empty === true && body?.importProducts === true) {
          const imported = await importOnlineProducts()
          products.importedDirs = imported.imported
          products.notice = imported.error
        }
      }
    } catch (cause) {
      products.notice = `商品结构初始化失败：${cause instanceof Error ? cause.message : String(cause)}`
    }

    await store.log({
      action: 'setup.init',
      trigger: 'ui',
      summary: `新建 ${created.length} 项 · 商品目录 ${products.createdDirs.length} · 导入 ${products.importedDirs.length}`,
      result: failed.length === 0 ? 'ok' : 'partial',
    })
    return { ok: true, created, failed, products }
  }

  /** 后台只读审计：只用 Admin API 数据，不抓页面；运行很快，直接同步返回。 */
  /** 低库存推送：每天到点检查一次，同一天只推一次。 */
  async function checkInventoryAlert({ force = false } = {}) {
    const settings = await loadSettings()
    if (settings.inventoryAlertEnabled !== true && force !== true) return { ok: true, skipped: 'disabled' }
    const config = await loadReportConfig()
    if (config.target === '') return { ok: true, skipped: 'no-target' }
    const credentials = await loadCredentials()
    if (credentials.clientId === '') return { ok: true, skipped: 'no-credentials' }

    const now = new Date()
    const clock = localClock(now, 'Asia/Shanghai')
    const alertTime = settings.inventoryAlertTime || '09:00'
    if (force !== true && clock.time < alertTime) return { ok: true, skipped: 'not-time' }

    const reportState = await loadReportState()
    if (force !== true && reportState.inventoryLastDate === clock.date) return { ok: true, skipped: 'done' }

    const report = await buildInventoryReport(clientFor(credentials), settings.dataRoot)
    const low = report.items.filter((item) => item.gap > 0).slice(0, 10)
    const lines = [
      `低于安全库存 ${report.summary.low} 个 SKU，已断货 ${report.summary.out} 个，建议补货 ${report.summary.suggested} 件。`,
      '',
      ...low.map((item) => `- ${item.sku} ${item.title.slice(0, 28)}：现有 ${item.inventory} / 安全 ${item.safetyStock} → 补 ${item.suggested}`),
      '',
      `成本估算 $${Number(report.summary.cost ?? 0).toFixed(2)} · ${clock.date} ${clock.time}`,
    ]
    await pushMessage(
      { channel: config.channel, target: config.target, secret: config.secret },
      `库存预警 · ${clock.date}`,
      lines.join('\n'),
    )
    await saveReportState({ ...reportState, inventoryLastDate: clock.date, inventoryLastAt: now.toISOString(), inventoryLastCount: report.summary.low })
    await store.log({
      action: 'inventory.alert',
      trigger: force === true ? 'ui' : 'schedule',
      shop: settings.publicDomain,
      summary: `低库存 ${report.summary.low} · 建议补货 ${report.summary.suggested}`,
      result: 'ok',
    })
    return { ok: true, pushed: true, summary: report.summary, text: lines.join('\n') }
  }

  /** 每天 02:00 自动对账；有差异推到日报渠道。 */
  async function checkDailyReconcile() {
    const settings = await loadSettings()
    if (settings.reconcileEnabled === false) return { ok: true, skipped: 'disabled' }
    const now = new Date()
    const clock = localClock(now, 'Asia/Shanghai')
    if (clock.time < (settings.reconcileTime || '02:00')) return { ok: true, skipped: 'not-time' }
    const reportState = await loadReportState()
    if (reportState.reconcileLastDate === clock.date) return { ok: true, skipped: 'done' }
    const credentials = await loadCredentials()
    if (credentials.clientId === '') return { ok: true, skipped: 'no-credentials' }
    const snapshot = await runReconcile(settings.dataRoot, clientFor(credentials))
    const diff = snapshot.summary.localHigh + snapshot.summary.localLow + snapshot.summary.missing
    await saveReportState({
      ...reportState,
      reconcileLastDate: clock.date,
      reconcileLastAt: now.toISOString(),
      reconcileDiff: diff,
    })
    const config = await loadReportConfig()
    if (diff > 0 && config.target !== '') {
      const rows = snapshot.items.filter((item) => item.status !== 'ok').slice(0, 10)
      const lines = [
        `本地与 Shopify 库存有 ${diff} 个 SKU 不一致（阈值 ${snapshot.threshold}）。`,
        '',
        ...rows.map((item) => `- ${item.sku}：本地 ${item.local} / 线上 ${item.shopify === null ? '缺失' : item.shopify}（差异 ${item.diff === null ? '—' : item.diff}）`),
        '',
        '处理：库存页 → 对账，人工确认是否调整。',
      ]
      await pushMessage(
        { channel: config.channel, target: config.target, secret: config.secret },
        `库存对账差异 · ${clock.date}`,
        lines.join('\n'),
      )
    }
    await store.log({
      action: 'inventory.reconcile',
      trigger: 'schedule',
      shop: settings.publicDomain,
      summary: `一致 ${snapshot.summary.ok} · 差异 ${diff}`,
      result: diff === 0 ? 'ok' : 'partial',
    })
    return { ok: true, snapshot, diff }
  }

  async function startAdminAudit(kind) {
    const settings = await loadSettings()
    const origin = siteOrigin(settings)
    const credentials = await loadCredentials()
    if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
    const client = clientFor(credentials)

    const startedAt = new Date().toISOString()
    const audit = await runAdminAudit(client)
    const stamp = startedAt.slice(0, 19).replace(/[:]/g, '-')
    const targetDir = kind === 'geo' ? geoAudits() : seoRoot()
    await mkdir(targetDir, { recursive: true })
    const jsonFile = join(targetDir, `${stamp}.json`)
    const xlsxFile = join(targetDir, `${stamp}.xlsx`)
    const record = {
      startedAt,
      origin,
      source: 'admin-api',
      summary: audit.seo.summary,
      issues: audit.seo.issues,
      pages: audit.seo.summary.pages,
      geo: { summary: audit.geo.summary, issues: audit.geo.issues, crawlers: audit.crawlers },
      counts: audit.counts,
      theme: audit.theme,
      warnings: audit.warnings,
    }
    await writeFile(jsonFile, `${JSON.stringify(record, null, 2)}\n`, 'utf8')
    await writeFile(xlsxFile, writeXlsx(buildAuditSheets(audit, { startedAt, origin })))
    await store.log({
      action: 'audit.admin',
      trigger: 'ui',
      shop: settings.publicDomain,
      summary: `商品 ${audit.counts.products} · SEO ${audit.seo.summary.score} · GEO ${audit.geo.summary.score}`,
      result: 'ok',
    })

    const seoResult = {
      startedAt,
      origin,
      source: 'admin-api',
      summary: audit.seo.summary,
      pages: audit.seo.summary.pages,
      issues: audit.seo.issues.slice(0, 400),
      jsonFile,
      xlsxFile,
    }
    const geoResult = {
      startedAt,
      origin,
      source: 'admin-api',
      summary: audit.geo.summary,
      pages: audit.geo.summary.pages,
      crawlers: audit.crawlers,
      issues: audit.geo.issues.slice(0, 400),
      jsonFile,
      xlsxFile,
    }
    if (kind === 'geo') {
      state.geoJob = { status: 'done', startedAt, result: geoResult }
      return { ok: true, started: true, running: false, ...geoResult }
    }
    state.seoJob = { status: 'done', startedAt, result: seoResult }
    return { ok: true, started: true, running: false, ...seoResult }
  }

  const GA4_KEY = 'shopify-connector/ga4'

  async function loadGa4Account() {
    const credentials = serviceOf(ctx, 'credentials')
    if (!credentials || typeof credentials.readRecord !== 'function') return null
    try {
      const record = await credentials.readRecord(GA4_KEY)
      const payload = record?.kind === 'grant' ? record.payload : undefined
      if (payload && typeof payload.serviceAccount === 'string' && payload.serviceAccount !== '') {
        return parseServiceAccount(payload.serviceAccount)
      }
    } catch {
      /* 未配置 */
    }
    return null
  }

  async function saveGa4Account(text) {
    const credentials = serviceOf(ctx, 'credentials')
    if (!credentials || typeof credentials.modifyRecord !== 'function') {
      throw new ShopifyError('当前 profile 没有凭据库，无法保存服务账号', { code: 'NO_CREDENTIALS_SERVICE' })
    }
    await credentials.modifyRecord(GA4_KEY, async () => ({
      kind: 'grant',
      payload: { serviceAccount: text, savedAt: new Date().toISOString() },
    }))
  }

  async function ga4Status() {
    const settings = await loadSettings()
    const account = await loadGa4Account()
    return {
      ok: true,
      configured: account !== null,
      propertyId: settings.ga4PropertyId ?? '',
      accountEmail: account?.clientEmail ?? '',
      last: state.ga4Report,
    }
  }

  async function ga4FetchReport(days) {
    const settings = await loadSettings()
    const account = await loadGa4Account()
    if (account === null) throw new ShopifyError('还没有接入 GA4', { code: 'GA4_NOT_CONFIGURED' })
    if (!settings.ga4PropertyId) throw new ShopifyError('还没有填写 GA4 媒体资源 ID', { code: 'GA4_NO_PROPERTY' })
    const report = await runGa4Report(account, settings.ga4PropertyId, days)
    state.ga4Report = { ...report, error: '' }
    return report
  }

  async function route(request) {
    const url = new URL(request.url)
    const path = url.pathname.slice(ROUTE_PREFIX.length) || '/'
    const method = request.method.toUpperCase()

    const registry = await loadRegistry(store.settings.dataRoot, store.settings)
    const requestedShop = request.headers?.get !== undefined
      ? String(request.headers.get('x-dsh-shop') ?? '')
      : String(request.headers?.['x-dsh-shop'] ?? '')
    state.requestShop = findStore(registry, requestedShop) ?? findStore(registry, registry.defaultShop) ?? registry.stores[0]

    if (path === '/stores/overview' && method === 'GET') return json(200, await storesOverview())
    if (path === '/stores' && method === 'GET') {
      return json(200, {
        ok: true,
        stores: await storeStatusList(registry),
        defaultShop: registry.defaultShop,
        current: state.requestShop.adminDomain,
        settings: {
          adminDomain: store.settings.adminDomain,
          publicDomain: store.settings.publicDomain,
        },
      })
    }
    if (path === '/stores/upsert' && method === 'POST') {
      const body = await readBody(request)
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : ''
      const clientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : ''
      if (clientId === '' || clientSecret === '') throw new ShopifyError('Client ID 和 Secret 都不能为空', { code: 'EMPTY' })
      const normalized = String(body.adminDomain ?? '').trim().toLowerCase()
      if (normalized === '' || !normalized.includes('.')) throw new ShopifyError('店铺域名不合法，需要形如 xxx.myshopify.com', { code: 'BAD_DOMAIN' })
      const publicDomain = String(body.publicDomain ?? '').trim().toLowerCase()

      let entry = findStore(registry, normalized)
      if (entry === null) {
        entry = await addStore(store.settings.dataRoot, registry, {
          adminDomain: normalized,
          publicDomain,
          currency: body.currency,
          timezone: body.timezone,
        })
      } else if (publicDomain !== '') {
        entry = await updateStore(store.settings.dataRoot, registry, normalized, { publicDomain })
      }

      // 同时写全局键与按店键：这样无 x-dsh-shop 头的 status 也能读到凭据
      await saveCredentials(clientId, clientSecret, normalized)
      await setDefaultStore(store.settings.dataRoot, registry, normalized)
      await store.saveSettings({ adminDomain: normalized, publicDomain: publicDomain || entry.publicDomain || '' })
      Object.assign(store.settings, { adminDomain: normalized, publicDomain: publicDomain || entry.publicDomain || '' })
      state.client = null
      state.clientKey = ''

      let test = { ok: false, error: '' }
      let scopes = []
      try {
        const client = clientForShop(entry, { clientId, clientSecret })
        const info = await client.shopInfo()
        scopes = await client.appScopes()
        test = { ok: true, name: info.name, currency: info.currencyCode, timezone: info.ianaTimezone }
        state.shop = info
        state.scopes = scopes
      } catch (cause) {
        test = { ok: false, error: cause instanceof Error ? cause.message : String(cause) }
      }
      await store.log({ action: 'stores.upsert', trigger: 'ui', summary: `${normalized} · ${test.ok ? '连接成功' : '待验证'}` })
      return json(200, { ok: true, store: entry, test, scopes })
    }
    if (path === '/stores/add' && method === 'POST') {
      const body = await readBody(request)
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : ''
      const clientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : ''
      const entry = await addStore(store.settings.dataRoot, registry, {
        adminDomain: body.adminDomain,
        publicDomain: body.publicDomain,
        currency: body.currency,
        timezone: body.timezone,
      })
      let test = { ok: false, error: '' }
      if (clientId !== '') {
        await saveStoreCredentials(entry.adminDomain, clientId, clientSecret)
        try {
          const client = clientForShop(entry, { clientId, clientSecret })
          const info = await client.shopInfo()
          test = { ok: true, name: info.name, currency: info.currencyCode, timezone: info.ianaTimezone }
        } catch (cause) {
          test = { ok: false, error: cause instanceof Error ? cause.message : String(cause) }
        }
      }
      await store.log({ action: 'stores.add', trigger: 'ui', summary: `${entry.adminDomain} · ${test.ok ? '连接成功' : '待验证' }` })
      return json(200, { ok: true, store: entry, test })
    }
    if (path === '/stores/update' && method === 'POST') {
      const body = await readBody(request)
      const entry = await updateStore(store.settings.dataRoot, registry, body.adminDomain, {
        publicDomain: body.publicDomain,
        currency: body.currency,
        timezone: body.timezone,
      })
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : ''
      const clientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : ''
      let test = null
      if (clientId !== '') {
        await saveStoreCredentials(entry.adminDomain, clientId, clientSecret)
        try {
          const client = clientForShop(entry, { clientId, clientSecret })
          const info = await client.shopInfo()
          test = { ok: true, name: info.name, currency: info.currencyCode, timezone: info.ianaTimezone }
        } catch (cause) {
          test = { ok: false, error: cause instanceof Error ? cause.message : String(cause) }
        }
      }
      await store.log({ action: 'stores.update', trigger: 'ui', summary: `${entry.adminDomain}${test === null ? '' : test.ok ? ' · 连接成功' : ' · 连接失败'}` })
      return json(200, { ok: true, store: entry, test })
    }
    if (path === '/stores/remove' && method === 'POST') {
      const body = await readBody(request)
      await removeStore(store.settings.dataRoot, registry, body.adminDomain)
      await store.log({ action: 'stores.remove', trigger: 'ui', summary: String(body.adminDomain ?? '') })
      return json(200, { ok: true })
    }
    if (path === '/stores/default' && method === 'POST') {
      const body = await readBody(request)
      const entry = await setDefaultStore(store.settings.dataRoot, registry, body.adminDomain)
      return json(200, { ok: true, defaultShop: entry.adminDomain })
    }
    if (path === '/stores/test' && method === 'POST') {
      const body = await readBody(request)
      const entry = findStore(registry, body.adminDomain)
      if (entry === null) throw new ShopifyError('没有这个店铺', { code: 'NO_STORE' })
      const credentials = await readStoreCredentials(entry)
      if (credentials.clientId === '') throw new ShopifyError('这个店铺还没有配置令牌', { code: 'NO_CREDENTIALS' })
      const client = clientForShop(entry, credentials)
      const info = await client.shopInfo()
      return json(200, { ok: true, name: info.name, currency: info.currencyCode, timezone: info.ianaTimezone, domain: info.myshopifyDomain })
    }

    if (path === '/status' && method === 'GET') return json(200, await status())
    if (path === '/log' && method === 'GET') {
      const limit = Number(url.searchParams.get('limit') ?? 50)
      return json(200, { ok: true, entries: await store.readLog(Number.isFinite(limit) ? limit : 50) })
    }
    if (path === '/settings' && method === 'POST') {
      const body = await readBody(request)
      const patch = {}
      for (const key of ['adminDomain', 'publicDomain', 'dataRoot', 'productsDir', 'syncConcurrency', 'enableThemeWrite']) {
        if (body[key] !== undefined) patch[key] = body[key]
      }
      const settings = await store.saveSettings(patch)
      Object.assign(store.settings, settings)
      state.settings = store.settings
      state.client = null
      state.clientKey = ''
      await store.log({ action: 'settings.save', trigger: 'ui', summary: JSON.stringify(patch).slice(0, 200) })
      return json(200, { ok: true, settings })
    }
    if (path === '/credentials' && method === 'POST') {
      const body = await readBody(request)
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : ''
      const clientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : ''
      const current = await loadCredentials()
      const nextId = clientId === '' ? current.clientId : clientId
      const nextSecret = clientSecret === '' ? current.clientSecret : clientSecret
      if (nextId === '' || nextSecret === '') throw new ShopifyError('Client ID 和 Secret 都不能为空', { code: 'EMPTY' })
      const probe = clientFor({ clientId: nextId, clientSecret: nextSecret })
      const shop = await probe.shopInfo()
      const scopes = await probe.appScopes()
      const domain = String(body.adminDomain ?? shop?.myshopifyDomain ?? '').trim()
      await saveCredentials(nextId, nextSecret, domain)
      state.client = null
      state.clientKey = ''
      state.shop = shop
      state.scopes = scopes
      await store.log({ action: 'credentials.save', trigger: 'ui', shop: shop?.myshopifyDomain ?? '' })
      return json(200, { ok: true, shop, scopes })
    }
    if (path === '/test' && method === 'POST') {
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置凭据', { code: 'NO_CREDENTIALS' })
      const client = clientFor(credentials)
      const shop = await client.shopInfo()
      const scopes = await client.appScopes()
      state.shop = shop
      state.scopes = scopes
      return json(200, { ok: true, shop, scopes })
    }
    if (path === '/setup/status' && method === 'GET') return json(200, await setupStatus())
    if (path === '/setup/init' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await initWorkspace(body))
    }
    if (path === '/products/create' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await createProductDir(body))
    }
    if (path === '/scan' && method === 'POST') return json(200, await scanOnly())
    if (path === '/orders/summary' && method === 'GET') return json(200, await ordersSummary())
    if (path === '/orders/export' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await exportOrders(body))
    }
    if (path === '/shipping/list' && method === 'GET') return json(200, await shippingList(url))
    if (path === '/shipping/sync' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await shippingSync(body))
    }
    if (path === '/themes' && method === 'GET') return json(200, await themesOverview())
    if (path === '/themes/backup' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await themeBackup(body))
    }
    if (path === '/themes/backups' && method === 'GET') {
      return json(200, { ok: true, backups: await listBackups(backupsRoot()), writeEnabled: (await loadSettings()).enableThemeWrite === true })
    }
    if (path === '/themes/compare' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await themeCompare(body))
    }
    if (path === '/themes/publish' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await themePublish(body))
    }
    if (path === '/seo/audit' && method === 'POST') {
      await readBody(request)
      return json(200, await startAdminAudit('seo'))
    }
    if (path === '/seo/last' && method === 'GET') return json(200, await seoLast())
    if (path === '/report/status' && method === 'GET') return json(200, await reportStatus())
    if (path === '/report/preview' && method === 'GET') return json(200, await reportPreview())
    if (path === '/report/send' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await reportSend(body))
    }
    if (path === '/report/alert-check' && method === 'POST') {
      return json(200, await checkNewOrders({ force: true }))
    }
    if (path === '/report/settings' && method === 'POST') {
      const body = await readBody(request)
      const config = await saveReportConfig(body)
      return json(200, {
        ok: true,
        enabled: config.enabled,
        time: config.time,
        channel: config.channel,
        configured: config.target !== '',
      })
    }
    if (path === '/geo/audit' && method === 'POST') {
      await readBody(request)
      return json(200, await startAdminAudit('geo'))
    }
    if (path === '/geo/last' && method === 'GET') return json(200, await geoLast())
    if (path === '/geo/llms' && method === 'POST') return json(200, await generateLlms())
    if (path === '/reconcile/build' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await buildReconcileReport(body))
    }
    if (path === '/reconcile/status' && method === 'GET') {
      const settings = await loadSettings()
      const costs = await readCosts(settings.dataRoot)
      const shipping = await readShippingCosts(settings.dataRoot)
      return json(200, {
        ok: true,
        costsCount: costs.size,
        shippingCount: shipping.size,
        feeRate: Number(settings.feeRate ?? 2.9),
        feeFixed: Number(settings.feeFixed ?? 0.3),
      })
    }
    if (path === '/reconcile/template' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await writeCostTemplate(body))
    }
    if (path === '/preview' && method === 'POST') return json(200, await preview())
    if (path === '/apply' && method === 'POST') {
      const body = await readBody(request)
      return json(200, await apply(body))
    }
    if (path === '/inventory/report' && method === 'GET') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      return json(200, { ok: true, ...(await buildInventoryReport(clientFor(credentials), settings.dataRoot)) })
    }
    if (path === '/inventory/rules' && method === 'GET') {
      const settings = await loadSettings()
      return json(200, { ok: true, rules: await loadRules(settings.dataRoot) })
    }
    if (path === '/inventory/rules' && method === 'POST') {
      const settings = await loadSettings()
      const body = await readBody(request)
      const file = await saveRules(settings.dataRoot, body ?? {})
      return json(200, { ok: true, file })
    }
    if (path === '/inventory/export' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      const report = await buildInventoryReport(clientFor(credentials), settings.dataRoot)
      const dir = join(settings.dataRoot, 'inventory')
      await mkdir(dir, { recursive: true })
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, '-')
      const file = join(dir, `purchase-${stamp}.xlsx`)
      await writeFile(file, writeXlsx(inventorySheets(report)))
      return json(200, { ok: true, file, summary: report.summary })
    }
    if (path === '/aftersale/report' && method === 'GET') {
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      return json(200, { ok: true, ...(await buildAftersaleReport(clientFor(credentials))) })
    }
    if (path === '/aftersale/export' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      const report = await buildAftersaleReport(clientFor(credentials))
      const dir = join(settings.dataRoot, 'aftersale')
      await mkdir(dir, { recursive: true })
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, '-')
      const file = join(dir, `aftersale-${stamp}.xlsx`)
      await writeFile(file, writeXlsx(aftersaleSheets(report)))
      return json(200, { ok: true, file, summary: report.summary })
    }
    if (path === '/backup/status' && method === 'GET') {
      const settings = await loadSettings()
      const items = await listDataBackups(settings.dataRoot)
      return json(200, { ok: true, dir: backupRoot(settings.dataRoot), keep: settings.backupKeep ?? 8, items, last: items[0] ?? null })
    }
    if (path === '/backup/run' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const manifest = await runBackup(clientFor(credentials), settings.dataRoot, { keep: settings.backupKeep ?? 8 })
      await store.log({
        action: 'backup.run',
        trigger: 'ui',
        shop: settings.publicDomain,
        summary: `订单 ${manifest.counts.orders} · 客户 ${manifest.counts.customers} · 商品 ${manifest.counts.products} · 折扣码 ${manifest.counts.discounts}`,
        result: 'ok',
      })
      return json(200, { ok: true, manifest })
    }
    if (path === '/backup/file' && method === 'GET') {
      const settings = await loadSettings()
      const name = url.searchParams.get('name') ?? ''
      const file = url.searchParams.get('file') ?? 'manifest.json'
      if (!/^\d{8}-\d{6}$/.test(name) || !/^(orders|customers|products|discounts|manifest)\.json$/.test(file)) {
        throw new ShopifyError('备份文件名不合法', { code: 'BAD_NAME' })
      }
      const content = await readFile(join(backupRoot(settings.dataRoot), name, file), 'utf8')
      return json(200, { ok: true, name, file, content })
    }
    if (path === '/ga4/status' && method === 'GET') return json(200, await ga4Status())
    if (path === '/ga4/connect' && method === 'POST') {
      const body = await readBody(request)
      const propertyId = String(body?.propertyId ?? '').trim()
      if (!/^\d+$/.test(propertyId)) throw new ShopifyError('GA4 媒体资源 ID 应是纯数字', { code: 'GA4_BAD_PROPERTY' })
      const raw = String(body?.serviceAccount ?? '')
      parseServiceAccount(raw)
      await saveGa4Account(raw)
      await store.saveSettings({ ga4PropertyId: propertyId })
      let test = null
      let error = ''
      try {
        test = await ga4FetchReport(7)
      } catch (cause) {
        error = cause instanceof Error ? cause.message : String(cause)
      }
      return json(200, { ok: true, propertyId, test, error, status: await ga4Status() })
    }
    if (path === '/ga4/report' && method === 'GET') {
      const days = Number(url.searchParams.get('days') ?? 28)
      return json(200, { ok: true, report: await ga4FetchReport(Number.isFinite(days) && days > 0 ? days : 28) })
    }
    if (path === '/products/list' && method === 'GET') {
      const query = String(url.searchParams.get('query') ?? '').trim().toLowerCase()
      const data = await listProducts(store)
      const items = query === ''
        ? data.items
        : data.items.filter((item) => `${item.title} ${item.handle}`.toLowerCase().includes(query))
      return json(200, { ok: true, items, total: items.length })
    }
    if (path === '/products/detail' && method === 'GET') {
      const handle = String(url.searchParams.get('handle') ?? '').trim()
      const credentials = await loadCredentials()
      const client = credentials.clientId === '' ? null : clientFor(credentials)
      const editor = await loadEditor(store, client, handle)
      return json(200, { ok: true, ...editor, history: await listHistory(store, handle) })
    }
    if (path === '/products/draft' && method === 'POST') {
      const body = await readBody(request)
      const draft = await saveDraft(store, String(body?.handle ?? ''), body?.fields ?? {})
      return json(200, { ok: true, draft })
    }
    if (path === '/products/discard' && method === 'POST') {
      const body = await readBody(request)
      await discardDraft(store, String(body?.handle ?? ''))
      return json(200, { ok: true })
    }
    if (path === '/products/images' && method === 'POST') {
      const body = await readBody(request)
      const meta = {}
      for (const image of body?.images ?? []) {
        if (typeof image?.name === 'string' && image.name !== '') {
          const position = Number(image.position)
          meta[image.name] = { alt: String(image.alt ?? ''), ...(Number.isFinite(position) ? { position } : {}) }
        }
      }
      const target = (await listProducts(store)).items.find((entry) => entry.handle === String(body?.handle ?? ''))
      if (target === undefined) throw new ShopifyError('找不到商品', { code: 'NOT_FOUND' })
      await saveMeta(target.dir, meta)
      return json(200, { ok: true })
    }
    if (path === '/products/publish' && method === 'POST') {
      const body = await readBody(request)
      const handles = Array.isArray(body?.handles) ? body.handles.map(String) : []
      if (handles.length === 0) throw new ShopifyError('没有选择商品', { code: 'NO_HANDLES' })
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const result = await publishProducts({
        store,
        client: clientFor(credentials),
        handles,
        choicesByHandle: body?.choices ?? {},
      })
      await store.log({
        action: 'products.publish',
        trigger: 'ui',
        shop: (await loadSettings()).publicDomain,
        summary: `发布 ${result.ok} · 失败 ${result.failed}`,
        result: result.failed === 0 ? 'ok' : 'partial',
      })
      return json(200, { ok: true, ...result })
    }
    if (path === '/products/history' && method === 'GET') {
      const handle = String(url.searchParams.get('handle') ?? '').trim()
      return json(200, { ok: true, items: await listHistory(store, handle) })
    }
    if (path === '/products/rollback' && method === 'POST') {
      const body = await readBody(request)
      const result = await rollback(store, String(body?.handle ?? ''), String(body?.stamp ?? ''))
      return json(200, { ok: true, ...result })
    }
    if (path === '/inventory/alert' && method === 'GET') {
      const settings = await loadSettings()
      const config = await loadReportConfig()
      const reportState = await loadReportState()
      return json(200, {
        ok: true,
        enabled: settings.inventoryAlertEnabled === true,
        time: settings.inventoryAlertTime || '09:00',
        channel: config.channel,
        configured: config.target !== '',
        lastDate: reportState.inventoryLastDate ?? '',
        lastAt: reportState.inventoryLastAt ?? '',
        lastCount: Number(reportState.inventoryLastCount ?? 0),
      })
    }
    if (path === '/inventory/alert' && method === 'POST') {
      const body = await readBody(request)
      const patch = {}
      if (body?.enabled !== undefined) patch.inventoryAlertEnabled = body.enabled === true
      if (typeof body?.time === 'string' && /^\d{2}:\d{2}$/.test(body.time)) patch.inventoryAlertTime = body.time
      if (Object.keys(patch).length > 0) await store.saveSettings(patch)
      return json(200, { ok: true })
    }
    if (path === '/inventory/alert/test' && method === 'POST') {
      return json(200, await checkInventoryAlert({ force: true }))
    }
    if (path === '/erp/suppliers' && method === 'GET') {
      const settings = await loadSettings()
      return json(200, { ok: true, items: await listSuppliers(settings.dataRoot) })
    }
    if (path === '/erp/suppliers' && method === 'POST') {
      const settings = await loadSettings()
      const body = await readBody(request)
      return json(200, { ok: true, item: await saveSupplier(settings.dataRoot, body) })
    }
    if (path === '/erp/suppliers/delete' && method === 'POST') {
      const settings = await loadSettings()
      const body = await readBody(request)
      await deleteSupplier(settings.dataRoot, String(body?.id ?? ''))
      return json(200, { ok: true })
    }
    if (path === '/erp/purchases' && method === 'GET') {
      const settings = await loadSettings()
      const items = await listOrders(settings.dataRoot)
      return json(200, { ok: true, items, suppliers: await listSuppliers(settings.dataRoot) })
    }
    if (path === '/erp/purchases/detail' && method === 'GET') {
      const settings = await loadSettings()
      const id = String(url.searchParams.get('id') ?? '')
      const order = await getOrder(settings.dataRoot, id)
      if (order === null) throw new ShopifyError('采购单不存在', { code: 'NOT_FOUND' })
      return json(200, { ok: true, order, receipts: (await listReceipts(settings.dataRoot)).filter((item) => item.poId === id) })
    }
    if (path === '/erp/purchases/save' && method === 'POST') {
      const settings = await loadSettings()
      const body = await readBody(request)
      return json(200, { ok: true, order: await saveOrder(settings.dataRoot, body) })
    }
    if (path === '/erp/purchases/order' && method === 'POST') {
      const settings = await loadSettings()
      const body = await readBody(request)
      return json(200, { ok: true, order: await markOrdered(settings.dataRoot, String(body?.id ?? '')) })
    }
    if (path === '/erp/purchases/cancel' && method === 'POST') {
      const settings = await loadSettings()
      const body = await readBody(request)
      return json(200, { ok: true, order: await cancelOrder(settings.dataRoot, String(body?.id ?? '')) })
    }
    if (path === '/erp/purchases/receive' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const body = await readBody(request)
      const receipt = await receiveOrder(settings.dataRoot, clientFor(credentials), body ?? {})
      return json(200, { ok: true, receipt })
    }
    if (path === '/erp/purchases/export' && method === 'POST') {
      const settings = await loadSettings()
      const body = await readBody(request)
      const id = String(body?.id ?? '')
      const order = await getOrder(settings.dataRoot, id)
      if (order === null) throw new ShopifyError('采购单不存在', { code: 'NOT_FOUND' })
      const supplier = (await listSuppliers(settings.dataRoot)).find((item) => item.id === order.supplierId) ?? null
      const dir = erpPaths(settings.dataRoot).root
      await mkdir(dir, { recursive: true })
      const file = `${dir}/${id}.xlsx`
      await writeFile(file, writeXlsx(poSheets(order, supplier)))
      return json(200, { ok: true, file })
    }
    if (path === '/erp/receipts' && method === 'GET') {
      const settings = await loadSettings()
      return json(200, { ok: true, items: await listReceipts(settings.dataRoot) })
    }
    if (path === '/erp/receipts/retry' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const body = await readBody(request)
      return json(200, { ok: true, receipt: await retryReceipt(settings.dataRoot, clientFor(credentials), String(body?.id ?? '')) })
    }
    if (path === '/erp/ledger' && method === 'GET') {
      const settings = await loadSettings()
      const rows = await allLedgerRows(settings.dataRoot)
      const sku = String(url.searchParams.get('sku') ?? '')
      const docId = String(url.searchParams.get('docId') ?? '')
      const items = rows
        .filter((row) => (sku === '' || row.sku === sku) && (docId === '' || row.docId === docId))
        .slice(-300)
        .reverse()
      return json(200, { ok: true, items })
    }
    if (path === '/erp/adjust' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const body = await readBody(request)
      const result = await adjustStock(settings.dataRoot, clientFor(credentials), body ?? {})
      return json(200, { ok: true, ...result })
    }
    if (path === '/erp/stocktake' && method === 'GET') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      return json(200, { ok: true, ...(await stocktakePreview(settings.dataRoot, clientFor(credentials))) })
    }
    if (path === '/erp/stocktake' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const body = await readBody(request)
      return json(200, { ok: true, ...(await stocktakeConfirm(settings.dataRoot, clientFor(credentials), body?.items ?? [])) })
    }
    if (path === '/erp/cost' && method === 'GET') {
      const settings = await loadSettings()
      return json(200, { ok: true, items: await allCosts(settings.dataRoot) })
    }
    if (path === '/erp/cost/detail' && method === 'GET') {
      const settings = await loadSettings()
      return json(200, { ok: true, item: await weightedCost(settings.dataRoot, String(url.searchParams.get('sku') ?? '')) })
    }
    if (path === '/erp/reconcile' && method === 'GET') {
      const settings = await loadSettings()
      return json(200, { ok: true, snapshot: await lastReconcile(settings.dataRoot) })
    }
    if (path === '/erp/reconcile/run' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      return json(200, { ok: true, snapshot: await runReconcile(settings.dataRoot, clientFor(credentials)) })
    }
    if (path === '/erp/profit' && method === 'GET') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const days = Number(url.searchParams.get('days') ?? 30)
      const report = await buildProfitReport(clientFor(credentials), settings.dataRoot, {
        days: Number.isFinite(days) && days > 0 ? Math.min(365, Math.round(days)) : 30,
        feeRate: Number(settings.feeRate ?? 0),
        feeFixed: Number(settings.feeFixed ?? 0),
      })
      return json(200, { ok: true, ...report })
    }
    if (path === '/erp/turnover' && method === 'GET') {
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      return json(200, { ok: true, ...(await buildTurnover(clientFor(credentials))) })
    }
    if (path === '/erp/purchases/from-suggestions' && method === 'POST') {
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const body = await readBody(request)
      const report = await buildInventoryReport(clientFor(credentials), settings.dataRoot)
      const order = await createFromSuggestions(settings.dataRoot, report.items, {
        supplierId: String(body?.supplierId ?? ''),
        currency: String(body?.currency ?? 'USD'),
      })
      return json(200, { ok: true, order })
    }
    if (path === '/erp/tasks' && method === 'GET') {
      const settings = await loadSettings()
      const reportState = await loadReportState()
      const tasks = [
        { key: 'daily', name: '每日经营日报', enabled: settings.reportEnabled === true, time: settings.reportTime || '09:00', last: reportState.lastAt ?? '', channel: settings.reportChannel },
        { key: 'alert', name: '新订单提醒', enabled: settings.alertEnabled === true, time: `每 ${settings.alertInterval ?? 5} 分钟`, last: reportState.alertLastAt ?? '' },
        { key: 'inventory', name: '低库存推送', enabled: settings.inventoryAlertEnabled === true, time: settings.inventoryAlertTime || '09:00', last: reportState.inventoryLastAt ?? '' },
        { key: 'reconcile', name: '每日库存对账', enabled: settings.reconcileEnabled !== false, time: settings.reconcileTime || '02:00', last: reportState.reconcileLastAt ?? '', diff: Number(reportState.reconcileDiff ?? 0) },
      ]
      return json(200, { ok: true, tasks })
    }
    if (path === '/erp/tasks' && method === 'POST') {
      const body = await readBody(request)
      const key = String(body?.key ?? '')
      const patch = {}
      if (key === 'daily') {
        if (body?.enabled !== undefined) patch.reportEnabled = body.enabled === true
        if (typeof body?.time === 'string' && /^\d{2}:\d{2}$/.test(body.time)) patch.reportTime = body.time
      } else if (key === 'alert') {
        if (body?.enabled !== undefined) patch.alertEnabled = body.enabled === true
      } else if (key === 'inventory') {
        if (body?.enabled !== undefined) patch.inventoryAlertEnabled = body.enabled === true
        if (typeof body?.time === 'string' && /^\d{2}:\d{2}$/.test(body.time)) patch.inventoryAlertTime = body.time
      } else if (key === 'reconcile') {
        if (body?.enabled !== undefined) patch.reconcileEnabled = body.enabled === true
        if (typeof body?.time === 'string' && /^\d{2}:\d{2}$/.test(body.time)) patch.reconcileTime = body.time
      } else {
        throw new ShopifyError('未知任务', { code: 'UNKNOWN_TASK' })
      }
      if (Object.keys(patch).length > 0) await store.saveSettings(patch)
      return json(200, { ok: true })
    }
    if (path === '/products/create' && method === 'POST') {
      const body = await readBody(request)
      const created = await createProduct(store, body ?? {})
      return json(200, { ok: true, ...created })
    }
    if (path === '/products/delete' && method === 'POST') {
      const body = await readBody(request)
      if (body?.confirm !== true) throw new ShopifyError('删除需要显式确认（confirm: true）', { code: 'CONFIRM_REQUIRED' })
      const handles = Array.isArray(body?.handles) ? body.handles.map(String) : []
      if (handles.length === 0) throw new ShopifyError('没有选择商品', { code: 'NO_HANDLES' })
      const credentials = await loadCredentials()
      const client = body?.deleteRemote === true && credentials.clientId !== '' ? clientFor(credentials) : null
      const result = await deleteProducts(store, client, handles, { deleteRemote: body?.deleteRemote === true })
      await store.log({
        action: 'products.delete',
        trigger: 'ui',
        shop: (await loadSettings()).publicDomain,
        summary: `删除 ${result.ok} · 失败 ${result.failed}${body?.deleteRemote === true ? '（含线上）' : '（仅本地）'}`,
        result: result.failed === 0 ? 'ok' : 'partial',
      })
      return json(200, { ok: true, ...result })
    }
    if (path === '/products/images/upload' && method === 'POST') {
      const body = await readBody(request)
      const result = await uploadImage(store, String(body?.handle ?? ''), String(body?.filename ?? ''), body?.data ?? '')
      return json(200, { ok: true, ...result })
    }
    if (path === '/products/changes' && method === 'GET') {
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      return json(200, { ok: true, items: await listRemoteChanges(store, clientFor(credentials)) })
    }
    if (path === '/products/pull' && method === 'POST') {
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const body = await readBody(request)
      const result = await pullRemote(store, clientFor(credentials), String(body?.handle ?? ''))
      return json(200, { ok: true, ...result })
    }
    if (path === '/orders/sync' && method === 'POST') {
      const body = await readBody(request)
      const pulled = await pullOrders({ sinceDays: body?.days ?? 30, full: body?.full === true })
      const records = orderList(pulled.dataset)
      return json(200, {
        ok: true,
        total: records.length,
        added: pulled.added,
        updated: pulled.updated,
        fetched: pulled.fetched,
        lastSyncAt: pulled.dataset.lastSyncAt ?? '',
      })
    }
    if (path === '/sync/all' && method === 'POST') {
      const body = await readBody(request)
      const settings = await loadSettings()
      const credentials = await loadCredentials()
      if (credentials.clientId === '') throw new ShopifyError('还没有配置 Client ID / Secret', { code: 'NO_CREDENTIALS' })
      const client = clientFor(credentials)
      const pulled = await pullOrders({ sinceDays: body?.days ?? 30 })
      const records = orderList(pulled.dataset)
      const shipments = shipmentStats(shipmentList(records))
      let changes = []
      try {
        changes = await listRemoteChanges(store, client)
      } catch {
        changes = []
      }
      await store.log({
        action: 'sync.all',
        trigger: 'ui',
        shop: settings.publicDomain,
        summary: `订单 +${pulled.added} · 更新 ${pulled.updated} · 商品变更 ${changes.length}`,
        result: 'ok',
      })
      return json(200, {
        ok: true,
        at: new Date().toISOString(),
        orders: { total: records.length, added: pulled.added, updated: pulled.updated, fetched: pulled.fetched },
        shipments,
        changes: changes.length,
        changesDetail: changes.slice(0, 20),
      })
    }
    if (path === '/products/import' && method === 'POST') {
      const result = await importOnlineProducts()
      return json(200, { ok: true, imported: result.imported ?? [], notice: result.error ?? '' })
    }
    if (path === '/products/video' && method === 'GET') {
      const handle = String(url.searchParams.get('handle') ?? '')
      const target = (await listProducts(store)).items.find((entry) => entry.handle === handle)
      if (target === undefined) throw new ShopifyError('找不到商品', { code: 'NOT_FOUND' })
      return json(200, { ok: true, video: await readVideoMeta(target.dir) })
    }
    if (path === '/products/video' && method === 'POST') {
      const body = await readBody(request)
      const handle = String(body?.handle ?? '')
      const target = (await listProducts(store)).items.find((entry) => entry.handle === handle)
      if (target === undefined) throw new ShopifyError('找不到商品', { code: 'NOT_FOUND' })
      if (body?.clear === true) return json(200, { ok: true, video: await clearVideo(target.dir) })
      return json(200, { ok: true, video: await setVideoLink(target.dir, String(body?.url ?? '')) })
    }
    if (path === '/products/videos/upload' && method === 'POST') {
      const body = await readBody(request)
      const handle = String(body?.handle ?? '')
      const target = (await listProducts(store)).items.find((entry) => entry.handle === handle)
      if (target === undefined) throw new ShopifyError('找不到商品', { code: 'NOT_FOUND' })
      return json(200, { ok: true, video: await uploadVideoFile(target.dir, String(body?.filename ?? ''), body?.data ?? '') })
    }
    return json(404, { ok: false, error: { message: `未知接口 ${method} ${path}` } })
  }

  // 日报定时器：每分钟检查一次；DSH 0.4 起 timer 服务键是 std:timer，没有该服务时退回 setInterval。
  ctx.effect(() => {
    const tick = () => {
      checkDailyReport().catch((cause) => {
        store.log({ action: 'report.error', summary: cause instanceof Error ? cause.message : String(cause) }).catch(() => {})
      })
      checkNewOrders().catch((cause) => {
        store.log({ action: 'report.alert.error', summary: cause instanceof Error ? cause.message : String(cause) }).catch(() => {})
      })
      checkInventoryAlert().catch((cause) => {
        store.log({ action: 'inventory.alert.error', summary: cause instanceof Error ? cause.message : String(cause) }).catch(() => {})
      })
      checkDailyReconcile().catch((cause) => {
        store.log({ action: 'inventory.reconcile.error', summary: cause instanceof Error ? cause.message : String(cause) }).catch(() => {})
      })
    }
    const timer = serviceOf(ctx, 'std:timer')
    const disposers = []
    if (timer !== undefined && typeof timer.interval === 'function') {
      disposers.push(timer.interval(tick, 60_000))
    } else {
      const handle = setInterval(tick, 60_000)
      if (typeof handle.unref === 'function') handle.unref()
      disposers.push(() => clearInterval(handle))
    }
    // 启动 30 秒后补一次，覆盖「开机时已经过点」的情况
    if (timer !== undefined && typeof timer.timeout === 'function') {
      disposers.push(timer.timeout(tick, 30_000))
    } else {
      const handle = setTimeout(tick, 30_000)
      if (typeof handle.unref === 'function') handle.unref()
      disposers.push(() => clearTimeout(handle))
    }
    return () => {
      for (const dispose of disposers) dispose()
    }
  }, 'shopify-connector: daily report scheduler')

  ctx.effect(
    () => ctx.webServer.register({
      kind: 'exact',
      path: `${ROUTE_PREFIX}/health`,
      auth: 'anonymous',
      resource: async () => json(200, { ok: true, plugin: 'shopify-connector', version: VERSION }),
    }),
    'shopify-connector: health route',
  )

  ctx.effect(
    () => ctx.webServer.register({
      kind: 'prefix',
      path: ROUTE_PREFIX,
      auth: 'required',
      // resource 路由只接受 GET/HEAD，写操作必须走 handler 路由。
      handler: async (req, res) => {
        try {
          const chunks = []
          for await (const chunk of req) chunks.push(chunk)
          const method = (req.method ?? 'GET').toUpperCase()
          const headers = {}
          for (const [key, value] of Object.entries(req.headers ?? {})) {
            if (typeof value === 'string') headers[key] = value
          }
          const request = new Request(`http://127.0.0.1${req.url ?? ROUTE_PREFIX}`, {
            method,
            headers,
            body: chunks.length > 0 && method !== 'GET' && method !== 'HEAD'
              ? Buffer.concat(chunks)
              : undefined,
          })
          const response = await route(request)
          const text = await response.text()
          res.writeHead(response.status, {
            'Content-Type': response.headers.get('content-type') ?? 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          res.end(text)
        } catch (cause) {
          const error = cause instanceof ShopifyError
            ? { message: cause.message, code: cause.code, detail: cause.detail }
            : { message: cause instanceof Error ? cause.message : String(cause) }
          const statusCode = error.code === 'NO_CREDENTIALS' || error.code === 'CONFIRM_REQUIRED'
            ? 400
            : error.code === 'THEME_WRITE_DISABLED'
              ? 403
              : 500
          res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ ok: false, error }))
        }
      },
    }),
    'shopify-connector: api routes',
  )
}
