/**
 * Shopify Admin API 客户端（client credentials 授权）。
 *
 * - token 只在内存里缓存，提前 5 分钟刷新；刷新失败不无限重试。
 * - 限流（429 / 5xx / 网络错误）指数退避；401 时换一次 token 再试。
 * - 图片走 stagedUploadsCreate → multipart 上传 → 得到 resourceUrl，
 *   再由 productSet 的 files 引用，避免把二进制塞进 GraphQL。
 */
import { readFile, stat } from './fsx.js'
import { extname } from 'node:path'

const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
}

export function mimeOf(file) {
  return MIME[extname(file).toLowerCase()] ?? 'application/octet-stream'
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class ShopifyError extends Error {
  constructor(message, { code = '', status = 0, detail = '' } = {}) {
    super(message)
    this.name = 'ShopifyError'
    this.code = code
    this.status = status
    this.detail = detail
  }
}

export function createShopifyClient({ settings, credentials, log }) {
  let token = ''
  let expiresAt = 0
  let refreshing = null

  const origin = () => `https://${settings.adminDomain}`.replace(/\/+$/, '')
  const graphqlUrl = () => `${origin()}/admin/api/${settings.apiVersion}/graphql.json`

  async function fetchToken() {
    const { clientId, clientSecret } = credentials
    if (!clientId || !clientSecret) {
      throw new ShopifyError('还没有配置 Client ID / Client Secret', { code: 'NO_CREDENTIALS' })
    }
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    })
    const response = await fetch(`${origin()}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
    })
    const text = await response.text()
    if (!response.ok) {
      let hint = ''
      try {
        const parsed = JSON.parse(text)
        const code = String(parsed.error ?? '')
        if (code === 'shop_not_permitted') {
          hint = '店铺与 App 不在同一个 Shopify 组织，client credentials 无法使用；请把店铺加入同一组织，或改用 OAuth 安装'
        } else if (code === 'invalid_client') {
          hint = 'Client ID 或 Client Secret 不正确'
        } else if (code === 'invalid_request') {
          hint = '请求缺少必要参数（grant_type / client_id / client_secret）'
        } else if (code !== '') {
          hint = `Shopify 返回：${code}`
        }
      } catch {
        hint = ''
      }
      throw new ShopifyError(hint === '' ? '换取 access token 失败' : `换取 access token 失败：${hint}`, {
        code: 'TOKEN_FAILED',
        status: response.status,
        detail: text.slice(0, 400),
      })
    }
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new ShopifyError('token 响应不是 JSON', { code: 'TOKEN_PARSE', detail: text.slice(0, 200) })
    }
    if (typeof payload.access_token !== 'string' || payload.access_token === '') {
      throw new ShopifyError('token 响应缺少 access_token', { code: 'TOKEN_EMPTY', detail: text.slice(0, 200) })
    }
    token = payload.access_token
    const lifetime = Number(payload.expires_in ?? 3600)
    expiresAt = Date.now() + Math.max(60, lifetime - 300) * 1000
    return token
  }

  async function ensureToken(force = false) {
    if (!force && token !== '' && Date.now() < expiresAt) return token
    if (refreshing === null) {
      refreshing = fetchToken().finally(() => {
        refreshing = null
      })
    }
    return refreshing
  }

  async function request(query, variables, { attempt = 0, forceToken = false } = {}) {
    const auth = await ensureToken(forceToken)
    let response
    try {
      response = await fetch(graphqlUrl(), {
        method: 'POST',
        headers: {
          'X-Shopify-Access-Token': auth,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ query, variables: variables ?? {} }),
      })
    } catch (cause) {
      if (attempt < 3) {
        await sleep(500 * 2 ** attempt)
        return request(query, variables, { attempt: attempt + 1, forceToken })
      }
      throw new ShopifyError('网络请求失败', { code: 'NETWORK', detail: String(cause) })
    }

    if (response.status === 401 && attempt < 2) {
      return request(query, variables, { attempt: attempt + 1, forceToken: true })
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 4) {
      const retryAfter = Number(response.headers.get('retry-after') ?? 0)
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 600 * 2 ** attempt)
      return request(query, variables, { attempt: attempt + 1, forceToken })
    }
    const text = await response.text()
    if (!response.ok) {
      throw new ShopifyError(`Shopify 返回 HTTP ${response.status}`, {
        code: 'HTTP',
        status: response.status,
        detail: text.slice(0, 600),
      })
    }
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new ShopifyError('响应不是 JSON', { code: 'PARSE', detail: text.slice(0, 300) })
    }
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      const message = payload.errors.map((item) => item?.message ?? String(item)).join('; ')
      throw new ShopifyError(message, { code: 'GRAPHQL', detail: JSON.stringify(payload.errors).slice(0, 800) })
    }
    if (payload.data === undefined || payload.data === null) {
      throw new ShopifyError('响应缺少 data', { code: 'EMPTY', detail: text.slice(0, 300) })
    }
    return payload.data
  }

  /** 统一读取 userErrors 并抛出；返回 payload 本身。 */
  function unwrap(data, key) {
    const payload = data?.[key]
    if (!payload) {
      throw new ShopifyError(`${key} 没有返回结果`, { code: 'EMPTY_PAYLOAD', detail: JSON.stringify(data).slice(0, 400) })
    }
    const errors = Array.isArray(payload.userErrors) ? payload.userErrors : []
    if (errors.length > 0) {
      const message = errors
        .map((item) => `${(item.field ?? []).join('.')}${item.field ? ': ' : ''}${item.message ?? ''}`)
        .join(' | ')
      throw new ShopifyError(message, { code: 'USER_ERRORS', detail: JSON.stringify(errors).slice(0, 800) })
    }
    return payload
  }

  async function stagedUpload(filePath, options = {}) {
    const info = await stat(filePath)
    const filename = filePath.split(/[\\/]/).pop() ?? 'file'
    const mimeType = options?.mimeType ?? mimeOf(filePath)
    const resource = options?.resource ?? 'IMAGE'
    const data = await request(
      `mutation Stage($input: [StagedUploadInput!]!) {
        stagedUploadsCreate(input: $input) {
          stagedTargets { url resourceUrl parameters { name value } }
          userErrors { field message }
        }
      }`,
      { input: [{ resource, filename, mimeType, httpMethod: 'POST', fileSize: String(info.size) }] },
    )
    const payload = unwrap(data, 'stagedUploadsCreate')
    const target = payload.stagedTargets?.[0]
    if (!target?.url || !target?.resourceUrl) {
      throw new ShopifyError(`暂存上传没有返回目标（${filename}）`, { code: 'STAGED_EMPTY' })
    }
    const form = new FormData()
    for (const parameter of target.parameters ?? []) {
      form.append(parameter.name, parameter.value)
    }
    const bytes = await readFile(filePath)
    form.append('file', new Blob([bytes], { type: mimeType }), filename)
    const upload = await fetch(target.url, { method: 'POST', body: form })
    if (!upload.ok) {
      const detail = await upload.text().catch(() => '')
      throw new ShopifyError(`图片上传失败（${filename}）`, {
        code: 'UPLOAD',
        status: upload.status,
        detail: detail.slice(0, 300),
      })
    }
    return { filename, resourceUrl: target.resourceUrl }
  }

  /** REST 调用（主题资产只有 REST 接口）。 */
  async function rest(path, { method = 'GET', body, allow404 = false } = {}, attempt = 0) {
    const auth = await ensureToken(attempt > 0)
    const url = `${origin()}/admin/api/${settings.apiVersion}/${path.replace(/^\/+/, '')}`
    let response
    try {
      response = await fetch(url, {
        method,
        headers: {
          'X-Shopify-Access-Token': auth,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch (cause) {
      if (attempt < 3) {
        await sleep(500 * 2 ** attempt)
        return rest(path, { method, body, allow404 }, attempt + 1)
      }
      throw new ShopifyError('网络请求失败（REST）', { code: 'NETWORK', detail: String(cause) })
    }
    if (response.status === 401 && attempt < 2) {
      return rest(path, { method, body, allow404 }, attempt + 1)
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 4) {
      const retryAfter = Number(response.headers.get('retry-after') ?? 0)
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 600 * 2 ** attempt)
      return rest(path, { method, body, allow404 }, attempt + 1)
    }
    if (allow404 && response.status === 404) return null
    const text = await response.text()
    if (!response.ok) {
      throw new ShopifyError(`REST ${response.status} ${path}`, {
        code: 'REST',
        status: response.status,
        detail: text.slice(0, 500),
      })
    }
    if (text === '') return {}
    try {
      return JSON.parse(text)
    } catch {
      throw new ShopifyError('REST 响应不是 JSON', { code: 'PARSE', detail: text.slice(0, 300) })
    }
  }

  async function shopInfo() {
    const data = await request(`{ shop { name myshopifyDomain currencyCode ianaTimezone } }`)
    return data.shop
  }

  async function appScopes() {
    const data = await request(`{ currentAppInstallation { accessScopes { handle } } }`)
    return (data.currentAppInstallation?.accessScopes ?? []).map((scope) => scope.handle)
  }

  async function allProducts() {
    const products = []
    let cursor = null
    for (let page = 0; page < 40; page += 1) {
      const data = await request(
        `query Products($cursor: String) {
          products(first: 100, after: $cursor) {
            edges { node {
              id handle updatedAt title status
              options { id name }
              variants(first: 50) { nodes { id sku price } }
              media(first: 50) { nodes { id alt ... on MediaImage { image { url } } } }
            } }
            pageInfo { hasNextPage endCursor }
          }
        }`,
        { cursor },
      )
      const connection = data.products
      for (const edge of connection.edges ?? []) products.push(edge.node)
      if (!connection.pageInfo?.hasNextPage) break
      cursor = connection.pageInfo.endCursor
    }
    return products
  }

  return {
    shopInfo,
    appScopes,
    allProducts,
    stagedUpload,
    graphql: request,
    rest,
    get tokenExpiresAt() {
      return expiresAt
    },
  }
}
