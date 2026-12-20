# Shopify 独立站运营插件（DSH）

把 Shopify 店铺的日常运营搬进 DeepSeek Harness：商品、订单、物流、库存、售后、SEO/GEO、日报、对账，以及一套轻量 ERP（供应商、采购单、收货、成本、流水、盘点、毛利、周转）。

数据默认保存在本机目录，商品以 Markdown 为母版；发布时按字段差异写回 Shopify。

## 环境要求

- DSH `^0.3.0-rc.3`（0.3.0-rc.3 及以上、0.4.0 以下）
- Shopify 店铺，能在后台创建自定义应用（Developer Dashboard App）

## 从 GitHub 安装

在装好 DSH 的机器上执行：

```bash
dsh plugin --profile desktop add github:lemonchenjr/dsh-shopify-connector#v0.44.0
```

安装后在 DSH 的「插件」页确认 `shopify-connector` 已启用，必要时从托盘退出 DSH 再重新打开。

也可以启用实验性的「Custom plugin indexes」后，在 Discover → Add index source 添加插件索引：

```
https://cdn.jsdelivr.net/gh/lemonchenjr/dsh-shopify-connector@44a7194/market/index.json
```

> 建议安装时锁定 release tag 或完整 commit SHA。

## 安装

### 方式一：插件包

```bash
# 在 DSH 里安装本地包
plugin_manager install_bundle target=file:/path/to/shopify-connector-<version>.zip
```

或者把 zip 解压到插件目录，在 DSH 的插件管理里启用 `shopify-connector`。

### 方式二：开发链接

```bash
plugin_manager set_plugin target=link:/path/to/shopify-connector enabled=true
```

## 首次配置（三步）

打开 **设置 → Shopify**，按向导操作。

### 第 1 步：创建 Shopify 自定义应用

1. Shopify 后台 → 设置 → 应用和销售渠道 → 开发应用 → 创建应用
2. 在 Admin API 权限里勾选下表的 scope
3. 安装到店铺，复制 **Client ID** 与 **Client Secret**
4. 回到插件填入 `your-store.myshopify.com`、Client ID、Secret，点「保存并测试连接」

应用与店铺必须在同一个 Shopify 组织，否则会报 `shop_not_permitted`。

### 第 2 步：初始化数据目录

默认目录：`~/.dsh/shopify-connector-data`

- 可用环境变量 `DSH_SHOPIFY_DATA_ROOT` 覆盖
- 也可以在控制台「店铺 → 工作区」里改数据根目录
- 点「初始化工作区」创建商品/订单/成本/备份/报告等目录和成本模板

### 第 3 步：确认权限

向导会列出已授予与缺失的权限；缺的补勾后重新安装应用。

## 需要的权限

| 功能 | scope |
|---|---|
| 商品同步、描述、图片、SEO 元字段 | `write_products` |
| 图片/视频上传 | `write_files` |
| 订单、对账、日报 | `read_orders` |
| 物流与运单 | `read_fulfillments` |
| 库存读取 | `read_inventory` |
| 库存写入 | `write_inventory` |
| 读取仓库位置 | `read_locations` |
| 主题备份 / 发布 | `write_themes` |

只勾需要的能力即可；缺权限时对应页会提示，不会影响其他功能。

## 数据在哪

```
<数据目录>/
├── products/          商品母版（product.md + images/ + video.json）
├── orders/            订单数据集与导出
├── costs/             成本表（SKU 成本、运费）
├── purchases/         供应商、采购单、收货
├── inventory/         流水、盘点
├── reconciliations/   对账记录
├── theme/backups/     主题备份
├── seo/               审计报告
└── .shopify-plugin/   设置、同步状态、日志
```

换电脑：把整个数据目录拷过去，重装插件后初始化工作区，再重新填一次凭据。

## 功能地图

| 页签 | 内容 |
|---|---|
| 概览 | 店铺状态、近期同步、快捷入口 |
| 商品 | 本地目录、字段编辑、图片/视频、差异与历史、批量发布 |
| 订单 | 拉取订单、筛选、导出 Excel |
| 物流 | 发货状态、运单号、缺单号提醒 |
| 库存 | 补货建议、采购单、收货、流水、盘点、周转、对账 |
| 售后 | 退款/退货/拒付汇总与导出 |
| 模板 | 主题备份、对比、发布 |
| SEO/GEO | 只读审计与报告 |
| 日报 | 每日经营数据与推送 |
| 对账 | 订单、库存、成本核对与毛利 |
| 店铺 | 多店切换、工作区、备份、GA4、任务中心 |

## 已知限制

- 商品分类目录**不会**自动同步成 Shopify collection
- 库存写入只作用于默认 location
- 删除商品默认只删本地（移到 `.trash/`），勾选「同时删线上」才会调用 Shopify 删除，且不可恢复
- 视频外链仅支持 YouTube / Vimeo；上传视频受 Shopify 文件大小限制
- 商品描述从线上**不会**回拉到本地草稿（目前只拉标题、状态、厂商、标签、SEO）
- 单个 workspace 对应一个店铺；多店需要多个数据目录


## Windows 安装包

如果不想手动放文件，可以用安装包：

**`ShopifyConsoleSetup-<version>.exe`**

1. 先安装并启动一次 DeepSeek Harness
2. 双击安装包 → 下一步
3. 安装完成后，**从托盘退出 DSH 再重新打开**（不要强杀进程）
4. 左侧栏出现「Shopify 控制台」

安装包做的事：

- 复制插件到 `%USERPROFILE%\.dsh\plugins\shopify-connector`
- 写入 DSH profile 的 `bundles` 与依赖链接
- 建立 `node_modules` 目录联接
- 更新 profile 依赖锁

卸载：控制面板 → 应用和功能 →「Shopify 控制台（DSH 插件）」→ 卸载。
卸载只从 DSH profile 移除插件，**不会删除你的商品、订单与数据目录**。

注意：

- 安装包未签名，Windows 可能提示 SmartScreen，选择「更多信息 → 仍要运行」
- 需要 Windows 10/11 x64
- 安装包不能脱离 DeepSeek Harness 单独运行
- 安装脚本会自动查找 DSH 位置：运行中的进程 → 常见安装目录 → 卸载注册表 → 开始菜单快捷方式；找不到时会提示手动启动

## 开发

```bash
node --check index.js
node scripts/package.mjs      # 生成 dist/shopify-connector-<version>.zip
```

零第三方依赖；xlsx 与 zip 为内置实现。

## 许可

MIT
