/** Shopify 库存写入：location、variant → inventoryItem、adjustQuantities。 */
export async function defaultLocation(client) {
  const data = await client.graphql('query { locations(first: 5) { nodes { id name } } }')
  const nodes = data.locations?.nodes ?? []
  return nodes[0] ?? null
}

const VARIANT_BY_SKU = `query VariantBySku($query: String!) {
  productVariants(first: 1, query: $query) {
    nodes { id sku inventoryQuantity inventoryItem { id } }
  }
}`

export async function variantForSku(client, sku) {
  const data = await client.graphql(VARIANT_BY_SKU, { query: `sku:${JSON.stringify(sku)}` })
  return data.productVariants?.nodes?.[0] ?? null
}

export async function variantIndex(client, skus) {
  const map = new Map()
  for (const sku of skus) {
    if (map.has(sku)) continue
    try {
      const variant = await variantForSku(client, sku)
      if (variant !== null) map.set(sku, variant)
    } catch {
      /* 单个失败不影响其它 */
    }
  }
  return map
}

const ADJUST = `mutation Adjust($input: InventoryAdjustQuantitiesInput!, $key: String!) {
  inventoryAdjustQuantities(input: $input) @idempotent(key: $key) {
    inventoryAdjustmentGroup { createdAt reason changes { name delta quantityAfterChange } }
    userErrors { field message }
  }
}`

export async function adjustQuantities(client, { locationId, changes, reason = 'correction', key = '' }) {
  const data = await client.graphql(ADJUST, {
    key: key === '' ? `adj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : key,
    input: {
      name: 'available',
      reason,
      changes: changes.map((change) => ({
        delta: Number(change.delta),
        inventoryItemId: change.inventoryItemId,
        locationId,
        changeFromQuantity: Number(change.from ?? 0),
      })),
    },
  })
  const payload = data.inventoryAdjustQuantities
  const errors = payload?.userErrors ?? []
  if (errors.length > 0) {
    throw new Error(errors.map((item) => `${(item.field ?? []).join('.')} ${item.message}`).join(' | '))
  }
  return payload?.inventoryAdjustmentGroup ?? null
}
