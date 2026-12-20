/** 新建商品时使用的 Markdown 模板。 */
export const DEFAULT_PRODUCT_TEMPLATE = `# 新商品标题（英文）

> 填写说明：只改冒号后面的内容；\`##\` 标题和字段名不要删；图片放到 \`images/\`。

## 基本信息
- Handle: new-product-handle
- 分类: uncategorized
- 状态: draft
- 产品类型: 
- 厂商: 
- 标签: 
- 去留: 待定

## 标题与 SEO
- 英文标题: 
- SEO 标题: 
- SEO 描述: 

## 卖点（英文，5 条以内）
- 卖点 1: 
- 卖点 2: 
- 卖点 3: 

## 规格
- 功率: 
- 重量: 

## 变体
| 变体 | 价格 | 划线价 | SKU | 库存 |
|---|---|---|---|---|
| Default | 0.00 | | | 0 |

## 长描述（英文）
（写在这里，可多段）
`
