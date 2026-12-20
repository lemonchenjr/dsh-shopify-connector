# 轻量 ERP：范围与阶段一详细设计

| 项 | 内容 |
|---|---|
| 版本 | v1.0 |
| 日期 | 2026-12-05 |
| 状态 | 待评审（不改代码） |
| 对应插件版本 | 0.32.0 |
| 目标读者 | 产品 / 开发 / 店铺运营 |

---

## 1. 目标

把现有 Shopify 运营插件从「商品同步 + 看板」升级为**独立站可用的轻量 ERP**：以本地为经营账，Shopify 为销售与库存执行账，覆盖「商品 → 采购 → 入库 → 库存 → 成本 → 订单 → 售后 → 对账」的闭环。

阶段一（本文档范围）只解决**库存与采购**，不碰财务总账、税务、多平台。

**成功标准（一句话）**：能开采购单、能到货入库、线上库存随之增加、成本按批次加权、账面与 Shopify 每日对得上。

---

## 2. 范围

### 2.1 本阶段做

| 模块 | 内容 |
|---|---|
| 供应商 | 增删改查、默认交期、币种、备注 |
| 采购单 | 创建、编辑、下单、分批到货、关闭/取消 |
| 到货入库 | 按行收货，写 Shopify 库存，生成批次成本 |
| 库存调整 | 手工加减、原因码、备注 |
| 盘点 | 生成盘点表、录入实盘、差异调整 |
| 成本 | 批次成本 + 移动加权平均；运费/关税分摊到批次 |
| 库存流水 | 所有库存变动的本地台账，可追溯到单据 |
| 对账 | 每日比对本地账面与 Shopify available，输出差异清单 |

### 2.2 本阶段不做

| 不做 | 原因 |
|---|---|
| 财务总账、发票、税务申报 | 合规责任重，建议接专业财务软件 |
| 多仓调拨、多 location 分配策略 | 阶段二再做；阶段一只用默认 location |
| 审批流、多人权限 | 单用户本地应用，引入成本高于收益 |
| 生产制造（BOM/MRP） | 独立站不涉及 |
| 多平台（Amazon/TikTok） | 每家 API 差异大，等于重做插件 |
| 自动补货下单 | 阶段一只给建议，人工确认 |

---

## 3. 设计原则

1. **单一事实来源分层**：商品主数据以本地文件为准；库存数量以 Shopify 为准；采购、成本、流水以本地账本为准。
2. **写入必须有单据**：任何库存变化都要关联一张单据（采购入库、盘点、手工调整），不允许“裸改数字”。
3. **先记录后执行**：本地先写流水（pending），再调用 Shopify；成功后标记 confirmed，失败保留可重试。
4. **幂等**：每笔操作有 `operationId`，重试不会重复加库存。
5. **差异可见，不自动覆盖**：对账只报告差异，修正必须人工确认。

---

## 4. 总体架构

### 4.1 双账模型

```
Shopify（执行账）                     本地（经营账）
├─ 商品 / 变体                        ├─ 供应商、采购单
├─ 库存数量（available）  ← 写入 ────  ├─ 到货入库单
├─ 订单 / 退款                       ├─ 库存流水 ledger
└─ locations                        ├─ 成本批次 / 加权价
                                     └─ 对账快照
```

- 销售扣减、超卖控制由 Shopify 负责
- 采购、入库、成本、盘点由本地负责
- 每日对账，差异只报告

### 4.2 数据存储

阶段一继续用**文件 + JSON**，不引入数据库：

```
<dataRoot>/
├─ purchases/
│  ├─ suppliers.json                 供应商
│  ├─ po/PO-2026-0001.json           采购单
│  └─ receipts/RCPT-2026-0001.json   到货单
├─ inventory/
│  ├─ safety-stock.csv               已有
│  ├─ ledger.jsonl                   库存流水（追加写）
│  ├─ cost-layers.json               成本批次
│  └─ stocktakes/ST-2026-12-05.json  盘点单
├─ reconciliations/2026-12-05.json   对账快照
└─ .shopify-plugin/history/          已有
```

