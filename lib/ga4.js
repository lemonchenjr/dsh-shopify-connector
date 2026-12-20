/**
 * GA4 接入：服务账号 + Analytics Data API（runReport）。
 *
 * 用户需要在 Google Cloud 建服务账号、下载 JSON 密钥，并把服务账号邮箱
 * 加到 GA4 媒体资源的「查看者」。这里只做 JWT 换 token + 读报表。
 */
import { createSign } from 'node:crypto'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function parseServiceAccount(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('服务账号 JSON 解析失败，请粘贴完整的 JSON 文件内容')
  }
  if (typeof parsed.client_email !== 'string' || typeof parsed.private_key !== 'string') {
    throw new Error('服务账号 JSON 缺少 client_email 或 private_key')
  }
  return {
    clientEmail: parsed.client_email,
    privateKey: parsed.private_key.replace(/\\n/g, '\n'),
    projectId: String(parsed.project_id ?? ''),
  }
}

export async function accessToken(account) {
  const now = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = base64url(JSON.stringify({
    iss: account.clientEmail,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }))
  const signer = createSign('RSA-SHA256')
  signer.update(`${header}.${payload}`)
  const signature = signer.sign(account.privateKey).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const assertion = `${header}.${payload}.${signature}`

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`GA4 授权失败（HTTP ${response.status}）：${text.slice(0, 300)}`)
  const data = JSON.parse(text)
  if (typeof data.access_token !== 'string') throw new Error('GA4 授权响应里没有 access_token')
  return data.access_token
}

export async function runReport(account, propertyId, days = 28) {
  const token = await accessToken(account)
  const startDate = `${days}daysAgo`
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [{ startDate, endDate: 'today' }],
      dimensions: [{ name: 'sessionDefaultChannelGroup' }],
      metrics: [
        { name: 'sessions' },
        { name: 'totalUsers' },
        { name: 'ecommercePurchases' },
        { name: 'totalRevenue' },
      ],
      limit: 20,
    }),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`GA4 报表失败（HTTP ${response.status}）：${text.slice(0, 400)}`)
  }
  const data = JSON.parse(text)
  const rows = (data.rows ?? []).map((row) => {
    const dimensions = row.dimensionValues ?? []
    const metrics = row.metricValues ?? []
    return {
      channel: String(dimensions[0]?.value ?? '(other)'),
      sessions: Number(metrics[0]?.value ?? 0),
      users: Number(metrics[1]?.value ?? 0),
      purchases: Number(metrics[2]?.value ?? 0),
      revenue: Number(metrics[3]?.value ?? 0),
    }
  })
  const totals = rows.reduce((sum, row) => ({
    sessions: sum.sessions + row.sessions,
    users: sum.users + row.users,
    purchases: sum.purchases + row.purchases,
    revenue: sum.revenue + row.revenue,
  }), { sessions: 0, users: 0, purchases: 0, revenue: 0 })
  return {
    propertyId,
    days,
    rows: rows.sort((left, right) => right.sessions - left.sessions),
    totals,
    conversionRate: totals.sessions === 0 ? 0 : Number(((totals.purchases / totals.sessions) * 100).toFixed(2)),
    generatedAt: new Date().toISOString(),
  }
}
