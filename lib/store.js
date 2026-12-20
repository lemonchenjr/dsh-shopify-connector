/**
 * 插件私有状态：设置、同步状态、审计日志。
 *
 * 全部落在 <dataRoot>/<stateDir>/ 下，不写回 products/ 里的商品文件，
 * 这样商品工作区可以整体进 Git，而同步状态不会每天弄脏工作树。
 */
import { appendFile, mkdir, readFile, rename, writeFile } from './fsx.js'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** 默认数据目录：可用 DSH_SHOPIFY_DATA_ROOT 覆盖；不写死任何机器路径。 */
function defaultDataRoot() {
  const fromEnv = process.env.DSH_SHOPIFY_DATA_ROOT
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim()
  return join(homedir(), '.dsh', 'shopify-connector-data')
}

const DEFAULTS = {
  adminDomain: '',
  publicDomain: '',
  apiVersion: '2026-10',
  dataRoot: defaultDataRoot(),
  productsDir: 'products',
  ordersDir: 'orders',
  themeDir: 'theme',
  seoDir: 'seo',
  stateDir: '.shopify-plugin',
  syncConcurrency: 3,
  dryRunByDefault: true,
  enableThemeWrite: false,
  maskPII: true,
  geoProvider: 'none',
  reportEnabled: false,
  reportTime: '09:00',
  reportChannel: 'dingtalk',
  alertEnabled: false,
  alertInterval: 5,
  feeRate: 2.9,
  feeFixed: 0.3,
  ga4PropertyId: '',
  inventoryAlertEnabled: false,
  inventoryAlertTime: '09:00',
  reconcileEnabled: true,
  reconcileTime: '02:00',
  backupKeep: 8,
  backupSchedule: 'weekly',
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

async function readJson(file, fallback) {
  try {
    const text = await readFile(file, 'utf8')
    const parsed = JSON.parse(text)
    return isObject(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

async function writeJson(file, value) {
  const temporary = `${file}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await rename(temporary, file)
}

export function createStore(config) {
  const settings = { ...DEFAULTS, ...(isObject(config) ? config : {}) }
  // 路径用 getter：运行中切换 dataRoot 后立即生效，不会残留旧目录
  const paths = {
    get stateDir() { return join(settings.dataRoot, settings.stateDir) },
    get products() { return join(settings.dataRoot, settings.productsDir) },
    get settings() { return join(paths.stateDir, 'settings.json') },
    get state() { return join(paths.stateDir, 'state.json') },
    get ledger() { return join(paths.stateDir, 'logs', 'ledger.jsonl') },
  }

  return {
    settings,

    paths,

    async ensure() {
      await mkdir(paths.stateDir, { recursive: true })
      await mkdir(join(paths.stateDir, 'logs'), { recursive: true })
    },

    /** 用户可改的设置（域名、目录、并发）持久化在这里，界面改完立即生效。 */
    async loadSettings() {
      const stored = await readJson(paths.settings, {})
      return { ...settings, ...stored }
    },

    async saveSettings(patch) {
      const current = await readJson(paths.settings, {})
      const next = { ...current, ...(isObject(patch) ? patch : {}) }
      await this.ensure()
      await writeJson(paths.settings, next)
      return { ...settings, ...next }
    },

    /** 同步状态：商品 handle → 线上 id、内容哈希、媒体映射。 */
    async loadState() {
      const state = await readJson(paths.state, {})
      return {
        shop: typeof state.shop === 'string' ? state.shop : '',
        updatedAt: typeof state.updatedAt === 'string' ? state.updatedAt : '',
        products: isObject(state.products) ? state.products : {},
      }
    },

    async saveState(state) {
      await this.ensure()
      await writeJson(paths.state, {
        shop: state.shop ?? '',
        updatedAt: new Date().toISOString(),
        products: state.products ?? {},
      })
    },

    async log(entry) {
      await this.ensure()
      const line = JSON.stringify({ time: new Date().toISOString(), ...entry })
      await appendFile(paths.ledger, `${line}\n`, 'utf8')
    },

    async readLog(limit = 50) {
      try {
        const text = await readFile(paths.ledger, 'utf8')
        const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '')
        return lines.slice(-limit).reverse().map((line) => {
          try {
            return JSON.parse(line)
          } catch {
            return { time: '', action: 'log', summary: line.slice(0, 200) }
          }
        })
      } catch {
        return []
      }
    },
  }
}