理由：几百 SKU 规模文件足够；追加写 `ledger.jsonl` 便于审计；未来需要查询性能时再加 SQLite 索引（可重建）。

### 4.3 代码分层

| 层 | 职责 | 文件（新增） |
|---|---|---|
| 领域逻辑 | 采购单状态机、成本计算、对账 | `lib/erp/purchase.js`、`lib/erp/cost.js`、`lib/erp/reconcile.js` |
| 存储 | 读写 JSON、追加 ledger | `lib/erp/store.js` |
| Shopify 写入 | 库存调整、location 查询 | `lib/erp/inventory-api.js` |
| 路由 | REST 接口 | `index.js`（新增路由段） |
| 界面 | 库存页子页签、采购详情 | `client.js` |

---

## 5. 阶段一功能范围（细化）

### 5.1 供应商

- 字段：名称、联系人、邮箱、币种、默认交期（天）、备注
- 列表可搜索，删除前检查是否被采购单引用

### 5.2 采购单

- 行项目：SKU（关联本地商品/变体）、数量、单价、币种
- 头信息：供应商、下单日期、预计到货、运费、关税、备注
- 状态机见第 7 节
- 支持分批到货：每行记录 `ordered / received / pending`

### 5.3 到货入库

1. 选择采购单 → 录入本次到货数量（可部分）
2. 系统计算本次成本 = 单价 × 数量 + 分摊运费/关税
3. 写入本地：`receipts/*.json` + `ledger.jsonl`（pending）
4. 调用 Shopify `inventoryAdjustQuantities`（reason: `received`）
5. 成功后标记 confirmed，更新采购单行 `received`，生成成本批次

### 5.4 库存调整与盘点

- 手工调整：选择 SKU、数量（±）、原因码（损坏/赠品/更正/其他）、备注
- 盘点：按分类或全部生成盘点表 → 录入实盘 → 生成差异 → 确认后逐 SKU 调整
- 两者都走“先本地流水、再 Shopify、再确认”的流程

### 5.5 成本

- 成本批次：每次入库形成一批（数量、单价、运费分摊、到岸单价、时间、供应商）
- 移动加权：`当前成本 = Σ(批次剩余数量 × 到岸单价) / Σ(批次剩余数量)`
- 出库（盘点减少、手工减少）按当前加权价扣减批次
- 对账/毛利报表使用加权成本，替换现有 `sku-costs.csv` 的单一单价（保留 CSV 作为初始值）

### 5.6 库存流水

- 每条：时间、SKU、变动数量、原因、单据号、操作前后数量、Shopify 返回值、状态
- 支持按 SKU、单据、时间筛选
- ledger 只追加，不修改；更正通过反向流水

### 5.7 对账

- 每日定时（默认 02:00）对比：
  - 本地账面：Σ ledger 变动
  - Shopify：`inventoryQuantity`（available）
- 输出：一致 / 本地多 / 本地少；差异超过阈值（默认 1）标红
- 差异不自动修正，提供「生成调整单」入口

---

## 6. 数据模型

### 6.1 Supplier

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | `SUP-0001` |
| name | string | 供应商名称 |
| contact | string | 联系人 |
| email | string | 邮箱 |
| currency | string | 默认币种 |
| leadDays | number | 默认交期 |
| note | string | 备注 |
| createdAt | string | ISO 时间 |

### 6.2 PurchaseOrder

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | `PO-2026-0001` |
| supplierId | string | 供应商 |
| status | enum | draft / ordered / partial / received / closed / cancelled |
| currency | string | 币种 |
| orderedAt | string | 下单时间 |
| expectedAt | string | 预计到货 |
| shipping | number | 运费 |
| duty | number | 关税 |
| note | string | 备注 |
| lines | array | 见下 |

`lines[]`：`{ sku, variantId, title, qty, received, price }`

### 6.3 Receipt

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | `RCPT-2026-0001` |
| poId | string | 采购单 |
| receivedAt | string | 到货时间 |
| lines | array | `{ sku, qty, unitCost, landedUnitCost }` |
| shippingShare | number | 本次分摊运费 |
| dutyShare | number | 本次分摊关税 |
| operationId | string | 幂等键 |
| status | enum | pending / confirmed / failed |

### 6.4 LedgerEntry（ledger.jsonl 一行）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | `LED-000123` |
| at | string | ISO 时间 |
| sku | string | SKU |
| delta | number | 变动数量（±） |
| reason | enum | received / adjust / stocktake / return / correction |
| docType | enum | po / receipt / stocktake / manual |
| docId | string | 单据号 |
| before | number | 本地账面变动前 |
| after | number | 变动后 |
| shopify | object | `{ ok, error, at }` |
| operationId | string | 幂等键 |
| status | enum | pending / confirmed / failed |

### 6.5 CostLayer

| 字段 | 类型 | 说明 |
|---|---|---|
| sku | string | SKU |
| batch | string | 批次号（= receipt id） |
| qty | number | 剩余数量 |
| unitCost | number | 采购单价 |
| landedUnitCost | number | 到岸单价（含分摊） |
| receivedAt | string | 入库时间 |

### 6.6 ReconcileSnapshot

| 字段 | 类型 | 说明 |
|---|---|---|
| date | string | 日期 |
| at | string | 生成时间 |
| items | array | `{ sku, local, shopify, diff, status }` |
| summary | object | `{ total, ok, localHigh, localLow }` |

---

## 7. 状态机

### 采购单

```
draft ──下单──> ordered ──部分到货──> partial ──全部到货──> received ──关闭──> closed
  │                │                     │
  └──取消──> cancelled <──取消───────────┘
```

- `draft` 可编辑；`ordered` 之后只能改备注
- `partial / received` 由到货自动推进
- `cancelled` 只能从 draft / ordered 进入

### 到货单

```
pending ──Shopify 成功──> confirmed
   └──── Shopify 失败 ──> failed（可重试）
```

### 流水

`pending → confirmed` 或 `pending → failed`，失败的流水保留，重试时复用 `operationId`。

---

## 8. 关键流程

### 8.1 采购入库（核心）

```
选采购单 → 录入到货数量
  → 生成 Receipt（pending）+ Ledger（pending）
  → 计算分摊与到岸单价
  → 调用 inventoryAdjustQuantities
      成功：Receipt confirmed、Ledger confirmed、CostLayer 写入、PO 行 received 累加
      失败：保持 pending，界面可重试；不重复扣加
  → 刷新库存与采购单状态
```

### 8.2 盘点

```
生成盘点表（含账面数量）
  → 录入实盘
  → 计算差异
  → 确认：逐 SKU 生成 adjust 流水并调用 Shopify
  → 生成盘点报告（差异汇总）
```

### 8.3 日对账

```
02:00 触发
  → 读本地账面（ledger 汇总）
  → 读 Shopify inventoryQuantity
  → 逐 SKU 比较
  → 写 reconciliations/<date>.json
  → 有差异则推送日报渠道（复用现有 pushMessage）
```

---

## 9. 接口设计

### 9.1 REST（Host）

| 方法 | 路径 | 作用 |
|---|---|---|
| GET/POST | `/erp/suppliers` | 供应商列表 / 保存 |
| GET | `/erp/suppliers/:id` | 供应商详情 |
| GET/POST | `/erp/purchases` | 采购单列表 / 新建或更新 |
| POST | `/erp/purchases/:id/order` | 下单 |
| POST | `/erp/purchases/:id/cancel` | 取消 |
| POST | `/erp/purchases/:id/receive` | 到货入库 |
| GET | `/erp/receipts` | 到货记录 |
| POST | `/erp/receipts/:id/retry` | 重试失败入库 |
| GET | `/erp/ledger` | 流水查询（sku / docId / 时间） |
| POST | `/erp/adjust` | 手工调整 |
| POST | `/erp/stocktake` | 生成盘点表 |
| POST | `/erp/stocktake/:id/confirm` | 提交盘点差异 |
| GET | `/erp/cost` | 当前加权成本 |
| GET | `/erp/reconcile` | 最近一次对账 |
| POST | `/erp/reconcile/run` | 立即对账 |

约定：写操作统一 `POST`，响应 `{ ok, data | error: { code, message } }`；危险操作需 `confirm: true`。

### 9.2 Shopify GraphQL

```graphql
# 读取默认 location
query { locations(first: 1) { nodes { id name } } }

# 库存调整
mutation Adjust($input: InventoryAdjustQuantitiesInput!) {
  inventoryAdjustQuantities(input: $input) {
    inventoryAdjustmentGroup { createdAt reason changes { name delta quantityAfterChange } }
    userErrors { field message }
  }
}

# 变体到 inventoryItem
query { productVariants(first: 100, query: "sku:XXX") { nodes { id sku inventoryItem { id unitCost { amount } } } } }
```

`changes[]`：`{ delta, inventoryItemId, locationId }`；`name: "available"`；`reason` 取 `received` / `correction` / `damaged` 等。

---

## 10. 页面设计

不做新页签，避免页签膨胀；在「库存」页内加子页签：

```
库存页
├─ 补货（现有）
├─ 采购（新）：采购单列表 + 新建/详情
├─ 到货（新）：待入库、历史
├─ 流水（新）：可筛选的库存变动
├─ 盘点（新）：生成与录入
└─ 低库存推送（现有）
```

采购单详情页（抽屉或全屏）：

```
头部：PO-2026-0001 · 供应商 · 状态 · [下单] [到货入库] [导出]
明细：SKU / 数量 / 已到 / 单价 / 金额
汇总：货款 / 运费 / 关税 / 合计
到货区：本次数量 + 分摊比例 + 预计到岸单价
```

成本页并入「对账」页签：加权成本、库存金额、周转天数。

---

## 11. 权限与安全

- 单用户本地应用，不引入角色；危险操作二次确认
- 新增 scopes：`write_inventory`、`read_locations`（见附录 A），需要在 Shopify App 里补勾
- 库存写入前做“预演”（dry-run）展示将变化的数量
- 所有写入记 `ledger` + `store.log`，可追溯
- 失败重试有上限（3 次），超过标记 failed 并告警

---

## 12. 错误处理与幂等

| 场景 | 处理 |
|---|---|
| Shopify 429 / 5xx | 退避重试，沿用现有 client 重试策略 |
| userErrors | 不重试，标记 failed，展示字段错误 |
| 网络中断 | 保持 pending，可手动重试 |
| 重复提交 | `operationId` 去重，已 confirmed 的直接返回结果 |
| 部分行成功 | 逐行状态，整体标记 partial |
| 并发修改采购单 | 保存时比对 `updatedAt`，冲突提示 |

---

## 13. 工期与任务拆解

按单人开发估算，阶段一约 **4 周（20 个工作日）**。

| # | 任务 | 产出 | 预估 |
|---|---|---|---|
| 1 | 存储层与模型 | `lib/erp/store.js`、JSON 读写 | 2 天 |
| 2 | 供应商 CRUD | 接口 + 界面 | 1 天 |
| 3 | 采购单 CRUD 与状态机 | 接口 + 界面 | 3 天 |
| 4 | 到货入库（含幂等） | 接口 + Shopify 写入 | 4 天 |
| 5 | 成本批次与加权 | `lib/erp/cost.js` | 3 天 |
| 6 | 库存流水与查询 | ledger + 界面 | 2 天 |
| 7 | 手工调整 | 接口 + 界面 | 1 天 |
| 8 | 盘点 | 生成/录入/确认 | 3 天 |
| 9 | 日对账与推送 | 定时 + 报告 | 2 天 |
| 10 | 库存页子页签整合 | 界面 | 2 天 |
| 11 | 联调、异常与文档 | 测试 + 交接文档 | 2 天 |

**里程碑**

- M1（第 1 周末）：供应商 + 采购单可建可存
- M2（第 2 周末）：到货入库能写 Shopify，流水可查
- M3（第 3 周末）：成本加权 + 调整 + 盘点
- M4（第 4 周末）：对账 + 页面整合 + 文档

---

## 14. 验收标准

| 编号 | 验收项 | 通过条件 |
|---|---|---|
| A1 | 采购单 | 能创建、下单、分批到货、自动流转状态 |
| A2 | 入库 | 到货后 Shopify 库存增加，数量与单据一致 |
| A3 | 幂等 | 同一到货单重复提交，库存只加一次 |
| A4 | 成本 | 两次不同单价入库后，加权成本等于按剩余批次计算值 |
| A5 | 流水 | 每笔库存变化都能查到单据与 Shopify 返回 |
| A6 | 盘点 | 实盘与账面差异可生成调整并写回 Shopify |
| A7 | 对账 | 正常情况差异为 0；人为改线上后能报出差异 |
| A8 | 失败恢复 | 断开凭据后入库标记 failed，恢复后重试成功 |
| A9 | 只读兼容 | 未开启库存写入时，原有页面与同步不受影响 |

---

## 15. 风险与备选

| 风险 | 影响 | 应对 |
|---|---|---|
| 缺 `write_inventory` 权限 | 无法写库存 | 上线前在 App 补勾并重新安装；无权限时功能降级为只读 |
| 与其它 App 同时改库存 | 账面与线上不一致 | 日对账 + 差异告警，不自动覆盖 |
| 成本口径不统一 | 毛利失真 | 阶段一明确“到岸成本”，历史数据用 CSV 初始值 |
| 文件并发写 | 数据损坏 | 单用户场景；写前备份、临时文件 + rename |
| 采购单无 Shopify 对应 | 只能在本地查看 | 明确为本地账，导出 Excel |

**备选方案**：若后续 SKU 上千或需要多人协作，把 `lib/erp/store.js` 换成 SQLite，接口与界面不变。

---

## 16. 与现有版本衔接

| 现有能力 | 阶段一变化 |
|---|---|
| 商品同步（草稿/差异/发布） | 不变；采购行直接引用本地 SKU |
| 库存页（补货/安全库存/低库存推送） | 新增子页签；低库存推送改为基于本地账面 |
| 对账页（SKU 毛利） | 成本改用加权成本，兼容旧 CSV |
| 日报 | 增加“今日入库 / 差异”字段 |
| 数据快照 | 备份范围增加 `purchases/`、`inventory/` |
| 多店 | 阶段一单店；采购数据按数据根目录区分 |

---

## 附录 A：新增 scopes

| Scope | 用途 |
|---|---|
| `write_inventory` | 调整库存数量 |
| `read_locations` | 读取默认 location |
| `read_inventory` | 读取库存与成本 |

需要在 Shopify Dev Dashboard 的 App 里补勾，并重新安装到店铺。

## 附录 B：数据目录

```
purchases/suppliers.json
purchases/po/PO-2026-0001.json
purchases/receipts/RCPT-2026-0001.json
inventory/ledger.jsonl
inventory/cost-layers.json
inventory/stocktakes/ST-2026-12-05.json
reconciliations/2026-12-05.json
```

## 附录 C：术语

| 术语 | 含义 |
|---|---|
| 执行账 | Shopify 里的库存数量，销售会实时扣减 |
| 经营账 | 本地记录的采购、成本、流水 |
| 到岸成本 | 采购单价 + 分摊运费 + 分摊关税 |
| 幂等键 | 同一操作的唯一 ID，防止重复写入 |
