/**
 * shopify-connector —— 浏览器半边。
 *
 * 两个落点：
 *   1. 侧栏「Shopify 控制台」主面板：概览 + 商品同步（日常操作）
 *   2. 设置 → Shopify：只放连接配置（域名、Client ID/Secret）
 *
 * 只发同源请求到 /api/shopify/*；Client Secret 不经过浏览器（保存时提交一次）。
 */
window.__ModuleLoader__.load({
  id: 'shopify-connector',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'shopify-connector'
    const PANEL_ID = 'shopify'

    const zh = {
      title: 'Shopify 控制台',
      subtitle: '商品同步 · 订单 · 物流 · 主题 · SEO/GEO',
      settingsTitle: 'Shopify 连接',
      console: '打开控制台',
      openConsoleHint: '日常操作请打开左侧「Shopify 控制台」',
      backToSettings: '连接配置在 设置 → Shopify',
      overview: '概览',
      products: '商品',
      orders: '订单',
      shipping: '物流',
      shipped: '已发货',
      pendingShip: '待发货',
      missingTracking: '缺单号',
      searchShipping: '搜索订单号 / 单号 / 承运商',
      refreshData: '刷新数据',
      trackOpen: '打开追踪',
      copy: '复制',
      copied: '已复制',
      noShipments: '还没有发货记录。订单发货后，这里会出现承运商与单号。',
      carrier: '承运商',
      trackingNo: '运单号',
      destination: '目的地',
      itemsCount: '件数',
      shippedAt: '发货时间',
      shippingNote: '数据来自 Shopify 履约信息；第三方轨迹（17TRACK / 快递100）尚未接入。',
      allStatus: '全部状态',
      order: '订单号',
      themes: '模板',
      theme: '主题',
      backupNow: '立即备份',
      backingUp: '备份中（约 25 秒）…',
      backupDone: '备份完成：{files} 个文件，{kb} KB',
      backupList: '备份记录',
      compareTheme: '对比线上',
      publishChanged: '发布变更',
      publishAll: '发布全部',
      publishConfirm: '再点一次确认发布',
      publishing: '发布中…',
      publishDone: '发布完成：写入 {ok}，失败 {failed}，跳过 {skipped}',
      writeDisabled: '主题写入未开启。到 设置 → Shopify 勾选「允许写主题」后再发布。',
      allowThemeWrite: '允许写主题（高危）',
      allowThemeWriteHint: '开启后才会出现发布按钮；每次发布前仍会自动备份现网。',
      noBackups: '还没有备份。点「立即备份」生成第一份。',
      themeNote: '默认只备份代码与配置（layout/sections/snippets/templates/config/locales + 文本 assets）；图片字体体积大，需要时再勾选。',
      includeBinaries: '包含图片/字体（慢）',
      protectNote: 'config/settings_data.json 默认跳过，其余文件按备份内容覆盖；「发布全部」会覆盖备份里的每个文件。',
      diffTitle: '与线上差异',
      diffEmpty: '没有差异',
      noWriteLock: '未开启写入',
      safetyBackup: '发布前自动备份：{file}',
      seo: 'SEO',
      seoAudit: '运行后台审计',
      auditing: '审计中…',
      seoScore: '评分',
      seoPages: '页面',
      seoErrors: '错误',
      seoWarns: '警告',
      seoIssues: '问题清单',
      seoEmpty: '还没有审计记录。点「运行后台审计」生成第一份。',
      seoReport: '报告文件',
      seoNote: '审计只读站点前台（sitemap + 页面 HTML），不会修改任何内容。',
      seoLevelError: '错误',
      seoLevelWarn: '警告',
      seoLevelInfo: '建议',
      daily: '日报',
      metricOrders: '昨日单量',
      metricGmv: 'GMV',
      metricStock: '缺货 SKU',
      metricReturns: '待处理退款',
      reportText: '推送内容预览',
      reportRefresh: '刷新指标',
      reportSend: '立即推送',
      sending: '推送中…',
      channel: '推送渠道',
      channelDingtalk: '钉钉群机器人',
      channelWecom: '企业微信群机器人',
      channelServerchan: 'Server酱（微信）',
      channelPushplus: 'PushPlus（微信）',
      channelWebhook: '自定义 Webhook',
      pushTarget: '地址 / Key',
      pushTargetHint: '钉钉/企业微信填 webhook 地址或 access_token；Server酱填 SendKey；PushPlus 填 token',
      pushSecret: '加签密钥（钉钉可选）',
      reportTime: '每天推送时间',
      reportEnabled: '启用每日推送',
      saveReport: '保存设置',
      reportSaved: '设置已保存',
      reportSent: '推送成功',
      reportNote: '定时器每分钟检查一次；DSH 若在推送时间之后才启动，会在启动后补发当天日报。',
      reportNeedTarget: '还没有配置推送地址',
      reportLast: '上次推送',
      seoGeo: 'SEO/GEO',
      subSeo: 'SEO 审计',
      subGeo: 'GEO 审计',
      reconcile: '对账',
      reconRange7: '最近 7 天',
      reconRange30: '最近 30 天',
      reconLastWeek: '上周',
      reconRate: '手续费费率 %',
      reconFixed: '每单固定费',
      reconBuild: '生成对账表',
      reconSales: '销售额',
      reconRefund: '退款',
      reconProfit: '毛利',
      reconMargin: '毛利率',
      reconBuilding: '生成中…',
      reconEmpty: '还没有对账数据。选好区间与费率后点「生成对账表」。',
      reconDone: '完成：{orders} 单 · {skus} 个 SKU · 毛利 {profit}',
      reconCosts: '成本表：{costs} 个 SKU · 运费账单 {shipping} 单',
      reconMissingCosts: '缺成本 SKU：{count} 个',
      reconTemplate: '创建成本表模板',
      reconTemplateDone: '已创建：{file}',
      reconFile: '报告文件',
      manageStores: '管理店铺',
      addStore: '添加店铺',
      testConn: '测试',
      setDefault: '设为默认',
      removeStore: '移除',
      storeConfigured: '已配置',
      storeUnconfigured: '未配置令牌',
      storeNote: '每个店铺一条 Admin token，存在 DSH 凭据库；切换店铺只改变控制台读写的目标店铺。',
      storeDone: '已保存',
      alertTitle: '新订单提醒',
      alertNote: '按设定间隔检查新订单，发现就推送到上面的渠道；只推新订单，不重复推。',
      alertEnabled: '启用新订单提醒',
      alertInterval: '检查间隔',
      alertCheck: '立即检查',
      alertChecking: '检查中…',
      alertPushed: '已推送 {count} 单',
      alertNone: '没有新订单',
      alertLast: '上次提醒',
      alertLastCount: '推送',
      alertNoRecord: '还没有提醒记录。',
      alertSave: '保存提醒设置',
      board: '经营看板',
      scopeSingle: '单店',
      scopeCross: '跨店汇总',
      metricOrders: '昨日单量',
      metricGmv: 'GMV',
      metricOutOfStock: '缺货 SKU',
      metricReturns: '待处理退款',
      asOf: '数据截至',
      loading: '加载中…',
      store: '店铺',
      crossNote: '跨店汇总逐店实时取数，按币种分组求和；不同币种不直接相加。',
      geo: 'GEO',
      geoAudit: '运行后台审计',
      geoAuditing: '审计中…',
      geoScore: 'GEO 评分',
      geoBlocked: '被禁爬虫',
      geoNoSchema: '缺结构化数据',
      geoNoFaq: '缺 FAQ',
      geoCrawlers: 'AI 爬虫可达性',
      geoIssues: 'GEO 问题',
      geoEmpty: '还没有 GEO 审计记录。点「运行后台审计」生成第一份。',
      geoLlms: '生成 llms.txt',
      geoLlmsDone: '已生成：{products} 个商品 · {categories} 个集合',
      geoNote: 'GEO 没有行业标准，这里只度量「可被抓取、可被理解、可被引用」的工程事实；不改 robots.txt，也不改主题。',
      ordersCount: '订单数',
      orderItems: '明细行数',
      ordersSync: '最近同步',
      ordersFile: '导出文件',
      ordersRange: '时间范围',
      range7: '最近 7 天',
      range30: '最近 30 天',
      range60: '最近 60 天',
      rangeAll: '全量（60 天内）',
      maskPII: '导出时脱敏',
      exportOrders: '导出订单',
      exporting: '导出中…',
      ordersEmpty: '店铺还没有订单。有第一笔订单后，导出会自动带上。',
      ordersDone: '导出完成：{total} 单（新增 {added}，更新 {updated}）',
      ordersNote: 'Excel 是数据集的视图，重新导出会整表覆盖；不要把 Excel 当作编辑入口。',
      ordersScale: '订单数据由 Shopify 拉取后存本地 dataset.json，xlsx 从它生成。',
      connection: '连接',
      logs: '最近操作',
      adminDomain: '后台域名（myshopify 子域）',
      publicDomain: '前台域名',
      clientId: 'Client ID',
      clientSecret: 'Client Secret',
      saveAndTest: '保存并测试连接',
      testing: '测试中…',
      scan: '扫描校验',
      scanning: '扫描中…',
      preview: '生成预览',
      previewing: '读取线上数据…',
      apply: '执行同步',
      applying: '写入中，请勿关闭页面…',
      confirmApply: '再点一次确认写入',
      cancel: '取消',
      connected: '已连接',
      disconnected: '未连接',
      noCredential: '还没有配置 Client ID / Secret',
      productsUnit: '个商品',
      syncedUnit: '个已同步',
      lastSync: '上次同步',
      never: '从未',
      actionCreate: '新建',
      actionUpdate: '更新',
      actionAdopt: '认领',
      actionUnchanged: '无变化',
      actionInvalid: '校验失败',
      handle: 'Handle',
      action: '动作',
      variants: '变体',
      images: '图片',
      note: '说明',
      empty: '还没有预览。先点「扫描校验」，再点「生成预览」。',
      noLogs: '还没有操作记录。',
      applied: '完成：成功 {ok} 个，失败 {failed} 个，用时 {sec} 秒',
      scanDone: '扫描完成：{total} 个商品，{errors} 个错误，{warns} 个提醒',
      confirmHint: '写入会修改线上商品。首次请先「认领」，再改一个商品试同步。',
      todo: '待办',
      allGood: '没有待处理事项',
      needSetup: '还没有连接店铺，先去设置里填凭据',
      needScan: '还没有同步过商品，点「去同步」开始',
      goSync: '去同步',
      refresh: '刷新',
      scopes: '权限',
      scopesUnit: '项',
      ordersSoon: '订单 · 物流 · 主题 · SEO/GEO 在后续版本接入',
      sourceCredentials: '凭据库',
      sourceFile: '工作区 .shopify_app.json',
      sourceNone: '未配置',
      errorPrefix: '出错了：',
      scopeOk: '订单/物流权限已开通',
      scopeMissing: '订单/物流权限未开通',
      statConnect: '连接',
      statProducts: '商品',
      statScopes: '权限',
      statSync: '上次同步',
    }
    const en = {
      title: 'Shopify console',
      subtitle: 'Products · Orders · Logistics · Theme · SEO/GEO',
      settingsTitle: 'Shopify connection',
      console: 'Open console',
      openConsoleHint: 'Daily operations live in the Shopify console in the sidebar',
      backToSettings: 'Connection settings live in Settings → Shopify',
      overview: 'Overview',
      products: 'Products',
      orders: 'Orders',
      shipping: 'Logistics',
      shipped: 'Shipped',
      pendingShip: 'Not shipped',
      missingTracking: 'Missing tracking',
      searchShipping: 'Search order, tracking number or carrier',
      refreshData: 'Refresh',
      trackOpen: 'Track',
      copy: 'Copy',
      copied: 'Copied',
      noShipments: 'No shipments yet. Tracking details appear once an order ships.',
      carrier: 'Carrier',
      trackingNo: 'Tracking',
      destination: 'Destination',
      itemsCount: 'Items',
      shippedAt: 'Shipped at',
      shippingNote: 'Data comes from Shopify fulfillments; third-party tracking (17TRACK / Kuaidi100) is not connected yet.',
      allStatus: 'All statuses',
      order: 'Order',
      themes: 'Theme',
      theme: 'Theme',
      backupNow: 'Back up now',
      backingUp: 'Backing up (~25s)…',
      backupDone: 'Backup done: {files} files, {kb} KB',
      backupList: 'Backups',
      compareTheme: 'Compare with store',
      publishChanged: 'Publish changes',
      publishAll: 'Publish all',
      publishConfirm: 'Click again to confirm',
      publishing: 'Publishing…',
      publishDone: 'Published: {ok} written, {failed} failed, {skipped} skipped',
      writeDisabled: 'Theme writing is off. Enable “Allow theme writes” in Settings → Shopify.',
      allowThemeWrite: 'Allow theme writes (high risk)',
      allowThemeWriteHint: 'Enables the publish buttons; every publish still backs up the store first.',
      noBackups: 'No backups yet. Press Back up now to create the first one.',
      themeNote: 'By default only code and config are backed up (layout/sections/snippets/templates/config/locales plus text assets); images and fonts are opt-in.',
      includeBinaries: 'Include images/fonts (slow)',
      protectNote: 'config/settings_data.json is skipped by default; “Publish all” overwrites every file in the backup.',
      diffTitle: 'Diff with store',
      diffEmpty: 'No differences',
      noWriteLock: 'Writing is off',
      safetyBackup: 'Safety backup: {file}',
      seo: 'SEO',
      seoAudit: 'Run backend audit',
      auditing: 'Auditing…',
      seoScore: 'Score',
      seoPages: 'Pages',
      seoErrors: 'Errors',
      seoWarns: 'Warnings',
      seoIssues: 'Issues',
      seoEmpty: 'No audit yet. Run a backend audit to create the first report.',
      seoReport: 'Report file',
      seoNote: 'The audit only reads the storefront (sitemap and page HTML); it changes nothing.',
      seoLevelError: 'Error',
      seoLevelWarn: 'Warning',
      seoLevelInfo: 'Suggestion',
      daily: 'Daily report',
      metricOrders: 'Orders (yesterday)',
      metricGmv: 'GMV',
      metricStock: 'Out of stock',
      metricReturns: 'Pending refunds',
      reportText: 'Message preview',
      reportRefresh: 'Refresh metrics',
      reportSend: 'Send now',
      sending: 'Sending…',
      channel: 'Channel',
      channelDingtalk: 'DingTalk robot',
      channelWecom: 'WeCom group robot',
      channelServerchan: 'ServerChan (WeChat)',
      channelPushplus: 'PushPlus (WeChat)',
      channelWebhook: 'Custom webhook',
      pushTarget: 'URL / key',
      pushTargetHint: 'Paste a webhook URL or token for the selected channel',
      pushSecret: 'Signing secret (DingTalk, optional)',
      reportTime: 'Daily send time',
      reportEnabled: 'Enable daily push',
      saveReport: 'Save settings',
      reportSaved: 'Settings saved',
      reportSent: 'Sent',
      reportNote: 'The scheduler checks every minute; if DSH starts after the send time it pushes the same day.',
      reportNeedTarget: 'No push target configured yet',
      reportLast: 'Last push',
      seoGeo: 'SEO/GEO',
      subSeo: 'SEO audit',
      subGeo: 'GEO audit',
      reconcile: 'Reconcile',
      reconRange7: 'Last 7 days',
      reconRange30: 'Last 30 days',
      reconLastWeek: 'Last week',
      reconRate: 'Fee rate %',
      reconFixed: 'Fixed fee',
      reconBuild: 'Build report',
      reconSales: 'Sales',
      reconRefund: 'Refunds',
      reconProfit: 'Gross profit',
      reconMargin: 'Margin',
      reconBuilding: 'Building…',
      reconEmpty: 'No reconciliation yet. Pick a range and fee rate, then build.',
      reconDone: 'Done: {orders} orders · {skus} SKUs · profit {profit}',
      reconCosts: 'Cost table: {costs} SKUs · shipping bills {shipping}',
      reconMissingCosts: 'Missing cost: {count} SKUs',
      reconTemplate: 'Create cost template',
      reconTemplateDone: 'Created: {file}',
      reconFile: 'Report file',
      manageStores: 'Manage stores',
      addStore: 'Add store',
      testConn: 'Test',
      setDefault: 'Set default',
      removeStore: 'Remove',
      storeConfigured: 'Configured',
      storeUnconfigured: 'No token',
      storeNote: 'Each store keeps its own Admin token in the DSH credential store; switching stores only changes which store the console talks to.',
      storeDone: 'Saved',
      alertTitle: 'New order alerts',
      alertNote: 'Checks for new orders on the interval below and pushes to the same channel. Only new orders, no repeats.',
      alertEnabled: 'Enable new order alerts',
      alertInterval: 'Check every',
      alertCheck: 'Check now',
      alertChecking: 'Checking…',
      alertPushed: 'Pushed {count} order(s)',
      alertNone: 'No new orders',
      alertLast: 'Last alert',
      alertLastCount: 'Pushed',
      alertNoRecord: 'No alerts yet.',
      alertSave: 'Save alert settings',
      board: 'Business board',
      scopeSingle: 'Single store',
      scopeCross: 'All stores',
      metricOrders: 'Orders yesterday',
      metricGmv: 'GMV',
      metricOutOfStock: 'Out of stock',
      metricReturns: 'Pending returns',
      asOf: 'As of',
      loading: 'Loading…',
      store: 'Store',
      crossNote: 'Cross-store numbers are fetched live per store and summed per currency; different currencies are not added together.',
      geo: 'GEO',
      geoAudit: 'Run backend audit',
      geoAuditing: 'Auditing…',
      geoScore: 'GEO score',
      geoBlocked: 'Blocked crawlers',
      geoNoSchema: 'No product schema',
      geoNoFaq: 'No FAQ',
      geoCrawlers: 'AI crawler access',
      geoIssues: 'GEO issues',
      geoEmpty: 'No GEO audit yet. Run a backend audit to create the first report.',
      geoLlms: 'Generate llms.txt',
      geoLlmsDone: 'Generated: {products} products · {categories} categories',
      geoNote: 'GEO has no standard; this measures machine readability only. It does not edit robots.txt or the theme.',
      ordersCount: 'Orders',
      orderItems: 'Line items',
      ordersSync: 'Last sync',
      ordersFile: 'Export file',
      ordersRange: 'Range',
      range7: 'Last 7 days',
      range30: 'Last 30 days',
      range60: 'Last 60 days',
      rangeAll: 'Everything (60 days)',
      maskPII: 'Mask personal data',
      exportOrders: 'Export orders',
      exporting: 'Exporting…',
      ordersEmpty: 'No orders yet. The first order will appear after the next export.',
      ordersDone: 'Exported {total} orders ({added} new, {updated} updated)',
      ordersNote: 'The workbook is a view over the local dataset; re-exporting replaces it. Do not edit it as a source.',
      ordersScale: 'Orders are fetched from Shopify into dataset.json; the xlsx is generated from it.',
      connection: 'Connection',
      logs: 'Recent activity',
      adminDomain: 'Admin domain (myshopify)',
      publicDomain: 'Storefront domain',
      clientId: 'Client ID',
      clientSecret: 'Client Secret',
      saveAndTest: 'Save and test',
      testing: 'Testing…',
      scan: 'Scan and validate',
      scanning: 'Scanning…',
      preview: 'Preview changes',
      previewing: 'Reading the store…',
      apply: 'Sync now',
      applying: 'Writing, keep this page open…',
      confirmApply: 'Click again to confirm',
      cancel: 'Cancel',
      connected: 'Connected',
      disconnected: 'Not connected',
      noCredential: 'Client ID / Secret are not configured yet',
      productsUnit: 'products',
      syncedUnit: 'synced',
      lastSync: 'Last sync',
      never: 'Never',
      actionCreate: 'Create',
      actionUpdate: 'Update',
      actionAdopt: 'Adopt',
      actionUnchanged: 'Unchanged',
      actionInvalid: 'Invalid',
      handle: 'Handle',
      action: 'Action',
      variants: 'Variants',
      images: 'Images',
      note: 'Note',
      empty: 'No preview yet. Run Scan and validate, then Preview changes.',
      noLogs: 'No activity yet.',
      applied: 'Done: {ok} synced, {failed} failed, {sec}s',
      scanDone: 'Scanned {total} products, {errors} errors, {warns} warnings',
      confirmHint: 'Syncing writes to the live store. Adopt first, then edit one product and sync it.',
      todo: 'To do',
      allGood: 'Nothing pending',
      needSetup: 'The store is not connected yet — add credentials in Settings',
      needScan: 'Nothing synced yet — press Sync',
      goSync: 'Go to products',
      refresh: 'Refresh',
      scopes: 'Scopes',
      scopesUnit: 'granted',
      ordersSoon: 'Orders, logistics, themes and SEO/GEO arrive in later versions',
      sourceCredentials: 'Credential store',
      sourceFile: 'Workspace .shopify_app.json',
      sourceNone: 'Not configured',
      errorPrefix: 'Failed: ',
      scopeOk: 'Orders/fulfillments scope ready',
      scopeMissing: 'Orders/fulfillments scope missing',
      statConnect: 'Connection',
      statProducts: 'Products',
      statScopes: 'Scopes',
      statSync: 'Last sync',
    }

    const css = `
      .sc-console {
        height: 100%; overflow: auto; box-sizing: border-box;
        padding: 20px clamp(18px, 3.4vw, 40px) 40px;
        background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary); font-size: 13px;
      }
      .sc-shell { max-width: 1180px; margin: 0 auto; }

      /* ---------- 顶部栏 ---------- */
      .sc-topbar {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 20px;
        padding: 16px 20px; margin-bottom: 16px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px;
        background: var(--dsw-alias-bg-layer-1);
        box-shadow: 0 1px 2px rgba(16, 24, 40, .04);
      }
      .sc-console-title { font-size: 20px; font-weight: 650; letter-spacing: -.2px; margin: 0; }
      .sc-console-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 5px 0 0; line-height: 1.6; }
      .sc-topbar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
      .sc-pill {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 5px 10px; border-radius: 999px; font-size: 12px;
        border: 1px solid var(--dsw-alias-border-l2); white-space: nowrap;
      }
      .sc-pill-ok { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent); }
      .sc-pill-bad { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); }

      /* ---------- 页签：三个染色分组 ---------- */
      .sc-tabs { display: flex; gap: 12px; align-items: center; margin-bottom: 16px; flex-wrap: wrap; }
      .sc-tabgroup {
        position: relative; overflow: hidden;
        display: flex; align-items: center; gap: 2px; padding: 5px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
      }
      .sc-tabgroup::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 3px; background: var(--grp, #2563eb); opacity: .85; }
      .sc-tabgroup-ops { --grp: #2563eb; background: #e9f0ff; border-color: #c7daff; }
      .sc-tabgroup-growth { --grp: #7c3aed; background: #f2ebff; border-color: #ddd0ff; }
      .sc-tabgroup-admin { --grp: #475467; background: #eaeef3; border-color: #d5dbe3; }
      .sc-tab {
        border: none; background: transparent; color: var(--dsw-alias-label-secondary);
        padding: 7px 13px; font-size: 14px; line-height: 1.2; cursor: pointer;
        border-radius: 9px; white-space: nowrap;
      }
      .sc-tab:hover { color: var(--dsw-alias-label-primary); }
      .sc-tab-active {
        color: var(--dsw-alias-label-primary); font-weight: 600;
        background: var(--dsw-alias-bg-layer-1);
        box-shadow: 0 1px 2px rgba(16, 24, 40, .10), 0 0 0 1px var(--dsw-alias-border-l1);
      }

      /* ---------- 页面头：区域标识 ---------- */
      .sc-pagehead {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 20px;
        padding: 16px 20px; margin-bottom: 14px; border-radius: 14px;
        background: linear-gradient(90deg, var(--zone-soft, #eef4ff) 0, var(--dsw-alias-bg-layer-1) 260px);
        border: 1px solid var(--dsw-alias-border-l1);
        border-left: 4px solid var(--zone, #2563eb);
        box-shadow: 0 1px 2px rgba(16, 24, 40, .04);
      }
      .sc-pagehead .sc-eyebrow { font-size: 11px; font-weight: 650; letter-spacing: .5px; color: var(--zone, #2563eb); }
      .sc-pagehead .sc-headline { font-size: 17px; font-weight: 650; margin: 5px 0 0; letter-spacing: -.2px; }
      .sc-pagehead .sc-headdesc { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 5px 0 0; line-height: 1.6; max-width: 720px; }
      .sc-pagehead .sc-head-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
      .sc-quick { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .sc-ovgrid { display: grid; grid-template-columns: 1.75fr 1fr; gap: 14px; align-items: start; }
      /* ---------- 商品 ERP ---------- */
      .sc-erp { display: grid; grid-template-columns: 300px 1fr; gap: 12px; align-items: start; }
      @media (max-width: 1100px) { .sc-erp { grid-template-columns: 1fr; } }
      .sc-erp-list { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
      .sc-erp-list-head { display: flex; justify-content: space-between; padding: 10px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 12px; }
      .sc-erp-rows { max-height: 620px; overflow: auto; }
      .sc-erp-row { display: flex; gap: 9px; padding: 9px 11px; border-bottom: 1px solid var(--dsw-alias-border-l1); cursor: pointer; }
      .sc-erp-row:hover { background: var(--dsw-alias-bg-layer-2); }
      .sc-erp-row-active { background: #eef4ff; box-shadow: inset 3px 0 0 #2563eb; }
      .sc-erp-name { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .sc-erp-meta { font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .sc-erp-editor { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
      .sc-erp-head { display: flex; justify-content: space-between; gap: 12px; padding: 13px 15px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
      .sc-erp-subtabs { display: flex; gap: 2px; padding: 0 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); flex-wrap: wrap; }
      .sc-erp-subtab { border: 0; background: transparent; padding: 10px 11px 8px; font: inherit; font-size: 13px; color: var(--dsw-alias-label-secondary); cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
      .sc-erp-subtab-active { color: var(--dsw-alias-label-primary); font-weight: 600; border-bottom-color: #101828; }
      .sc-erp-pane { padding: 14px; }
      .sc-erp-preview { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 12px 14px; background: var(--dsw-alias-bg-layer-2); line-height: 1.8; min-height: 140px; }
      .sc-erp-preview h3 { margin: 10px 0 6px; font-size: 14px; }
      .sc-erp-preview p { margin: 6px 0; }
      .sc-erp-preview ul { margin: 6px 0; padding-left: 20px; }
      .sc-erp-preview a { color: #2563eb; }
      .sc-erp-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
      .sc-erp-field > span { font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .sc-erp-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .sc-erp-grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
      @media (max-width: 900px) { .sc-erp-grid2, .sc-erp-grid3 { grid-template-columns: 1fr; } }
      .sc-erp-full { position: fixed; inset: 6px; z-index: 60; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; overflow: auto; padding: 16px; box-shadow: 0 20px 60px rgba(16,24,40,.25); }
      .sc-erp-toolbar-grow { flex: 1; }
      .sc-erp-selbar { display: flex; align-items: center; gap: 10px; padding: 8px 11px; margin-bottom: 10px; border-radius: 10px; background: #eef4ff; border: 1px solid #c7daff; font-size: 12.5px; flex-wrap: wrap; }
      .sc-erp-selbar .count { font-weight: 650; }
      .sc-erp-banner { display: flex; align-items: center; gap: 10px; padding: 9px 11px; margin-bottom: 10px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); border: 1px solid #fedf89; color: #b54708; font-size: 12.5px; flex-wrap: wrap; }
      .sc-erp-banner .grow { flex: 1; }
      .sc-erp-group { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 13px 14px; margin-bottom: 12px; background: var(--dsw-alias-bg-layer-1); }
      .sc-erp-pane textarea, .sc-erp-pane input[type=text], .sc-erp-pane select, .sc-erp-group textarea, .sc-erp-group input[type=text], .sc-erp-group select { width: 100%; box-sizing: border-box; }
      .sc-erp-group-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
      .sc-erp-group-title { font-size: 13px; font-weight: 650; }
      .sc-erp-group-desc { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
      .sc-erp-foot { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); border-radius: 0 0 12px 12px; flex-wrap: wrap; }
      .sc-erp-focus { position: fixed; inset: 0; z-index: 70; background: var(--dsw-alias-bg-layer-2); padding: 10px 16px 16px; overflow: auto; }
      .sc-erp-focusbar { position: sticky; top: 0; z-index: 6; display: flex; align-items: center; gap: 12px; padding: 8px 2px 10px; margin-bottom: 10px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
      .sc-erp-focusbar .grow { flex: 1; }
      .sc-erp-focus .sc-erp-rows { max-height: none; }
      .sc-erp-focus .sc-erp-list { position: sticky; top: 58px; }
      .sc-erp-focus .sc-erp-editor { min-height: calc(100vh - 120px); }
      .sc-erp-full .sc-erp-rows { max-height: none; }
      .sc-diff-chip { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 10.5px; border: 1px solid var(--dsw-alias-border-l2); white-space: nowrap; }
      .sc-diff-local { color: #175cd3; background: #eef4ff; border-color: #c7daff; }
      .sc-diff-remote { color: #5925dc; background: #f5f0ff; border-color: #ddd0ff; }
      .sc-diff-conflict { color: #b42318; background: #fef3f2; border-color: #fecdca; }
      .sc-diff-unchanged { color: #667085; background: #f2f4f7; border-color: #e4e7ec; }
      .sc-img-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
      .sc-img-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 8px; }
      .sc-img-card .sc-img-name { font-size: 11px; font-weight: 600; word-break: break-all; }
      .sc-timeline { display: grid; gap: 10px; }
      .sc-tl-item { border-left: 2px solid var(--dsw-alias-border-l2); padding: 2px 0 2px 10px; }
      .sc-tl-time { font-size: 11px; color: var(--dsw-alias-label-secondary); }

      @media (max-width: 1080px) { .sc-ovgrid { grid-template-columns: 1fr; } }
      @media (max-width: 900px) { .sc-quick { grid-template-columns: 1fr; } }

      /* ---------- 统计卡 ---------- */
      .sc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(184px, 1fr)); gap: 12px; margin-bottom: 16px; }
      .sc-stat {
        position: relative; overflow: hidden;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
        padding: 14px 16px; background: var(--dsw-alias-bg-layer-1);
        box-shadow: 0 1px 2px rgba(16, 24, 40, .04);
      }
      .sc-stat-label { font-size: 11px; color: var(--dsw-alias-label-secondary); display: flex; align-items: center; gap: 6px; }
      .sc-stat-value { font-size: 21px; font-weight: 650; margin-top: 6px; letter-spacing: -.3px; font-variant-numeric: tabular-nums; }
      .sc-stat-hint { font-size: 11px; color: var(--dsw-alias-label-tertiary); margin-top: 3px; }
      .sc-stat-accent { position: absolute; inset: 0 auto 0 0; width: 3px; background: var(--dsw-alias-brand-primary); opacity: .8; }

      /* ---------- 卡片 ---------- */
      .sc-card {
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px;
        padding: 16px 18px; margin-bottom: 16px;
        background: var(--dsw-alias-bg-layer-1);
        box-shadow: 0 1px 2px rgba(16, 24, 40, .04);
      }
      .sc-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 12px; flex-wrap: wrap; }
      .sc-card-title { font-size: 14px; font-weight: 650; }
      .sc-card-desc { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-top: 3px; line-height: 1.6; }

      .sc-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; }
      .sc-row { display: flex; gap: 12px; flex-wrap: wrap; }
      .sc-field { flex: 1 1 220px; display: flex; flex-direction: column; gap: 5px; }
      .sc-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .sc-input {
        padding: 8px 11px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-1); color: inherit; font-size: 13px; min-width: 0;
      }
      .sc-input:focus { outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); outline-offset: -1px; }

      .sc-btn {
        padding: 8px 14px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-1); color: inherit; font-size: 13px; cursor: pointer;
        transition: background .12s ease, border-color .12s ease;
      }
      .sc-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
      .sc-btn:disabled { opacity: .45; cursor: default; }
      .sc-btn-primary { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-primary); color: #fff; }
      .sc-btn-primary:hover:not(:disabled) { filter: brightness(1.06); }
      .sc-btn-danger { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color: var(--dsw-alias-state-error-primary); }

      .sc-meta { display: flex; gap: 18px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-secondary); margin-top: 4px; }

      /* ---------- 表格 ---------- */
      .sc-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 12.5px; margin-top: 10px; }
      .sc-table th {
        text-align: left; font-weight: 500; font-size: 11.5px; color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-2);
        padding: 9px 10px; white-space: nowrap;
        border-bottom: 1px solid var(--dsw-alias-border-l1);
      }
      .sc-table th:first-child { border-top-left-radius: 8px; }
      .sc-table th:last-child { border-top-right-radius: 8px; }
      .sc-table td { padding: 9px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: middle; }
      .sc-table tbody tr:hover td { background: var(--dsw-alias-bg-layer-2); }
      .sc-table tr:last-child td { border-bottom: none; }
      .sc-table .sc-num { text-align: right; font-variant-numeric: tabular-nums; }

      .sc-chip { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11px; border: 1px solid var(--dsw-alias-border-l2); white-space: nowrap; }
      .sc-chip-create { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent); }
      .sc-chip-update { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); }
      .sc-chip-adopt { color: var(--dsw-alias-state-idle-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-idle-primary) 45%, transparent); }
      .sc-chip-invalid { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); }

      .sc-note { font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-top: 8px; line-height: 1.7; }
      .sc-msg { font-size: 12px; margin: 8px 0 4px; }
      .sc-err { color: var(--dsw-alias-state-error-primary); }
      .sc-ok { color: var(--dsw-alias-state-success-primary); }
      .sc-mono { font-family: ui-monospace, Consolas, monospace; font-size: 11px; }
      .sc-log { font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.9; }
      .sc-empty {
        padding: 26px 16px; text-align: center; color: var(--dsw-alias-label-tertiary); font-size: 12px;
        border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2);
      }
      .sc-guide { display: grid; gap: 2px; }
      .sc-guide-item {
        display: grid; grid-template-columns: 26px minmax(120px, 220px) 1fr auto; gap: 12px;
        align-items: center; padding: 9px 4px; border-bottom: 1px dashed var(--dsw-alias-border-l1);
      }
      .sc-guide-item:last-child { border-bottom: none; }
      .sc-guide-num {
        width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
        font-size: 11px; font-weight: 600;
        color: var(--dsw-alias-brand-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
        border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent);
      }
      .sc-guide-title { font-size: 13px; font-weight: 600; }
      .sc-guide-desc { font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.6; }
      @media (max-width: 860px) {
        .sc-guide-item { grid-template-columns: 26px 1fr; }
        .sc-guide-desc { grid-column: 2; }
      }

      .sc-page { max-width: 900px; padding: 4px 2px 32px; color: var(--dsw-alias-label-primary); font-size: 13px; }
      .sc-title { font-size: 15px; font-weight: 600; margin: 0 0 2px; }
      .sc-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 0 0 16px; }
      .sc-toolbar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .sc-seg { display: inline-flex; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; overflow: hidden; background: var(--dsw-alias-bg-layer-2); }
      .sc-seg button { border: none; background: transparent; padding: 6px 12px; font: inherit; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 12px; }
      .sc-seg button.sc-seg-active { background: var(--dsw-alias-brand-primary); color: #fff; }
    `

    function formatTime(value) {
      if (typeof value !== 'string' || value === '') return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      const pad = (n) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    const shopState = { value: '' }

    async function call(path, body) {
      const headers = body === undefined
        ? { 'x-dsh-shop': shopState.value }
        : { 'Content-Type': 'application/json', 'x-dsh-shop': shopState.value }
      const response = await fetch(`/api/shopify${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        credentials: 'same-origin',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const text = await response.text()
      let data = {}
      try {
        data = text === '' ? {} : JSON.parse(text)
      } catch {
        throw new Error(`接口返回了非 JSON（HTTP ${response.status}）`)
      }
      if (!response.ok || data.ok === false) {
        const error = data?.error ?? {}
        throw new Error(error.message ?? `HTTP ${response.status}`)
      }
      return data
    }

    function makeT(props) {
      const hostT = typeof props.t === 'function' ? props.t : null
      return (key, vars) => {
        let text = hostT !== null ? hostT(key) : undefined
        if (typeof text !== 'string' || text === key) text = zh[key] !== undefined ? zh[key] : key
        if (vars) for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value))
        return text
      }
    }

    function Section(props) {
      return h('section', { className: 'sc-card' },
        h('div', { className: 'sc-card-head' },
          h('div', null,
            h('div', { className: 'sc-card-title' }, props.title),
            props.desc ? h('div', { className: 'sc-card-desc' }, props.desc) : null),
          props.extra ?? null),
        props.children)
    }

    function useStatus() {
      const [status, setStatus] = React.useState(null)
      const [error, setError] = React.useState('')
      const load = React.useCallback(async () => {
        try {
          const data = await call('/status')
          setStatus(data)
          setError('')
          return data
        } catch (cause) {
          setError(cause.message)
          return null
        }
      }, [])
      React.useEffect(() => { load() }, [load])
      return { status, error, reload: load }
    }

    function connectionOf(status, t) {
      if (status === null) return { color: 'var(--dsw-alias-state-idle-primary)', label: t('disconnected') }
      if (status.connectionError !== '') return { color: 'var(--dsw-alias-state-error-primary)', label: status.connectionError }
      if (!status.configured) return { color: 'var(--dsw-alias-state-warn-primary)', label: t('noCredential') }
      return { color: 'var(--dsw-alias-state-success-primary)', label: t('connected') }
    }

    // ---------------------------------------------------------------- settings

    function SettingsPage(props) {
      const t = makeT(props)
      const { status, error, reload } = useStatus()
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [form, setForm] = React.useState({ adminDomain: '', publicDomain: '', clientId: '', clientSecret: '' })
      const [setup, setSetup] = React.useState(null)

      React.useEffect(() => {
        if (status === null) return
        setForm((prev) => ({
          ...prev,
          adminDomain: prev.adminDomain || status.settings.adminDomain,
          publicDomain: prev.publicDomain || status.settings.publicDomain,
        }))
      }, [status])

      const loadSetup = async () => {
        try {
          setSetup(await call('/setup/status'))
        } catch (cause) {
          setSetup({ error: cause.message })
        }
      }
      React.useEffect(() => { loadSetup() }, [])

      const edit = (field) => (event) => {
        setForm((prev) => ({ ...prev, [field]: event.target.value }))
        setMessage({ kind: '', text: '' })
      }

      const save = async () => {
        setBusy('credentials')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/stores/upsert', {
            adminDomain: form.adminDomain.trim(),
            publicDomain: form.publicDomain.trim(),
            clientId: form.clientId.trim(),
            clientSecret: form.clientSecret.trim(),
          })
          setForm((prev) => ({ ...prev, clientId: '', clientSecret: '' }))
          setMessage({
            kind: result.test.ok ? 'ok' : 'err',
            text: result.test.ok ? `已连接：${result.test.name}` : `已保存，但连接失败：${result.test.error}`,
          })
          await reload()
        } catch (cause) {
          setMessage({ kind: 'err', text: `保存失败：${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const initWorkspace = async () => {
        setBusy('init')
        try {
          const result = await call('/setup/init', {})
          const created = Array.isArray(result?.created) ? result.created.length : 0
          setMessage({ kind: 'ok', text: `工作区已初始化（新建 ${created} 个目录）` })
          await loadSetup()
        } catch (cause) {
          setMessage({ kind: 'err', text: `初始化失败：${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const connected = (status?.settings?.adminDomain ?? '') !== '' && status?.credentialSource !== 'none'
      const scopes = status?.scopes ?? []
      const required = [
        ['write_products', '商品同步'],
        ['read_orders', '订单 / 对账 / 日报'],
        ['read_fulfillments', '物流'],
        ['write_inventory', '库存写入'],
        ['read_locations', '读取仓库位置'],
        ['write_themes', '主题备份与发布'],
      ]
      const missing = connected ? required.filter(([scope]) => !scopes.includes(scope)) : []
      const root = setup?.root ?? status?.settings?.dataRoot ?? ''

      return h('div', { className: 'sc-page', style: { maxHeight: '56vh', overflowY: 'auto', paddingRight: '6px' } },
        h('style', null, css),
        h('div', { className: 'sc-title' }, 'Shopify 连接向导'),
        h('div', { className: 'sc-sub' }, '三步完成接入：连接店铺 → 初始化数据目录 → 确认权限。'),
        error !== '' ? h('div', { className: 'sc-msg sc-err' }, `连接检查失败：${error}`) : null,
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),

        h(Section, {
          title: '第 1 步 · 连接店铺',
          desc: '在 Shopify 后台创建自定义应用，把 Client ID / Secret 填到这里。',
          extra: connected
            ? h('span', { className: 'sc-chip sc-chip-adopt' }, '已连接')
            : h('span', { className: 'sc-chip sc-chip-remove' }, '待配置'),
        },
          h('div', { className: 'sc-note' },
            '创建方式：Shopify 后台 → 设置 → 应用和销售渠道 → 开发应用 → 创建应用；',
            '把 Admin API 权限勾到下面表格里的 scope，安装后复制 Client ID 与 Secret。'),
          h('div', { className: 'sc-erp-grid2' },
            h('label', { className: 'sc-erp-field' }, h('span', null, '后台域名'), h('input', { type: 'text', placeholder: 'your-store.myshopify.com', value: form.adminDomain, onChange: edit('adminDomain') })),
            h('label', { className: 'sc-erp-field' }, h('span', null, '公开域名（可选）'), h('input', { type: 'text', placeholder: 'your-domain.com', value: form.publicDomain, onChange: edit('publicDomain') }))),
          h('div', { className: 'sc-erp-grid2' },
            h('label', { className: 'sc-erp-field' }, h('span', null, 'Client ID'), h('input', { type: 'text', value: form.clientId, onChange: edit('clientId') })),
            h('label', { className: 'sc-erp-field' }, h('span', null, 'Client Secret'), h('input', { type: 'password', value: form.clientSecret, onChange: edit('clientSecret') }))),
          h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn sc-btn-primary', onClick: save, disabled: busy !== '' }, busy === 'credentials' ? '保存中…' : '保存并测试连接'),
            h('span', { className: 'sc-log' }, status?.credentialSource === 'credentials' ? '密钥存放在 DSH 凭据库' : '密钥尚未保存'))),

        h(Section, {
          title: '第 2 步 · 数据目录',
          desc: '商品、订单、成本、备份都存在这个目录；默认在用户目录下，可自行修改。',
          extra: h('button', { className: 'sc-btn', onClick: initWorkspace, disabled: busy !== '' }, busy === 'init' ? '初始化中…' : '初始化工作区'),
        },
          h('div', { className: 'sc-meta' },
            h('span', null, '当前目录：', h('span', { className: 'sc-mono' }, root === '' ? '—' : root)),
            h('span', null, '目录状态：', setup?.dirs?.length
              ? h('span', null, `${setup.dirs.filter((item) => item.exists).length}/${setup.dirs.length} 个已存在`)
              : '—')),
          h('div', { className: 'sc-note' }, '想换目录：在控制台「店铺 → 工作区」里改数据根目录，再回来初始化。')),

        h(Section, {
          title: '第 3 步 · 权限确认',
          desc: connected ? '下面是插件实际读取到的权限；缺的项会导致对应功能不可用。' : '连接后这里会显示已授予的权限。',
          extra: h('span', { className: 'sc-log' }, `${scopes.length} 项权限`),
        },
          h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null, h('th', null, '权限'), h('th', null, '用途'), h('th', null, '状态'))),
            h('tbody', null, required.map(([scope, use]) => h('tr', { key: scope },
              h('td', { className: 'sc-mono' }, scope),
              h('td', null, use),
              h('td', null, connected
                ? (scopes.includes(scope) ? h('span', { className: 'sc-chip sc-chip-adopt' }, '已授予') : h('span', { className: 'sc-chip sc-chip-remove' }, '缺失'))
                : h('span', { className: 'sc-log' }, '—')))))),
          missing.length > 0
            ? h('div', { className: 'sc-msg sc-err' }, `缺少 ${missing.length} 项权限：${missing.map(([scope]) => scope).join('、')}。到 Shopify 应用里补勾后重新安装即可。`)
            : null),

        h('div', { className: 'sc-note' },
          '配置完成后，从左侧「Shopify 控制台」进入：商品、订单、物流、库存、售后、SEO/GEO、日报、对账。'),
      )
    }


    // ---------------------------------------------------------------- console

    function ProductsTab(props) {
      const t = props.t
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [scanResult, setScanResult] = React.useState(null)
      const [plan, setPlan] = React.useState(null)
      const [confirming, setConfirming] = React.useState(false)
      const [creating, setCreating] = React.useState(false)
      const [createForm, setCreateForm] = React.useState({ category: '', handle: '', title: '' })

      const runScan = async () => {
        setBusy('scan')
        setMessage({ kind: '', text: '' })
        try {
          const data = await call('/scan', {})
          setScanResult(data)
          setPlan(null)
          if (data.created === true) {
            setMessage({ kind: 'ok', text: '商品目录不存在，已自动创建，可以点「新建商品」放入第一个商品' })
          } else if (data.empty === true) {
            setMessage({ kind: 'ok', text: '商品目录是空的，点「新建商品」创建第一个' })
          } else {
            setMessage({ kind: data.errors > 0 ? 'err' : 'ok', text: t('scanDone', { total: data.total, errors: data.errors, warns: data.warns }) })
          }
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const createProduct = async () => {
        setBusy('create')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/products/create', {
            category: createForm.category.trim(),
            handle: createForm.handle.trim(),
            title: createForm.title.trim(),
          })
          setCreating(false)
          setCreateForm({ category: '', handle: '', title: '' })
          setMessage({ kind: 'ok', text: `已创建：${result.dir}` })
          await runScan()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const runPreview = async () => {
        setBusy('preview')
        setMessage({ kind: '', text: '' })
        try {
          const data = await call('/preview', {})
          setPlan(data)
          setMessage({
            kind: 'ok',
            text: `${data.summary.create ?? 0} ${t('actionCreate')} · ${data.summary.update ?? 0} ${t('actionUpdate')} · ${data.summary.adopt ?? 0} ${t('actionAdopt')} · ${data.summary.unchanged ?? 0} ${t('actionUnchanged')}`,
          })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const runApply = async () => {
        if (confirming !== true) {
          setConfirming(true)
          return
        }
        setConfirming(false)
        setBusy('apply')
        setMessage({ kind: '', text: '' })
        try {
          const data = await call('/apply', { confirm: true })
          setMessage({ kind: data.failed > 0 ? 'err' : 'ok', text: t('applied', { ok: data.applied, failed: data.failed, sec: Math.round(data.durationMs / 1000) }) })
          setPlan(null)
          await props.onApplied()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const rows = plan === null ? [] : [...plan.items].sort((left, right) => {
        const rank = { invalid: 0, create: 1, update: 2, adopt: 3, unchanged: 4 }
        return (rank[left.action] ?? 9) - (rank[right.action] ?? 9) || left.handle.localeCompare(right.handle, 'en')
      })
      const pending = plan === null ? 0 : (plan.summary.create ?? 0) + (plan.summary.update ?? 0) + (plan.summary.adopt ?? 0)
      const actionLabel = (action) => ({
        create: t('actionCreate'), update: t('actionUpdate'), adopt: t('actionAdopt'),
        unchanged: t('actionUnchanged'), invalid: t('actionInvalid'),
      })[action] ?? action

      React.useEffect(() => {
        if (scanResult === null && busy === '') runScan()
        // 首次进入自动扫描一次，用户不用先点按钮
      }, [])

      const scanStats = [
        { label: '本地商品', value: scanResult === null ? '—' : String(scanResult.total), hint: scanResult === null ? '' : `${scanResult.categories?.length ?? 0} 个分类` },
        { label: '校验错误', value: scanResult === null ? '—' : String(scanResult.errors), hint: 'P001–P013' },
        { label: '校验提醒', value: scanResult === null ? '—' : String(scanResult.warns), hint: '不阻断同步' },
        { label: '线上已同步', value: props.status === null || props.status === undefined ? '—' : String(props.status.synced.products), hint: '按 handle 匹配' },
      ]

      return h('div', null,
        h('div', { className: 'sc-grid' }, scanStats.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value),
          card.hint === '' ? null : h('div', { className: 'sc-stat-hint' }, card.hint)))),
        h('div', { className: 'sc-toolbar' },
          h('button', { className: 'sc-btn', onClick: runScan, disabled: busy !== '' }, busy === 'scan' ? t('scanning') : t('scan')),
          h('button', { className: 'sc-btn', onClick: runPreview, disabled: busy !== '' }, busy === 'preview' ? t('previewing') : t('preview')),
          h('button', { className: 'sc-btn sc-btn-danger', onClick: runApply, disabled: busy !== '' || pending === 0 },
            busy === 'apply' ? t('applying') : confirming ? t('confirmApply') : t('apply')),
          h('button', { className: 'sc-btn', onClick: () => setCreating(!creating), disabled: busy !== '' }, '新建商品')),
        creating
          ? h(Section, {
            title: '新建商品',
            desc: '在 products/<分类>/<handle>/ 下生成 product.md 与 images/，内容取自 _template。',
          },
            h('div', { className: 'sc-row' },
              h('label', { className: 'sc-field' },
                h('span', { className: 'sc-label' }, '分类文件夹'),
                h('input', {
                  className: 'sc-input', list: 'sc-categories', value: createForm.category,
                  placeholder: '01-portable-solar-chargers',
                  onChange: (event) => setCreateForm({ ...createForm, category: event.target.value }),
                })),
              h('label', { className: 'sc-field' },
                h('span', { className: 'sc-label' }, 'Handle'),
                h('input', {
                  className: 'sc-input', value: createForm.handle, placeholder: '40w-foldable-solar-panel',
                  onChange: (event) => setCreateForm({ ...createForm, handle: event.target.value }),
                })),
              h('label', { className: 'sc-field' },
                h('span', { className: 'sc-label' }, '英文标题（可后改）'),
                h('input', {
                  className: 'sc-input', value: createForm.title,
                  onChange: (event) => setCreateForm({ ...createForm, title: event.target.value }),
                }))),
            h('datalist', { id: 'sc-categories' }, (scanResult?.categories ?? []).map((name) => h('option', { key: name, value: name }))),
            h('div', { className: 'sc-toolbar', style: { marginTop: '12px' } },
              h('button', {
                className: 'sc-btn sc-btn-primary', onClick: createProduct,
                disabled: busy !== '' || createForm.category.trim() === '' || createForm.handle.trim() === '',
              }, busy === 'create' ? '创建中…' : '创建'),
              h('button', { className: 'sc-btn', onClick: () => setCreating(false), disabled: busy !== '' }, '取消')))
          : null,
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        plan === null && message.kind !== 'ok' ? h('div', { className: 'sc-note' }, t('empty')) : null,
        plan === null ? null : h('div', null,
          h('div', { className: 'sc-note' }, t('confirmHint')),
          h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null,
              h('th', null, t('action')),
              h('th', null, t('handle')),
              h('th', null, `${t('variants')} / ${t('images')}`),
              h('th', null, t('note')))),
            h('tbody', null, rows.slice(0, 60).map((row) => h('tr', { key: row.handle },
              h('td', null, h('span', { className: `sc-chip sc-chip-${row.action}` }, actionLabel(row.action))),
              h('td', null,
                h('div', { style: { marginBottom: '2px' } }, row.title.length > 64 ? `${row.title.slice(0, 64)}…` : row.title),
                h('div', { className: 'sc-mono', style: { color: 'var(--dsw-alias-label-secondary)' } },
                  row.handle.length > 56 ? `${row.handle.slice(0, 56)}…` : row.handle)),
              h('td', { style: { whiteSpace: 'nowrap' } },
                `${row.variants} / ${row.images}${row.newImages > 0 && row.action !== 'unchanged' && row.action !== 'adopt' ? ` (+${row.newImages})` : ''}`),
              h('td', { className: 'sc-log' }, row.note ?? ''))))),
          rows.length > 60 ? h('div', { className: 'sc-note' }, `… 其余 ${rows.length - 60} 个未显示`) : null),
        confirming
          ? h('div', { className: 'sc-msg sc-err' },
            t('confirmHint'), ' ',
            h('button', { className: 'sc-btn', onClick: () => setConfirming(false), style: { marginLeft: '8px' } }, t('cancel')))
          : null,
        scanResult !== null && plan === null
          ? h('div', { className: 'sc-note' }, `${scanResult.total} ${t('productsUnit')}`)
          : null,
      )
    }

    function OrdersTab(props) {
      const t = props.t
      const [summary, setSummary] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [range, setRange] = React.useState('30')
      const [mask, setMask] = React.useState(true)

      const load = React.useCallback(async () => {
        try {
          setSummary(await call('/orders/summary'))
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      React.useEffect(() => { load() }, [load])

      const runExport = async () => {
        setBusy('export')
        setMessage({ kind: '', text: '' })
        try {
          const body = { maskPII: mask }
          if (range === 'all') body.full = true
          else body.sinceDays = Number(range)
          const data = await call('/orders/export', body)
          setMessage({ kind: 'ok', text: t('ordersDone', { total: data.total, added: data.added, updated: data.updated }) })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      React.useEffect(() => {
        if (!props.registerSync) return undefined
        props.registerSync({
          label: '同步订单',
          run: async () => {
            const result = await call('/orders/sync', { days: 30 })
            setMessage({ kind: 'ok', text: `已同步订单：新增 ${result.added}，更新 ${result.updated}，共 ${result.total}` })
            await load()
          },
        })
        return () => props.registerSync(null)
      }, [])

      const cards = [
        { label: t('ordersCount'), value: summary === null ? '—' : String(summary.total) },
        { label: t('orderItems'), value: summary === null ? '—' : String(summary.items) },
        {
          label: t('ordersSync'),
          value: summary === null || summary.lastSyncAt === '' ? t('never') : formatTime(summary.lastSyncAt),
          hint: summary?.timeZone ?? '',
        },
        {
          label: t('ordersFile'),
          value: summary === null || summary.bytes === 0 ? '—' : `${Math.round(summary.bytes / 1024)} KB`,
          hint: summary?.currency ?? '',
        },
      ]

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value),
          card.hint ? h('div', { className: 'sc-stat-hint' }, card.hint) : null))),
        h(Section, { title: t('orders') },
          h('div', { className: 'sc-toolbar' },
            h('select', {
              className: 'sc-input', value: range, onChange: (event) => setRange(event.target.value),
              style: { width: 'auto' }, disabled: busy !== '',
            },
            h('option', { value: '7' }, t('range7')),
            h('option', { value: '30' }, t('range30')),
            h('option', { value: '60' }, t('range60')),
            h('option', { value: 'all' }, t('rangeAll'))),
            h('label', { className: 'sc-log', style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
              h('input', { type: 'checkbox', checked: mask, onChange: (event) => setMask(event.target.checked), disabled: busy !== '' }),
              t('maskPII')),
            h('button', { className: 'sc-btn sc-btn-primary', onClick: runExport, disabled: busy !== '' },
              busy === 'export' ? t('exporting') : t('exportOrders'))),
          message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
          summary !== null && summary.total === 0 ? h('div', { className: 'sc-note' }, t('ordersEmpty')) : null,
          summary !== null && summary.file !== ''
            ? h('div', { className: 'sc-note' }, h('span', { className: 'sc-mono' }, summary.file))
            : null,
          h('div', { className: 'sc-note' }, t('ordersScale')),
          h('div', { className: 'sc-note' }, t('ordersNote'))),
      )
    }

    function LogisticsTab(props) {
      const t = props.t
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [status, setStatus] = React.useState('all')
      const [query, setQuery] = React.useState('')
      const [copied, setCopied] = React.useState('')

      const load = React.useCallback(async (nextStatus, nextQuery) => {
        try {
          const params = new URLSearchParams({ status: nextStatus ?? 'all', query: nextQuery ?? '' })
          setData(await call(`/shipping/list?${params.toString()}`))
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      React.useEffect(() => { load('all', '') }, [load])

      const refresh = async () => {
        setBusy('sync')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/shipping/sync', { sinceDays: 30 })
          await load(status, query)
          setMessage({ kind: 'ok', text: `同步完成：新增 ${result.added}，更新 ${result.updated}` })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const applyFilter = (nextStatus, nextQuery) => {
        setStatus(nextStatus)
        setQuery(nextQuery)
        load(nextStatus, nextQuery)
      }

      const copy = async (value) => {
        if (value === '') return
        try {
          await navigator.clipboard.writeText(value)
          setCopied(value)
          setTimeout(() => setCopied(''), 1500)
        } catch {
          setMessage({ kind: 'err', text: '浏览器拒绝了剪贴板访问' })
        }
      }

      const stats = data?.stats ?? { total: 0, shipped: 0, pending: 0, missing: 0 }
      const items = data?.items ?? []
      const cards = [
        { label: t('shipped'), value: String(stats.shipped), hint: data?.timeZone ?? '' },
        { label: t('pendingShip'), value: String(stats.pending), hint: '' },
        { label: t('missingTracking'), value: String(stats.missing), hint: '' },
        {
          label: t('ordersSync'),
          value: data === null || data.lastSyncAt === '' ? t('never') : formatTime(data.lastSyncAt),
          hint: '',
        },
      ]
      const grid = h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
        h('div', { className: 'sc-stat-label' }, card.label),
        h('div', { className: 'sc-stat-value' }, card.value),
        card.hint === '' ? null : h('div', { className: 'sc-stat-hint' }, card.hint))))

      React.useEffect(() => {
        if (!props.registerSync) return undefined
        props.registerSync({ label: '同步物流', run: refresh })
        return () => props.registerSync(null)
      }, [])

      const toolbar = h('div', { className: 'sc-toolbar' },
        h('input', {
          className: 'sc-input',
          placeholder: t('searchShipping'),
          value: query,
          onChange: (event) => applyFilter(status, event.target.value),
          style: { width: '260px' },
        }),
        h('select', {
          className: 'sc-input',
          value: status,
          onChange: (event) => applyFilter(event.target.value, query),
          style: { width: 'auto' },
        },
          h('option', { value: 'all' }, t('allStatus')),
          h('option', { value: 'shipped' }, t('shipped')),
          h('option', { value: 'pending' }, t('pendingShip')),
          h('option', { value: 'missing' }, t('missingTracking'))))

      const renderTracking = (item) => {
        if (item.trackingNumber === '') return h('span', { className: 'sc-log' }, '—')
        return h('div', null,
          h('div', { className: 'sc-mono' }, item.trackingNumber),
          h('div', { className: 'sc-toolbar', style: { marginTop: '2px' } },
            h('button', {
              className: 'sc-btn',
              style: { padding: '2px 8px', fontSize: '11px' },
              onClick: () => copy(item.trackingNumber),
            }, copied === item.trackingNumber ? t('copied') : t('copy')),
            item.trackingUrl === ''
              ? null
              : h('a', {
                className: 'sc-btn',
                style: { padding: '2px 8px', fontSize: '11px', textDecoration: 'none' },
                href: item.trackingUrl,
                target: '_blank',
                rel: 'noreferrer',
              }, t('trackOpen'))))
      }

      const table = h('table', { className: 'sc-table' },
        h('thead', null, h('tr', null,
          h('th', null, t('order')),
          h('th', null, t('shippedAt')),
          h('th', null, t('carrier')),
          h('th', null, t('trackingNo')),
          h('th', null, t('destination')),
          h('th', null, t('itemsCount')))),
        h('tbody', null, items.slice(0, 80).map((item) => h('tr', { key: item.orderId },
          h('td', null,
            h('div', { style: { marginBottom: '2px' } }, item.orderName),
            h('div', { className: 'sc-mono', style: { color: 'var(--dsw-alias-label-secondary)' } }, item.statusLabel)),
          h('td', { style: { whiteSpace: 'nowrap' } }, item.shippedAt || '—'),
          h('td', null, item.carrier || '—'),
          h('td', null, renderTracking(item)),
          h('td', null, [item.country, item.city].filter(Boolean).join(' · ') || '—'),
          h('td', null, String(item.itemCount))))))

      return h('div', null,
        grid,
        h(Section, { title: t('shipping'), extra: toolbar },
          message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
          items.length === 0 ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('noShipments')) : table,
          h('div', { className: 'sc-note' }, t('shippingNote'))))
    }

    function GeoTab(props) {
      const t = props.t
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [progress, setProgress] = React.useState(null)
      const [llms, setLlms] = React.useState(null)
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = React.useCallback(async () => {
        try {
          setData(await call('/geo/last'))
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      React.useEffect(() => { load() }, [load])

      const run = async () => {
        setBusy('audit')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/geo/audit', {})
          setData(result)
          setMessage({
            kind: 'ok',
            text: result.summary === undefined
              ? ''
              : `评分 ${result.summary.score} · 商品 ${result.summary.pages} · 被禁爬虫 ${result.summary.blockedAgents}`,
          })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
          setProgress(null)
        }
      }

      const makeLlms = async () => {
        setBusy('llms')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/geo/llms', {})
          setLlms(result)
          setMessage({ kind: 'ok', text: t('geoLlmsDone', { products: result.products, categories: result.categories }) })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const summary = data?.summary
      const cards = [
        { label: t('geoScore'), value: summary === undefined ? '—' : String(summary.score) },
        { label: t('geoBlocked'), value: summary === undefined ? '—' : String(summary.blockedAgents) },
        { label: t('geoNoSchema'), value: summary === undefined ? '—' : String(summary.missingProductSchema) },
        { label: t('geoNoFaq'), value: summary === undefined ? '—' : String(summary.missingFaq) },
      ]
      const crawlers = data?.crawlers ?? []
      const issues = data?.issues ?? []
      const statusLabel = (status) => ({ allowed: '允许', blocked: '禁止', unspecified: '未声明' })[status] ?? status
      const statusChip = (status) => status === 'blocked' ? 'sc-chip-invalid' : status === 'allowed' ? 'sc-chip-create' : 'sc-chip-adopt'

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value)))),
        h(Section, {
          title: t('geo'),
          extra: h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: makeLlms, disabled: busy !== '' }, t('geoLlms')),
            h('button', { className: 'sc-btn sc-btn-primary', onClick: run, disabled: busy !== '' },
              busy === 'audit'
                ? (progress === null ? t('geoAuditing') : `${t('geoAuditing')} ${progress.done}/${progress.total}`)
                : t('geoAudit'))),
        },
          message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
          h('div', { className: 'sc-note', style: { marginTop: 0 } },
            '数据来源：Admin API（只读）+ 主题资产。检查结构化数据素材、主题里的 JSON-LD/canonical/H1、robots 策略；不抓取页面，不改任何数据。'),
          data === null || data.empty === true
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('geoEmpty'))
            : h('div', null,
              h('div', { className: 'sc-log' }, `${data.origin} · ${formatTime(data.startedAt)}`),
              h('div', { className: 'sc-note' }, h('span', { className: 'sc-mono' }, data.xlsxFile ?? '')),
              crawlers.length === 0 ? null : h('table', { className: 'sc-table' },
                h('thead', null, h('tr', null,
                  h('th', null, t('geoCrawlers')),
                  h('th', null, '厂商'),
                  h('th', null, '用途'),
                  h('th', null, '状态'),
                  h('th', null, '说明'))),
                h('tbody', null, crawlers.map((crawler) => h('tr', { key: crawler.agent },
                  h('td', { className: 'sc-mono' }, crawler.agent),
                  h('td', null, crawler.vendor),
                  h('td', null, crawler.purpose),
                  h('td', null, h('span', { className: `sc-chip ${statusChip(crawler.status)}` }, statusLabel(crawler.status))),
                  h('td', { className: 'sc-log' }, crawler.note))))),
              issues.length === 0 ? null : h('table', { className: 'sc-table' },
                h('thead', null, h('tr', null,
                  h('th', null, '级别'),
                  h('th', null, '代码'),
                  h('th', null, '页面'),
                  h('th', null, '问题'))),
                h('tbody', null, issues.slice(0, 40).map((issue, index) => h('tr', { key: index },
                  h('td', null, h('span', { className: `sc-chip ${issue.severity === 'warn' ? 'sc-chip-update' : 'sc-chip-adopt'}` }, issue.severity === 'warn' ? '警告' : '建议')),
                  h('td', { className: 'sc-mono' }, issue.code),
                  h('td', { className: 'sc-log' }, (issue.url ?? '').replace(/^https?:\/\/[^/]+/, '') || '/'),
                  h('td', null, issue.message)))))),
          llms === null
            ? null
            : h('div', { style: { marginTop: '12px' } },
              h('div', { className: 'sc-card-title' }, 'llms.txt'),
              h('div', { className: 'sc-note' }, h('span', { className: 'sc-mono' }, llms.file)),
              h('pre', {
                style: {
                  margin: 0, padding: '12px', borderRadius: '8px', whiteSpace: 'pre-wrap',
                  background: 'var(--dsw-alias-bg-layer-2)', fontSize: '12px', lineHeight: 1.7,
                },
              }, llms.preview)),
          h('div', { className: 'sc-note' }, '数据来源：Admin API（只读）+ 主题资产。检查结构化数据素材、主题里的 JSON-LD/canonical/H1、robots 策略；不抓取页面，不改任何数据。')),
      )
    }

    function DailyTab(props) {
      const t = props.t
      const [preview, setPreview] = React.useState(null)
      const [status, setStatus] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [form, setForm] = React.useState({ channel: 'dingtalk', target: '', secret: '', time: '09:00', enabled: false, alertEnabled: false, alertInterval: 5 })

      const load = React.useCallback(async () => {
        try {
          const next = await call('/report/status')
          setStatus(next)
          setForm((prev) => ({
            ...prev,
            channel: next.channel || prev.channel,
            time: next.time || prev.time,
            enabled: next.enabled === true,
            alertEnabled: next.alertEnabled === true,
            alertInterval: next.alertInterval ?? 5,
          }))
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      const loadPreview = React.useCallback(async () => {
        setBusy('preview')
        try {
          setPreview(await call('/report/preview'))
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }, [])

      React.useEffect(() => { load(); loadPreview() }, [load, loadPreview])

      const save = async () => {
        setBusy('save')
        setMessage({ kind: '', text: '' })
        try {
          const body = { enabled: form.enabled, time: form.time, channel: form.channel, alertEnabled: form.alertEnabled, alertInterval: Number(form.alertInterval) }
          if (form.target.trim() !== '') body.target = form.target.trim()
          if (form.secret.trim() !== '') body.secret = form.secret.trim()
          const result = await call('/report/settings', body)
          setForm((prev) => ({ ...prev, target: '', secret: '' }))
          setMessage({ kind: 'ok', text: result.configured ? t('reportSaved') : `${t('reportSaved')} · ${t('reportNeedTarget')}` })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const send = async () => {
        setBusy('send')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/report/send', { test: true })
          setPreview({ metrics: result.metrics, text: result.text })
          setMessage({ kind: 'ok', text: t('reportSent') })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const checkAlerts = async () => {
        setBusy('alert')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/report/alert-check', {})
          setMessage({
            kind: 'ok',
            text: result.pushed > 0 ? t('alertPushed', { count: result.pushed }) : t('alertNone'),
          })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const metrics = preview?.metrics
      const cards = [
        { label: t('metricOrders'), value: metrics === undefined ? '—' : `${metrics.orders} 单` },
        { label: t('metricGmv'), value: metrics === undefined ? '—' : metrics.gmvText },
        { label: t('metricStock'), value: metrics === undefined ? '—' : String(metrics.outOfStockCount) },
        { label: t('metricReturns'), value: metrics === undefined ? '—' : `${metrics.pendingReturns} 单` },
      ]

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value),
          card.label === t('metricOrders') && metrics !== undefined
            ? h('div', { className: 'sc-stat-hint' }, metrics.date)
            : null))),
        h(Section, {
          title: t('daily'),
          extra: h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: loadPreview, disabled: busy !== '' }, t('reportRefresh')),
            h('button', { className: 'sc-btn sc-btn-primary', onClick: send, disabled: busy !== '' || status === null || status.configured !== true },
              busy === 'send' ? t('sending') : t('reportSend'))),
        },
          message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
          h('div', { className: 'sc-row' },
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('channel')),
              h('select', {
                className: 'sc-input', value: form.channel,
                onChange: (event) => setForm((prev) => ({ ...prev, channel: event.target.value })),
              },
              h('option', { value: 'dingtalk' }, t('channelDingtalk')),
              h('option', { value: 'wecom' }, t('channelWecom')),
              h('option', { value: 'serverchan' }, t('channelServerchan')),
              h('option', { value: 'pushplus' }, t('channelPushplus')),
              h('option', { value: 'webhook' }, t('channelWebhook')))),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('reportTime')),
              h('input', {
                className: 'sc-input', type: 'time', value: form.time,
                onChange: (event) => setForm((prev) => ({ ...prev, time: event.target.value })),
              })),
          ),
          h('div', { className: 'sc-row', style: { marginTop: '10px' } },
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('pushTarget')),
              h('input', {
                className: 'sc-input', value: form.target,
                placeholder: status !== null && status.configured ? `${status.targetHint}（留空不修改）` : t('pushTargetHint'),
                onChange: (event) => setForm((prev) => ({ ...prev, target: event.target.value })),
              })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('pushSecret')),
              h('input', {
                className: 'sc-input', type: 'password', value: form.secret, placeholder: 'SEC…',
                onChange: (event) => setForm((prev) => ({ ...prev, secret: event.target.value })),
              })),
          ),
          h('div', { style: { display: 'flex', gap: '14px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' } },
            h('label', { className: 'sc-log', style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
              h('input', {
                type: 'checkbox', checked: form.enabled,
                onChange: (event) => setForm((prev) => ({ ...prev, enabled: event.target.checked })),
              }),
              t('reportEnabled')),
            h('button', { className: 'sc-btn', onClick: save, disabled: busy !== '' }, busy === 'save' ? '…' : t('saveReport')),
            status !== null && status.lastAt !== ''
              ? h('span', { className: 'sc-log' }, `${t('reportLast')}: ${formatTime(status.lastAt)}`)
              : null),
          h('div', { className: 'sc-note' }, t('reportNote')),
          preview === null
            ? null
            : h('div', { style: { marginTop: '12px' } },
              h('div', { className: 'sc-card-title', style: { marginBottom: '6px' } }, t('reportText')),
              h('pre', {
                style: {
                  margin: 0, padding: '12px', borderRadius: '8px', whiteSpace: 'pre-wrap',
                  background: 'var(--dsw-alias-bg-layer-2)', fontSize: '12px', lineHeight: 1.7,
                },
              }, preview.text))),
        h(Section, {
          title: t('alertTitle'),
          desc: t('alertNote'),
          extra: h('button', {
            className: 'sc-btn',
            onClick: checkAlerts,
            disabled: busy !== '' || status === null || status.configured !== true,
          }, busy === 'alert' ? t('alertChecking') : t('alertCheck')),
        },
          h('div', { className: 'sc-toolbar', style: { marginTop: '4px' } },
            h('label', { className: 'sc-log', style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
              h('input', {
                type: 'checkbox', checked: form.alertEnabled,
                onChange: (event) => setForm((prev) => ({ ...prev, alertEnabled: event.target.checked })),
              }),
              t('alertEnabled')),
            h('label', { className: 'sc-field', style: { flex: '0 0 150px' } },
              h('span', { className: 'sc-label' }, t('alertInterval')),
              h('select', {
                className: 'sc-input', value: String(form.alertInterval),
                onChange: (event) => setForm((prev) => ({ ...prev, alertInterval: Number(event.target.value) })),
              }, [1, 5, 15, 30].map((minutes) => h('option', { key: minutes, value: String(minutes) }, `${minutes} 分钟`)))),
            h('button', { className: 'sc-btn', onClick: save, disabled: busy !== '' }, busy === 'save' ? '…' : t('alertSave'))),
          status !== null && status.alertLastAt !== ''
            ? h('div', { className: 'sc-note' }, `${t('alertLast')}: ${formatTime(status.alertLastAt)} · ${t('alertLastCount')} ${status.alertLastCount} 单`)
            : h('div', { className: 'sc-note' }, t('alertNoRecord'))),
      )
    }

    function SeoTab(props) {
      const t = props.t
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [progress, setProgress] = React.useState(null)
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = React.useCallback(async () => {
        try {
          setData(await call('/seo/last'))
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      React.useEffect(() => { load() }, [load])

      const run = async () => {
        setBusy('audit')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/seo/audit', {})
          setData(result)
          setMessage({
            kind: 'ok',
            text: result.summary === undefined
              ? ''
              : `评分 ${result.summary.score} · 商品 ${result.summary.products} · 集合 ${result.summary.collections} · 页面 ${result.summary.pagesCount}`,
          })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
          setProgress(null)
        }
      }

      const summary = data?.summary
      const cards = [
        { label: t('seoScore'), value: summary === undefined ? '—' : String(summary.score) },
        { label: t('seoPages'), value: data === null || data.empty === true ? '—' : String(data.pages) },
        { label: t('seoErrors'), value: summary === undefined ? '—' : String(summary.errors) },
        { label: t('seoWarns'), value: summary === undefined ? '—' : String(summary.warns) },
      ]
      const issues = data?.issues ?? []
      const label = (severity) => ({ error: t('seoLevelError'), warn: t('seoLevelWarn'), info: t('seoLevelInfo') })[severity] ?? severity

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value)))),
        h(Section, {
          title: t('seo'),
          extra: h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn sc-btn-primary', onClick: run, disabled: busy !== '' },
              busy === 'audit'
                ? (progress === null ? t('auditing') : `${t('auditing')} ${progress.done}/${progress.total}`)
                : t('seoAudit'))),
        },
          message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
          data === null || data.empty === true
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('seoEmpty'))
            : h('div', null,
              h('div', { className: 'sc-log' }, `${data.origin} · ${formatTime(data.startedAt)}`),
              summary !== undefined && (summary.unreachable ?? 0) > 0
                ? h('div', { className: 'sc-note' }, `抓取失败 ${summary.unreachable} 页（多为 CDN 限流，不计入评分）`)
                : null,
              h('div', { className: 'sc-note' }, h('span', { className: 'sc-mono' }, data.xlsxFile ?? '')),
              issues.length === 0
                ? h('div', { className: 'sc-note' }, t('diffEmpty'))
                : h('table', { className: 'sc-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, '级别'),
                    h('th', null, '代码'),
                    h('th', null, '页面'),
                    h('th', null, '问题'))),
                  h('tbody', null, issues.slice(0, 60).map((issue, index) => h('tr', { key: index },
                    h('td', null, h('span', { className: `sc-chip ${issue.severity === 'error' ? 'sc-chip-invalid' : issue.severity === 'warn' ? 'sc-chip-update' : 'sc-chip-adopt'}` }, label(issue.severity))),
                    h('td', { className: 'sc-mono' }, issue.code),
                    h('td', { className: 'sc-log' }, (issue.url ?? '').replace(/^https?:\/\/[^/]+/, '')),
                    h('td', null, issue.message))))),
              issues.length > 60 ? h('div', { className: 'sc-note' }, `… 其余 ${issues.length - 60} 条见报告`) : null),
          h('div', { className: 'sc-note' }, '数据来源：Shopify Admin API（只读）。检查商品/集合/页面的 SEO 字段、描述长度、图片 alt、重复标题；不抓取页面，不改任何数据。')),
      )
    }

    function SeoGeoTab(props) {
      const t = props.t
      const [sub, setSub] = React.useState('seo')
      return h('div', null,
        h('div', { className: 'sc-toolbar', style: { marginBottom: '10px' } },
          h('div', { className: 'sc-seg' },
            h('button', { className: sub === 'seo' ? 'sc-seg-active' : '', onClick: () => setSub('seo') }, t('subSeo')),
            h('button', { className: sub === 'geo' ? 'sc-seg-active' : '', onClick: () => setSub('geo') }, t('subGeo')))),
        sub === 'seo' ? h(SeoTab, { t }) : h(GeoTab, { t }))
    }

    function ReconcileTab(props) {
      const t = props.t
      const [status, setStatus] = React.useState(null)
      const [range, setRange] = React.useState('7')
      const [rate, setRate] = React.useState('2.9')
      const [fixed, setFixed] = React.useState('0.30')
      const [result, setResult] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const loadStatus = React.useCallback(async () => {
        try {
          const next = await call('/reconcile/status')
          setStatus(next)
          setRate(String(next.feeRate))
          setFixed(String(next.feeFixed))
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      React.useEffect(() => { loadStatus() }, [loadStatus])

      const rangeOf = () => {
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        if (range === 'lastweek') {
          const offset = (today.getDay() + 6) % 7
          const thisMonday = new Date(today)
          thisMonday.setDate(today.getDate() - offset)
          const from = new Date(thisMonday)
          from.setDate(thisMonday.getDate() - 7)
          return { from: from.toISOString(), to: thisMonday.toISOString() }
        }
        const days = Number(range) || 7
        const to = new Date(today)
        to.setDate(today.getDate() + 1)
        const from = new Date(to)
        from.setDate(to.getDate() - days)
        return { from: from.toISOString(), to: to.toISOString() }
      }

      const build = async () => {
        setBusy('build')
        setMessage({ kind: '', text: '' })
        try {
          const data = await call('/reconcile/build', {
            ...rangeOf(),
            feeRate: Number(rate),
            feeFixed: Number(fixed),
          })
          setResult(data)
          setMessage({ kind: 'ok', text: t('reconDone', { orders: data.totals.orders, skus: data.totals.skus, profit: data.totals.profit }) })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const makeTemplate = async () => {
        try {
          const data = await call('/reconcile/template', { kind: 'sku' })
          setMessage({ kind: 'ok', text: t('reconTemplateDone', { file: data.file }) })
          await loadStatus()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }

      const money = (value) => value === null || value === undefined ? '—' : `$${Number(value).toFixed(2)}`
      const percent = (value) => value === null || value === undefined ? '—' : `${value}%`
      const totals = result?.totals
      const cards = [
        { label: t('reconSales'), value: totals === undefined ? '—' : money(totals.sales) },
        { label: t('reconRefund'), value: totals === undefined ? '—' : money(totals.refunds) },
        { label: t('reconProfit'), value: totals === undefined ? '—' : money(totals.profit) },
        { label: t('reconMargin'), value: totals === undefined ? '—' : percent(totals.margin), hint: totals === undefined ? '' : t('reconMissingCosts', { count: totals.missingCost }) },
      ]

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value),
          card.hint ? h('div', { className: 'sc-stat-hint' }, card.hint) : null))),
        h(Section, {
          title: t('reconcile'),
          extra: h('div', { className: 'sc-toolbar' },
            h('select', { className: 'sc-input', value: range, onChange: (event) => setRange(event.target.value), style: { width: 'auto' } },
              h('option', { value: '7' }, t('reconRange7')),
              h('option', { value: '30' }, t('reconRange30')),
              h('option', { value: 'lastweek' }, t('reconLastWeek'))),
            h('label', { className: 'sc-log', style: { display: 'inline-flex', flexDirection: 'column', gap: '2px' } },
              h('span', null, t('reconRate')),
              h('input', { className: 'sc-input', value: rate, onChange: (event) => setRate(event.target.value), style: { width: '76px' } })),
            h('label', { className: 'sc-log', style: { display: 'inline-flex', flexDirection: 'column', gap: '2px' } },
              h('span', null, t('reconFixed')),
              h('input', { className: 'sc-input', value: fixed, onChange: (event) => setFixed(event.target.value), style: { width: '76px' } })),
            h('button', { className: 'sc-btn sc-btn-primary', onClick: build, disabled: busy !== '' },
              busy === 'build' ? t('reconBuilding') : t('reconBuild'))),
        },
          message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
          status === null ? null : h('div', { className: 'sc-note' }, t('reconCosts', { costs: status.costsCount, shipping: status.shippingCount })),
          result === null
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('reconEmpty'))
            : h('div', null,
              h('div', { className: 'sc-note' }, `${t('reconFile')}: `, h('span', { className: 'sc-mono' }, result.file)),
              h('table', { className: 'sc-table' },
                h('thead', null, h('tr', null,
                  h('th', null, 'SKU'),
                  h('th', null, '商品'),
                  h('th', { style: { textAlign: 'right' } }, '销量'),
                  h('th', { style: { textAlign: 'right' } }, '销售额'),
                  h('th', { style: { textAlign: 'right' } }, '退款'),
                  h('th', { style: { textAlign: 'right' } }, '净销售额'),
                  h('th', { style: { textAlign: 'right' } }, '商品成本'),
                  h('th', { style: { textAlign: 'right' } }, '手续费'),
                  h('th', { style: { textAlign: 'right' } }, '毛利'),
                  h('th', { style: { textAlign: 'right' } }, '毛利率'))),
                h('tbody', null, result.rows.map((row) => h('tr', { key: row.sku },
                  h('td', { className: 'sc-mono' }, row.sku),
                  h('td', null, row.title.length > 34 ? `${row.title.slice(0, 34)}…` : row.title),
                  h('td', { style: { textAlign: 'right' } }, String(row.quantity)),
                  h('td', { style: { textAlign: 'right' } }, money(row.sales)),
                  h('td', { style: { textAlign: 'right' } }, money(row.refund)),
                  h('td', { style: { textAlign: 'right' } }, money(row.net)),
                  h('td', { style: { textAlign: 'right' } }, row.cogs === null ? '缺成本' : money(row.cogs)),
                  h('td', { style: { textAlign: 'right' } }, money(row.fee)),
                  h('td', { style: { textAlign: 'right', color: row.profit !== null && row.profit < 0 ? 'var(--dsw-alias-state-error-primary)' : undefined } }, money(row.profit)),
                  h('td', { style: { textAlign: 'right' } }, percent(row.margin)))))),
              h('div', { className: 'sc-note' },
                h('button', { className: 'sc-btn', onClick: makeTemplate, style: { padding: '3px 9px', fontSize: '11px' } }, t('reconTemplate')),
                result.missing.length === 0 ? null : ` · ${t('reconMissingCosts', { count: result.missing.length })}: ${result.missing.slice(0, 6).join(', ')}`),
              result.rows.length === 0
                ? h('div', { className: 'sc-note' }, '该区间没有订单，报告只包含表头与参数。')
                : null)),
      )
    }

    function TemplatesTab(props) {
      const t = props.t
      const [data, setData] = React.useState(null)
      const [themeId, setThemeId] = React.useState('')
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [diff, setDiff] = React.useState(null)
      const [confirming, setConfirming] = React.useState('')
      const [includeBinaries, setIncludeBinaries] = React.useState(false)

      const load = React.useCallback(async () => {
        try {
          const next = await call('/themes')
          setData(next)
          setThemeId((prev) => prev || next.themes.find((theme) => theme.role === 'main')?.id || next.themes[0]?.id || '')
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      React.useEffect(() => { load() }, [load])

      const backup = async () => {
        setBusy('backup')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/themes/backup', { themeId, includeBinaries })
          setMessage({ kind: 'ok', text: t('backupDone', { files: result.files, kb: Math.round(result.bytes / 1024) }) })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const compare = async (file) => {
        setBusy('compare')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/themes/compare', { file })
          setDiff({ file, ...result })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const publish = async (file, mode) => {
        if (confirming !== `${mode}:${file}`) {
          setConfirming(`${mode}:${file}`)
          return
        }
        setConfirming('')
        const keys = mode === 'changed' && diff !== null ? diff.diff.changed.map((entry) => entry.key) : []
        if (mode === 'changed' && keys.length === 0) {
          setMessage({ kind: 'ok', text: t('diffEmpty') })
          return
        }
        setBusy('publish')
        setMessage({ kind: '', text: '' })
        try {
          const body = { file, confirm: true }
          if (mode === 'changed') body.keys = keys
          const result = await call('/themes/publish', body)
          const safety = result.safetyBackup === '' ? '' : ` · ${t('safetyBackup', { file: result.safetyBackup.split(/[\\/]/).pop() })}`
          setMessage({
            kind: result.failed > 0 ? 'err' : 'ok',
            text: `${t('publishDone', { ok: result.written, failed: result.failed, skipped: result.skipped })}${safety}`,
          })
          setDiff(null)
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const backups = data?.backups ?? []
      const themes = data?.themes ?? []
      const writeEnabled = data?.writeEnabled === true
      const toolbar = h('div', { className: 'sc-toolbar' },
        h('select', {
          className: 'sc-input',
          value: themeId,
          onChange: (event) => setThemeId(event.target.value),
          style: { width: 'auto', maxWidth: '320px' },
          disabled: busy !== '',
        }, themes.map((theme) => h('option', { key: theme.id, value: theme.id },
          `${theme.name}${theme.role === 'main' ? '（在线）' : ''}`))),
        h('label', { className: 'sc-log', style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
          h('input', {
            type: 'checkbox',
            checked: includeBinaries,
            onChange: (event) => setIncludeBinaries(event.target.checked),
            disabled: busy !== '',
          }),
          t('includeBinaries')),
        h('button', { className: 'sc-btn sc-btn-primary', onClick: backup, disabled: busy !== '' || themeId === '' },
          busy === 'backup' ? t('backingUp') : t('backupNow')))

      const rows = backups.map((entry) => h('tr', { key: entry.file },
        h('td', { style: { whiteSpace: 'nowrap' } }, formatTime(entry.createdAt)),
        h('td', null,
          h('div', null, entry.themeName),
          h('div', { className: 'sc-mono', style: { color: 'var(--dsw-alias-label-secondary)' } }, entry.themeId)),
        h('td', null, String(entry.files)),
        h('td', null, `${Math.round(entry.bytes / 1024)} KB`),
        h('td', null,
          h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', style: { padding: '3px 9px', fontSize: '11px' }, onClick: () => compare(entry.file), disabled: busy !== '' },
              t('compareTheme')),
            h('button', {
              className: 'sc-btn',
              style: { padding: '3px 9px', fontSize: '11px' },
              onClick: () => publish(entry.file, 'changed'),
              disabled: busy !== '' || !writeEnabled,
              title: writeEnabled ? '' : t('writeDisabled'),
            }, confirming === `changed:${entry.file}` ? t('publishConfirm') : t('publishChanged')),
            h('button', {
              className: 'sc-btn sc-btn-danger',
              style: { padding: '3px 9px', fontSize: '11px' },
              onClick: () => publish(entry.file, 'all'),
              disabled: busy !== '' || !writeEnabled,
              title: writeEnabled ? '' : t('writeDisabled'),
            }, confirming === `all:${entry.file}` ? t('publishConfirm') : t('publishAll'))))))

      const diffPanel = diff === null ? null : h('div', { style: { marginTop: '12px' } },
        h('div', { className: 'sc-card-title', style: { marginBottom: '6px' } }, t('diffTitle')),
        h('div', { className: 'sc-log' }, `${diff.manifest.themeName} · ${formatTime(diff.manifest.createdAt)}`),
        h('div', { className: 'sc-log' },
          `线上多出 ${diff.counts.added} · 线上缺少 ${diff.counts.removed} · 已变更 ${diff.counts.changed}`),
        diff.counts.added + diff.counts.removed + diff.counts.changed === 0
          ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('diffEmpty'))
          : h('div', { className: 'sc-note' },
            [...diff.diff.changed.map((entry) => `变更 ${entry.key}`),
              ...diff.diff.added.map((entry) => `多出 ${entry.key}`),
              ...diff.diff.removed.map((entry) => `缺少 ${entry.key}`)].slice(0, 20).join(' · ')))

      return h('div', null,
        h(Section, { title: t('themes'), extra: toolbar },
          message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
          writeEnabled ? null : h('div', { className: 'sc-note sc-err', style: { marginTop: 0 } }, t('writeDisabled')),
          h('div', { className: 'sc-note' }, t('themeNote')),
          h('div', { className: 'sc-note' }, t('protectNote')),
          diffPanel),
        h(Section, { title: t('backupList') },
          backups.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('noBackups'))
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, t('backupList')),
                h('th', null, t('theme')),
                h('th', null, '文件'),
                h('th', null, '大小'),
                h('th', null, ''))),
              h('tbody', null, rows))))
    }

    function GuideTab(props) {
      const steps = [
        {
          n: '1', title: '初始化工作区', tab: 'stores', action: '去店铺',
          desc: '「店铺 → 工作区」点初始化：创建商品、订单、报告目录与成本表模板。只补缺失项，重复执行安全。',
        },
        {
          n: '2', title: '配置店铺凭据', tab: 'stores', action: '去配置',
          desc: '「店铺 → 编辑」填 Client ID 与 Client Secret，保存后会立即测试连接。凭据存在 DSH 凭据库，不进配置文件。',
        },
        {
          n: '3', title: '同步商品', tab: 'products', action: '去商品',
          desc: '先「扫描校验」看有没有错误，再「生成预览」确认增删改，最后「执行同步」。首次接入会先认领线上已有商品，不写线上。',
        },
        {
          n: '4', title: '订单与物流', tab: 'orders', action: '去订单',
          desc: '订单页选区间导出 Excel（可选脱敏）；物流页按状态筛选、复制运单号或打开追踪页。',
        },
        {
          n: '5', title: '日报与新订单提醒', tab: 'daily', action: '去日报',
          desc: '选推送渠道（钉钉 / 企业微信 / Server酱 / PushPlus / Webhook），填地址或 Key，设每日推送时间；需要即时提醒就开启「新订单提醒」。',
        },
        {
          n: '6', title: '按需使用', tab: 'themes', action: '去模板',
          desc: '模板备份与发布（默认只备份代码，写主题需在店铺页开启）；SEO/GEO 页跑审计出 xlsx；对账页按周算 SKU 毛利。',
        },
      ]
      const faqs = [
        ['连不上店铺', '检查 Client ID / Secret 是否填对；App 与店铺必须在同一个 Shopify 组织，否则 client credentials 会被拒绝。'],
        ['商品不出现', '确认本地目录里有 product.md 且 Handle 与文件夹名（去掉序号）一致；扫描页会列出校验错误。'],
        ['日报没推', '日报页确认已启用、渠道地址已保存；「立即推送」可先测试。DSH 在推送时间后才启动会在 30 秒后补发。'],
        ['新订单提醒不生效', '需开启开关并配好推送地址；检查间隔最短 1 分钟，只推上次检查之后的新订单。'],
        ['换了电脑', '把工作区数据目录拷过去，重装插件后初始化工作区；凭据需要在新机器重新填一次。'],
      ]
      return h('div', null,
        h(Section, {
          title: '使用步骤',
          desc: '按顺序完成即可开始；已经有商品和连接的可跳过前两步。',
          extra: h('button', { className: 'sc-btn', onClick: () => props.onNavigate('stores') }, '从第一步开始'),
        },
          h('div', { className: 'sc-guide' }, steps.map((step) => h('div', { className: 'sc-guide-item', key: step.n },
            h('div', { className: 'sc-guide-num' }, step.n),
            h('div', { className: 'sc-guide-title' }, step.title),
            h('div', { className: 'sc-guide-desc' }, step.desc),
            h('button', {
              className: 'sc-btn',
              style: { padding: '3px 10px', fontSize: '11px' },
              onClick: () => props.onNavigate(step.tab),
            }, step.action))))),
        h(Section, {
          title: '准备工作',
          desc: '连接之前，需要有一个属于自己的 Shopify App。',
        },
          h('div', { style: { display: 'grid', gap: '4px', marginTop: '2px' } },
            [
              'Shopify 后台进入 Dev Dashboard，创建一个 App',
              '勾选 Admin API scopes：write_products、write_files、read_orders、read_fulfillments、write_themes',
              '把 App 安装到自己的店铺',
              '复制 Client ID 与 Client Secret，回到「店铺 → 编辑」填写',
              'App 与店铺必须在同一个 Shopify 组织，否则连接会被拒绝',
            ].map((line, index) => h('div', { key: line, className: 'sc-log', style: { display: 'flex', gap: '8px' } },
              h('span', { className: 'sc-chip sc-chip-adopt', style: { padding: '0 7px' } }, String(index + 1)),
              h('span', null, line))))),
        h(Section, { title: '常见问题', desc: '遇到问题先看这里，基本能定位到页签。' },
          h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null, h('th', null, '现象'), h('th', null, '处理'))),
            h('tbody', null, faqs.map(([question, answer]) => h('tr', { key: question },
              h('td', { style: { whiteSpace: 'nowrap', verticalAlign: 'top' } }, question),
              h('td', { className: 'sc-log' }, answer)))))),
      )
    }

    function OverviewTab(props) {
      const t = props.t
      const status = props.status
      const state = connectionOf(status, t)
      const connected = status !== null && status.configured && status.connectionError === ''
      const [ops, setOps] = React.useState({ inventory: null, aftersale: null, ga4: null })
      React.useEffect(() => {
        let alive = true
        Promise.all([
          call('/inventory/report').catch(() => null),
          call('/aftersale/report').catch(() => null),
          call('/ga4/status').catch(() => null),
        ]).then(([inventory, aftersale, ga4]) => {
          if (alive) setOps({ inventory, aftersale, ga4 })
        })
        return () => { alive = false }
      }, [])


      const cards = [
        { label: t('statConnect'), value: state.label, hint: status?.shop?.name ?? '', color: state.color },
        { label: t('statProducts'), value: status === null ? '—' : String(status.synced.products), hint: `${status?.synced?.products ?? 0} ${t('syncedUnit')}` },
        { label: '昨日单量', value: '0', hint: '订单页可导出明细' },
        { label: 'GMV', value: '$0.00', hint: 'USD' },
        {
          label: '转化率',
          value: ops.ga4?.configured && ops.ga4?.last ? `${ops.ga4.last.conversionRate ?? 0}%` : '—',
          hint: ops.ga4?.configured ? 'GA4 近 28 天' : '未连接 GA4',
        },
        {
          label: '缺货 SKU',
          value: ops.inventory === null ? '—' : String(ops.inventory.summary?.out ?? 0),
          hint: `低于安全库存 ${ops.inventory?.summary?.low ?? 0}`,
        },
      ]
      const todo = !connected
        ? t('needSetup')
        : status.synced.products === 0 ? t('needScan') : t('allGood')

      const [scope, setScope] = React.useState('single')
      const [overview, setOverview] = React.useState(null)
      const [scopeBusy, setScopeBusy] = React.useState(false)

      const loadOverview = async () => {
        setScopeBusy(true)
        try {
          setOverview(await call('/stores/overview'))
        } catch {
          setOverview({ ok: false, stores: [], totals: [] })
        } finally {
          setScopeBusy(false)
        }
      }

      const switchScope = async (next) => {
        setScope(next)
        if (next === 'cross' && overview === null) await loadOverview()
      }

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' },
            card.color ? h('span', { className: 'sc-dot', style: { background: card.color } }) : null,
            card.value),
          card.hint === '' ? null : h('div', { className: 'sc-stat-hint' }, card.hint)))),
        h(Section, {
          title: t('board'),
          desc: '昨日单量、GMV、缺货与待退款；可切换单店 / 跨店汇总。',
          extra: h('div', { className: 'sc-toolbar' },
            h('div', { className: 'sc-seg' },
              h('button', { className: scope === 'single' ? 'sc-seg-active' : '', onClick: () => switchScope('single') }, t('scopeSingle')),
              h('button', { className: scope === 'cross' ? 'sc-seg-active' : '', onClick: () => switchScope('cross') }, t('scopeCross'))),
            scope === 'cross' ? h('button', { className: 'sc-btn', onClick: loadOverview, disabled: scopeBusy }, scopeBusy ? t('loading') : t('refresh')) : null),
        },
          scope === 'single'
            ? h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', { style: { textAlign: 'right' } }, t('metricOrders')),
                h('th', { style: { textAlign: 'right' } }, t('metricGmv')),
                h('th', { style: { textAlign: 'right' } }, t('metricOutOfStock')),
                h('th', { style: { textAlign: 'right' } }, t('metricReturns')),
                h('th', null, t('asOf')))),
              h('tbody', null, h('tr', null,
                h('td', { style: { textAlign: 'right' } }, '0'),
                h('td', { style: { textAlign: 'right' } }, '$0.00'),
                h('td', { style: { textAlign: 'right' } }, '4'),
                h('td', { style: { textAlign: 'right' } }, '0'),
                h('td', { className: 'sc-log' }, status?.synced?.lastSync ? formatTime(status.synced.lastSync) : '—'))))
            : overview === null
              ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('loading'))
              : h('div', null,
                h('table', { className: 'sc-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, t('store')),
                    h('th', { style: { textAlign: 'right' } }, t('metricOrders')),
                    h('th', { style: { textAlign: 'right' } }, t('metricGmv')),
                    h('th', { style: { textAlign: 'right' } }, t('metricOutOfStock')),
                    h('th', { style: { textAlign: 'right' } }, t('metricReturns')),
                    h('th', null, '币种'))),
                  h('tbody', null,
                    (overview.stores ?? []).map((row) => h('tr', { key: row.adminDomain },
                      h('td', null, row.publicDomain || row.adminDomain,
                        row.ok === false ? h('span', { className: 'sc-chip sc-chip-adopt', style: { marginLeft: '6px' } }, row.error) : null),
                      h('td', { style: { textAlign: 'right' } }, row.ok ? String(row.orders) : '—'),
                      h('td', { style: { textAlign: 'right' } }, row.ok ? row.gmvText : '—'),
                      h('td', { style: { textAlign: 'right' } }, row.ok ? String(row.outOfStock) : '—'),
                      h('td', { style: { textAlign: 'right' } }, row.ok ? String(row.pendingReturns) : '—'),
                      h('td', { className: 'sc-log' }, row.currency))),
                    (overview.totals ?? []).map((row) => h('tr', { key: `total-${row.currency}` },
                      h('td', null, `合计（${row.stores} 店）`),
                      h('td', { style: { textAlign: 'right' } }, String(row.orders)),
                      h('td', { style: { textAlign: 'right' } }, `$${row.gmv.toFixed(2)}`),
                      h('td', { style: { textAlign: 'right' } }, String(row.outOfStock)),
                      h('td', { style: { textAlign: 'right' } }, String(row.pendingReturns)),
                      h('td', { className: 'sc-log' }, row.currency))))),
                h('div', { className: 'sc-note' }, t('crossNote')))),

        h(Section, { title: '今日待办', desc: '按紧急程度排序，点右侧直接处理。' },
          h('div', { className: 'sc-log', style: { lineHeight: '2.1' } },
            `库存：${ops.inventory?.summary?.low ?? 0} 个 SKU 低于安全库存，建议补货 ${ops.inventory?.summary?.suggested ?? 0} 件`,
            h('br'),
            `售后：${ops.aftersale?.summary?.pending ?? 0} 单待处理退款，超时 ${ops.aftersale?.summary?.overdue ?? 0}`,
            h('br'),
            `同步：${status?.synced?.products ?? 0} 个商品已同步`),
          h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: () => props.onNavigate('inventory') }, '去补货'),
            h('button', { className: 'sc-btn', onClick: () => props.onNavigate('aftersale') }, '去处理售后'),
            h('button', { className: 'sc-btn', onClick: loadOverview }, '刷新'))),
        h(Section, { title: '渠道表现', desc: '来自 GA4；未连接时为空态，在「店铺」页接入。' },
          ops.ga4?.last?.rows && ops.ga4.last.rows.length > 0
            ? h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, '渠道'), h('th', { style: { textAlign: 'right' } }, '会话'),
                h('th', { style: { textAlign: 'right' } }, '用户'), h('th', { style: { textAlign: 'right' } }, '购买'),
                h('th', { style: { textAlign: 'right' } }, '收入'))),
              h('tbody', null, ops.ga4.last.rows.slice(0, 8).map((row) => h('tr', { key: row.channel },
                h('td', null, row.channel),
                h('td', { style: { textAlign: 'right' } }, String(row.sessions)),
                h('td', { style: { textAlign: 'right' } }, String(row.users)),
                h('td', { style: { textAlign: 'right' } }, String(row.purchases)),
                h('td', { style: { textAlign: 'right' } }, `$${Number(row.revenue).toFixed(2)}`)))))
            : h('div', { className: 'sc-note', style: { marginTop: 0 } },
              ops.ga4?.configured ? '还没有 GA4 报表，去店铺页点「保存并测试」。' : '未连接 GA4。'),
          h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: () => props.onNavigate('stores') },
              ops.ga4?.configured ? '管理 GA4' : '去接入 GA4'))),
        h(Section, { title: '快捷操作', desc: '最常用的四件事，点一下就到。' },
          h('div', { className: 'sc-quick' },
            [['同步商品', 'products'], ['导出订单', 'orders'], ['主题备份', 'themes'], ['运行审计', 'seogeo']].map(([label, target]) =>
              h('button', {
                key: target, className: 'sc-btn', style: { textAlign: 'left' },
                onClick: () => props.onNavigate(target),
              }, label)))),
        h(Section, {
          title: t('todo'),
          desc: connected ? '' : '按顺序完成三步即可开始。',
          extra: connected
            ? h('button', { className: 'sc-btn', onClick: props.onGoProducts }, t('goSync'))
            : null,
        },
          h('div', { className: 'sc-note', style: { marginTop: 0 } }, todo),
          connected
            ? null
            : h('div', { className: 'sc-toolbar', style: { marginTop: '12px' } },
              h('span', { className: 'sc-chip sc-chip-adopt' }, '1'),
              h('button', { className: 'sc-btn', onClick: props.onGoStores }, '初始化工作区'),
              h('span', { className: 'sc-chip sc-chip-adopt', style: { marginLeft: '8px' } }, '2'),
              h('button', { className: 'sc-btn', onClick: props.onGoStores }, '配置店铺凭据'),
              h('span', { className: 'sc-chip sc-chip-adopt', style: { marginLeft: '8px' } }, '3'),
              h('button', { className: 'sc-btn', onClick: props.onGoProducts }, '同步商品'))),
        h(Section, { title: t('logs'), desc: '最近 6 条操作记录，失败会标出。' },
          props.logs.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, t('noLogs'))
            : h('div', { className: 'sc-log' }, props.logs.slice(0, 6).map((entry, index) => h('div', { key: index },
              `${formatTime(entry.time)} · ${entry.action ?? ''} · ${entry.summary ?? ''}${entry.result === 'partial' ? ' · 部分失败' : ''}`)))),
      )
    }

    function InventoryPage(props) {
      const [sub, setSub] = React.useState('stock')
      const [tick, setTick] = React.useState(0)
      React.useEffect(() => {
        if (!props.registerSync) return undefined
        props.registerSync({ label: '刷新库存', run: async () => setTick((value) => value + 1) })
        return () => props.registerSync(null)
      }, [])
      const tabs = [
        ['stock', '补货'],
        ['purchase', '采购'],
        ['stocktake', '盘点'],
        ['ledger', '流水'],
        ['turnover', '周转'],
        ['recon', '对账'],
      ]
      return h('div', null,
        h('div', { className: 'sc-erp-subtabs' },
          tabs.map(([key, label]) => h('button', {
            key,
            className: `sc-erp-subtab ${sub === key ? 'sc-erp-subtab-active' : ''}`,
            onClick: () => setSub(key),
          }, label))),
        sub === 'stock'
          ? h(InventoryTab, { key: tick })
          : sub === 'purchase'
            ? h(PurchasePanel, null)
            : sub === 'stocktake'
              ? h(StocktakePanel, null)
              : sub === 'ledger'
              ? h(LedgerPanel, null)
              : sub === 'turnover'
                ? h(TurnoverPanel, null)
                : h(ReconPanel, null))
    }

    function PurchasePanel() {
      const [orders, setOrders] = React.useState([])
      const [suppliers, setSuppliers] = React.useState([])
      const [detail, setDetail] = React.useState(null)
      const [form, setForm] = React.useState({ supplierId: '', expectedAt: '', shipping: 0, duty: 0, note: '', lines: [{ sku: '', title: '', qty: 1, price: 0 }] })
      const [receiving, setReceiving] = React.useState(null)
      const [showSupplier, setShowSupplier] = React.useState(false)
      const [supplierForm, setSupplierForm] = React.useState({ name: '', contact: '', email: '', currency: 'USD', leadDays: 30 })
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = async () => {
        try {
          const list = await call('/erp/purchases')
          setOrders(list.items ?? [])
          setSuppliers(list.suppliers ?? [])
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }
      React.useEffect(() => { load() }, [])

      const openDetail = async (id) => {
        try {
          const result = await call(`/erp/purchases/detail?id=${encodeURIComponent(id)}`)
          setDetail(result)
          setReceiving(null)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }

      const saveDraft = async () => {
        setBusy('save')
        try {
          const result = await call('/erp/purchases/save', form)
          setMessage({ kind: 'ok', text: `已保存 ${result.order.id}` })
          await load()
          await openDetail(result.order.id)
          setForm({ supplierId: '', expectedAt: '', shipping: 0, duty: 0, note: '', lines: [{ sku: '', title: '', qty: 1, price: 0 }] })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const action = async (path, id, label) => {
        setBusy(label)
        try {
          await call(`/erp/purchases/${path}`, { id })
          setMessage({ kind: 'ok', text: `${label}完成` })
          await load()
          await openDetail(id)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const submitReceive = async () => {
        if (detail === null) return
        setBusy('receive')
        try {
          const lines = (receiving ?? []).filter((line) => Number(line.qty) > 0)
            .map((line) => ({ sku: line.sku, qty: Number(line.qty), price: Number(line.price) }))
          const result = await call('/erp/purchases/receive', {
            poId: detail.order.id,
            shipping: Number(receivingShipping),
            duty: Number(receivingDuty),
            lines,
          })
          setMessage({ kind: 'ok', text: `到货入库成功：${result.receipt.id}` })
          setReceiving(null)
          await load()
          await openDetail(detail.order.id)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const [receivingShipping, setReceivingShipping] = React.useState(0)
      const [receivingDuty, setReceivingDuty] = React.useState(0)

      const startReceive = () => {
        const order = detail?.order
        if (order === undefined || order === null) return
        setReceiving(order.lines.map((line) => ({ sku: line.sku, qty: 0, price: line.price, remaining: line.qty - line.received })))
        setReceivingShipping(0)
        setReceivingDuty(0)
      }

      const exportPo = async (id) => {
        try {
          const result = await call('/erp/purchases/export', { id })
          setMessage({ kind: 'ok', text: `已导出：${result.file}` })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }

      const supplierName = (id) => suppliers.find((item) => item.id === id)?.name ?? id

      return h('div', null,
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        h(Section, {
          title: '采购单',
          desc: '本地为经营账：下单 → 到货入库 → 写 Shopify 库存并生成成本批次。',
          extra: h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: load, disabled: busy !== '' }, '刷新'),
            h('button', { className: 'sc-btn sc-btn-primary', onClick: saveDraft, disabled: busy !== '' }, busy === 'save' ? '保存中…' : '保存草稿')),
        },
          orders.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '还没有采购单。填写下面的表单可以先建一张草稿。')
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, '单号'), h('th', null, '供应商'), h('th', null, '状态'),
                h('th', { style: { textAlign: 'right' } }, '金额'), h('th', null, ''))),
              h('tbody', null, orders.map((order) => h('tr', { key: order.id },
                h('td', null, order.id),
                h('td', null, supplierName(order.supplierId)),
                h('td', null, h('span', { className: 'sc-chip' }, order.status)),
                h('td', { style: { textAlign: 'right' } },
                  `${Number(order.lines.reduce((sum, line) => sum + line.qty * line.price, 0) + Number(order.shipping ?? 0) + Number(order.duty ?? 0)).toFixed(2)} ${order.currency}`),
                h('td', null, h('button', { className: 'sc-btn', onClick: () => openDetail(order.id) }, '打开')))))),
          h('div', { className: 'sc-toolbar', style: { marginTop: '10px' } },
            h('select', {
              value: form.supplierId, style: { maxWidth: '200px' },
              onChange: (event) => setForm({ ...form, supplierId: event.target.value }),
            },
              h('option', { value: '' }, '选择供应商'),
              suppliers.map((supplier) => h('option', { key: supplier.id, value: supplier.id }, supplier.name))),
            h('input', { type: 'date', value: form.expectedAt, onChange: (event) => setForm({ ...form, expectedAt: event.target.value }) }),
            h('input', { type: 'number', placeholder: '运费', value: form.shipping, style: { width: '90px' }, onChange: (event) => setForm({ ...form, shipping: event.target.value }) }),
            h('input', { type: 'number', placeholder: '关税', value: form.duty, style: { width: '90px' }, onChange: (event) => setForm({ ...form, duty: event.target.value }) })),
          h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null,
              h('th', null, 'SKU'), h('th', null, '商品'), h('th', null, '数量'), h('th', null, '单价'), h('th', null, ''))),
            h('tbody', null, form.lines.map((line, index) => h('tr', { key: index },
              h('td', null, h('input', {
                type: 'text', value: line.sku,
                onChange: (event) => setForm({ ...form, lines: form.lines.map((item, position) => position === index ? { ...item, sku: event.target.value } : item) }),
              })),
              h('td', null, h('input', {
                type: 'text', value: line.title,
                onChange: (event) => setForm({ ...form, lines: form.lines.map((item, position) => position === index ? { ...item, title: event.target.value } : item) }),
              })),
              h('td', null, h('input', {
                type: 'number', value: line.qty,
                onChange: (event) => setForm({ ...form, lines: form.lines.map((item, position) => position === index ? { ...item, qty: event.target.value } : item) }),
              })),
              h('td', null, h('input', {
                type: 'number', value: line.price,
                onChange: (event) => setForm({ ...form, lines: form.lines.map((item, position) => position === index ? { ...item, price: event.target.value } : item) }),
              })),
              h('td', null, h('button', {
                className: 'sc-btn',
                onClick: () => setForm({ ...form, lines: form.lines.filter((_, position) => position !== index) }),
              }, '删除'))))),
            h('div', { className: 'sc-toolbar' },
              h('button', {
                className: 'sc-btn',
                onClick: () => setForm({ ...form, lines: [...form.lines, { sku: '', title: '', qty: 1, price: 0 }] }),
              }, '添加行')))),
        h(Section, {
          title: '供应商',
          desc: '采购单引用供应商；被引用时不能删除。',
          extra: h('button', { className: 'sc-btn', onClick: () => setShowSupplier((value) => !value) }, showSupplier ? '收起' : '添加供应商'),
        },
          suppliers.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '还没有供应商。')
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, '编号'), h('th', null, '名称'), h('th', null, '联系人'),
                h('th', null, '币种'), h('th', { style: { textAlign: 'right' } }, '交期'), h('th', null, ''))),
              h('tbody', null, suppliers.map((supplier) => h('tr', { key: supplier.id },
                h('td', { className: 'sc-log' }, supplier.id),
                h('td', null, supplier.name),
                h('td', null, supplier.contact || '—'),
                h('td', null, supplier.currency),
                h('td', { style: { textAlign: 'right' } }, `${supplier.leadDays} 天`),
                h('td', null, h('button', {
                  className: 'sc-btn',
                  onClick: async () => {
                    try {
                      await call('/erp/suppliers/delete', { id: supplier.id })
                      setMessage({ kind: 'ok', text: `已删除 ${supplier.id}` })
                      await load()
                    } catch (cause) {
                      setMessage({ kind: 'err', text: cause.message })
                    }
                  },
                }, '删除')))))),
          showSupplier ? h('div', { className: 'sc-toolbar' },
            h('input', { type: 'text', placeholder: '名称', value: supplierForm.name, onChange: (event) => setSupplierForm({ ...supplierForm, name: event.target.value }) }),
            h('input', { type: 'text', placeholder: '联系人', value: supplierForm.contact, onChange: (event) => setSupplierForm({ ...supplierForm, contact: event.target.value }) }),
            h('input', { type: 'text', placeholder: '邮箱', value: supplierForm.email, onChange: (event) => setSupplierForm({ ...supplierForm, email: event.target.value }) }),
            h('input', { type: 'text', placeholder: '币种', value: supplierForm.currency, style: { width: '80px' }, onChange: (event) => setSupplierForm({ ...supplierForm, currency: event.target.value }) }),
            h('input', { type: 'number', placeholder: '交期', value: supplierForm.leadDays, style: { width: '80px' }, onChange: (event) => setSupplierForm({ ...supplierForm, leadDays: event.target.value }) }),
            h('button', {
              className: 'sc-btn sc-btn-primary',
              onClick: async () => {
                try {
                  const result = await call('/erp/suppliers', supplierForm)
                  setMessage({ kind: 'ok', text: `已保存 ${result.item.id}` })
                  setSupplierForm({ name: '', contact: '', email: '', currency: 'USD', leadDays: 30 })
                  setShowSupplier(false)
                  await load()
                } catch (cause) {
                  setMessage({ kind: 'err', text: cause.message })
                }
              },
            }, '保存')) : null),
        detail === null ? null : h(Section, {
          title: `采购单 ${detail.order.id}`,
          desc: `供应商 ${supplierName(detail.order.supplierId)} · 状态 ${detail.order.status}`,
          extra: h('div', { className: 'sc-toolbar' },
            detail.order.status === 'draft'
              ? h('button', { className: 'sc-btn', onClick: () => action('order', detail.order.id, '下单'), disabled: busy !== '' }, '下单')
              : null,
            ['draft', 'ordered'].includes(detail.order.status)
              ? h('button', { className: 'sc-btn', onClick: () => action('cancel', detail.order.id, '取消'), disabled: busy !== '' }, '取消')
              : null,
            ['ordered', 'partial'].includes(detail.order.status)
              ? h('button', { className: 'sc-btn sc-btn-primary', onClick: startReceive, disabled: busy !== '' }, '到货入库')
              : null,
            h('button', { className: 'sc-btn', onClick: () => exportPo(detail.order.id) }, '导出 Excel')),
        },
          h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null,
              h('th', null, 'SKU'), h('th', null, '商品'), h('th', { style: { textAlign: 'right' } }, '数量'),
              h('th', { style: { textAlign: 'right' } }, '已到'), h('th', { style: { textAlign: 'right' } }, '单价'))),
            h('tbody', null, detail.order.lines.map((line) => h('tr', { key: line.sku },
              h('td', { className: 'sc-log' }, line.sku),
              h('td', null, line.title),
              h('td', { style: { textAlign: 'right' } }, String(line.qty)),
              h('td', { style: { textAlign: 'right' } }, String(line.received)),
              h('td', { style: { textAlign: 'right' } }, String(line.price)))))),
          receiving === null ? null : h('div', null,
            h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, 'SKU'), h('th', { style: { textAlign: 'right' } }, '未到'), h('th', null, '本次到货'))),
              h('tbody', null, receiving.map((line, index) => h('tr', { key: line.sku },
                h('td', { className: 'sc-log' }, line.sku),
                h('td', { style: { textAlign: 'right' } }, String(line.remaining)),
                h('td', null, h('input', {
                  type: 'number', value: line.qty,
                  onChange: (event) => setReceiving(receiving.map((item, position) => position === index ? { ...item, qty: event.target.value } : item)),
                })))))),
            h('div', { className: 'sc-toolbar', style: { marginTop: '8px' } },
              h('span', null, '本次运费'),
              h('input', { type: 'number', value: receivingShipping, style: { width: '90px' }, onChange: (event) => setReceivingShipping(event.target.value) }),
              h('span', null, '本次关税'),
              h('input', { type: 'number', value: receivingDuty, style: { width: '90px' }, onChange: (event) => setReceivingDuty(event.target.value) }),
              h('button', { className: 'sc-btn sc-btn-primary', onClick: submitReceive, disabled: busy !== '' }, busy === 'receive' ? '入库中…' : '确认入库'))),
          (detail.receipts ?? []).length === 0 ? null : h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null,
              h('th', null, '到货单'), h('th', null, '时间'), h('th', { style: { textAlign: 'right' } }, '数量'), h('th', null, '状态'), h('th', null, ''))),
            h('tbody', null, detail.receipts.map((item) => h('tr', { key: item.id },
              h('td', { className: 'sc-log' }, item.id),
              h('td', { className: 'sc-log' }, formatTime(item.receivedAt)),
              h('td', { style: { textAlign: 'right' } }, String((item.lines ?? []).reduce((sum, line) => sum + line.qty, 0))),
              h('td', null, h('span', { className: `sc-chip ${item.status === 'confirmed' ? 'sc-chip-adopt' : 'sc-chip-remove'}` }, item.status)),
              h('td', null, item.status === 'failed'
                ? h('button', {
                  className: 'sc-btn',
                  onClick: async () => {
                    try {
                      const result = await call('/erp/receipts/retry', { id: item.id })
                      setMessage({ kind: 'ok', text: `重试成功：${result.receipt.id}` })
                      await load()
                      await openDetail(detail.order.id)
                    } catch (cause) {
                      setMessage({ kind: 'err', text: cause.message })
                    }
                  },
                }, '重试')
                : null)))))))
    }

    function LedgerPanel() {
      const [items, setItems] = React.useState([])
      const [sku, setSku] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const load = async () => {
        try {
          const result = await call(`/erp/ledger?sku=${encodeURIComponent(sku)}`)
          setItems(result.items ?? [])
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }
      React.useEffect(() => { load() }, [])
      return h('div', null,
        h('div', { className: 'sc-toolbar' },
          h('input', { type: 'text', placeholder: '按 SKU 过滤', value: sku, onChange: (event) => setSku(event.target.value) }),
          h('button', { className: 'sc-btn', onClick: load }, '查询')),
        message.text === '' ? null : h('div', { className: 'sc-msg sc-err' }, message.text),
        h(Section, { title: '库存流水', desc: '只追加；每笔都能追溯到单据与 Shopify 返回。' },
          items.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '还没有流水。')
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, '时间'), h('th', null, 'SKU'), h('th', { style: { textAlign: 'right' } }, '变动'),
                h('th', null, '原因'), h('th', null, '单据'), h('th', null, '状态'))),
              h('tbody', null, items.map((row) => h('tr', { key: row.id },
                h('td', { className: 'sc-log' }, formatTime(row.at)),
                h('td', { className: 'sc-log' }, row.sku),
                h('td', { style: { textAlign: 'right' } }, String(row.delta)),
                h('td', null, row.reason),
                h('td', { className: 'sc-log' }, row.docId),
                h('td', null, h('span', { className: `sc-chip ${row.status === 'confirmed' ? 'sc-chip-adopt' : 'sc-chip-remove'}` }, row.status))))))) )
    }

    function ReconPanel() {
      const [snapshot, setSnapshot] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      React.useEffect(() => {
        call('/erp/reconcile').then((result) => setSnapshot(result.snapshot)).catch(() => {})
      }, [])
      const run = async () => {
        setBusy(true)
        try {
          const result = await call('/erp/reconcile/run', {})
          setSnapshot(result.snapshot)
          setMessage({ kind: 'ok', text: '对账完成' })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy(false)
        }
      }
      const [profit, setProfit] = React.useState(null)
      const [profitBusy, setProfitBusy] = React.useState(false)
      const loadProfit = async () => {
        setProfitBusy(true)
        try {
          setProfit(await call('/erp/profit?days=30'))
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setProfitBusy(false)
        }
      }
      const items = snapshot?.items ?? []
      return h('div', null,
        h('div', { className: 'sc-toolbar' },
          h('button', { className: 'sc-btn sc-btn-primary', onClick: run, disabled: busy }, busy ? '对账中…' : '立即对账'),
          h('span', { className: 'sc-log' }, snapshot === null ? '还没有对账记录' : `${snapshot.date} · 差异阈值 ${snapshot.threshold}`)),
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        snapshot === null ? null : h('div', { className: 'sc-grid' },
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, '一致'), h('div', { className: 'sc-stat-value' }, String(snapshot.summary.ok))),
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, '本地多'), h('div', { className: 'sc-stat-value' }, String(snapshot.summary.localHigh))),
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, '本地少'), h('div', { className: 'sc-stat-value' }, String(snapshot.summary.localLow))),
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, '线上缺失'), h('div', { className: 'sc-stat-value' }, String(snapshot.summary.missing)))),
        h(Section, { title: '差异清单', desc: '差异超过 1 件才标红；不自动修正。' },
          items.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '没有差异。')
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, 'SKU'), h('th', { style: { textAlign: 'right' } }, '本地'),
                h('th', { style: { textAlign: 'right' } }, '线上'), h('th', { style: { textAlign: 'right' } }, '差异'), h('th', null, '状态'))),
              h('tbody', null, items.map((item) => h('tr', { key: item.sku },
                h('td', { className: 'sc-log' }, item.sku),
                h('td', { style: { textAlign: 'right' } }, String(item.local)),
                h('td', { style: { textAlign: 'right' } }, item.shopify === null ? '—' : String(item.shopify)),
                h('td', { style: { textAlign: 'right' } }, item.diff === null ? '—' : String(item.diff)),
                h('td', null, h('span', { className: `sc-chip ${item.status === 'ok' ? 'sc-chip-adopt' : 'sc-chip-remove'}` }, item.status))))))),
            h(Section, { title: '毛利（ERP 加权成本）', desc: profit === null ? '点击「计算毛利」读取近 30 天订单与加权成本。' : `近 ${profit.summary.days} 天：收入 $${profit.summary.revenue} · 毛利 $${profit.summary.profit}（${profit.summary.margin}%）` },
              h('div', { className: 'sc-toolbar' },
                h('button', { className: 'sc-btn sc-btn-primary', onClick: loadProfit, disabled: profitBusy }, profitBusy ? '计算中…' : '计算毛利')),
              profit === null ? null : h('table', { className: 'sc-table' },
                h('thead', null, h('tr', null,
                  h('th', null, 'SKU'), h('th', { style: { textAlign: 'right' } }, '数量'),
                  h('th', { style: { textAlign: 'right' } }, '收入'), h('th', { style: { textAlign: 'right' } }, '成本'),
                  h('th', { style: { textAlign: 'right' } }, '费用+运费'), h('th', { style: { textAlign: 'right' } }, '退款'),
                  h('th', { style: { textAlign: 'right' } }, '毛利'), h('th', { style: { textAlign: 'right' } }, '毛利率'))),
                h('tbody', null, (profit.items ?? []).slice(0, 100).map((row) => h('tr', { key: row.sku },
                  h('td', { className: 'sc-log' }, row.sku),
                  h('td', { style: { textAlign: 'right' } }, String(row.qty)),
                  h('td', { style: { textAlign: 'right' } }, row.revenue.toFixed(2)),
                  h('td', { style: { textAlign: 'right' } }, row.cogs.toFixed(2)),
                  h('td', { style: { textAlign: 'right' } }, (row.fees + row.shipping).toFixed(2)),
                  h('td', { style: { textAlign: 'right' } }, row.refunds.toFixed(2)),
                  h('td', { style: { textAlign: 'right' } }, row.profit.toFixed(2)),
                  h('td', { style: { textAlign: 'right' } }, `${row.margin}%`)))))),
        )
    }

    function StocktakePanel() {
      const [items, setItems] = React.useState([])
      const [actuals, setActuals] = React.useState({})
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = async () => {
        setBusy('load')
        try {
          const result = await call('/erp/stocktake')
          setItems(result.items ?? [])
          const map = {}
          for (const item of result.items ?? []) map[item.sku] = item.local
          setActuals(map)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }
      React.useEffect(() => { load() }, [])

      const submit = async () => {
        setBusy('submit')
        try {
          const payload = items.map((item) => ({ sku: item.sku, local: item.local, actual: Number(actuals[item.sku] ?? item.local) }))
          const result = await call('/erp/stocktake', { items: payload })
          setMessage({ kind: result.failed === 0 ? 'ok' : 'err', text: `盘点提交：成功 ${result.ok}，失败 ${result.failed}` })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const changed = items.filter((item) => Number(actuals[item.sku] ?? item.local) !== item.local)
      return h('div', null,
        h('div', { className: 'sc-toolbar' },
          h('button', { className: 'sc-btn', onClick: load, disabled: busy !== '' }, busy === 'load' ? '读取中…' : '重新生成'),
          h('button', { className: 'sc-btn sc-btn-primary', onClick: submit, disabled: busy !== '' || changed.length === 0 }, busy === 'submit' ? '提交中…' : `提交差异 ${changed.length}`)),
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        h(Section, { title: '盘点', desc: '实盘数量与账面不同才生成调整；提交会逐行写 Shopify。' },
          items.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '还没有可盘点的 SKU（先做一次到货入库或手工调整）。')
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, 'SKU'), h('th', { style: { textAlign: 'right' } }, '账面'),
                h('th', { style: { textAlign: 'right' } }, '线上'), h('th', null, '实盘'), h('th', { style: { textAlign: 'right' } }, '差异'))),
              h('tbody', null, items.map((item) => h('tr', { key: item.sku },
                h('td', { className: 'sc-log' }, item.sku),
                h('td', { style: { textAlign: 'right' } }, String(item.local)),
                h('td', { style: { textAlign: 'right' } }, item.shopify === null ? '—' : String(item.shopify)),
                h('td', null, h('input', {
                  type: 'number', value: actuals[item.sku] ?? item.local,
                  onChange: (event) => setActuals({ ...actuals, [item.sku]: event.target.value }),
                })),
                h('td', { style: { textAlign: 'right', color: Number(actuals[item.sku] ?? item.local) === item.local ? '' : 'var(--err)' } },
                  String(Number(actuals[item.sku] ?? item.local) - item.local))))))))
    }

    function TurnoverPanel() {
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const load = async () => {
        setBusy(true)
        try {
          setData(await call('/erp/turnover'))
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy(false)
        }
      }
      React.useEffect(() => { load() }, [])
      const summary = data?.summary ?? {}
      const items = data?.items ?? []
      return h('div', null,
        h('div', { className: 'sc-toolbar' },
          h('button', { className: 'sc-btn sc-btn-primary', onClick: load, disabled: busy }, busy ? '计算中…' : '刷新周转')),
        message.text === '' ? null : h('div', { className: 'sc-msg sc-err' }, message.text),
        h('div', { className: 'sc-grid' },
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, '滞销（90 天无销量）'), h('div', { className: 'sc-stat-value' }, String(summary.dead ?? 0))),
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, '慢动销（>120 天）'), h('div', { className: 'sc-stat-value' }, String(summary.slow ?? 0))),
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, '快动销（<30 天）'), h('div', { className: 'sc-stat-value' }, String(summary.fast ?? 0))),
          h('div', { className: 'sc-stat' }, h('div', { className: 'sc-stat-label' }, 'SKU 总数'), h('div', { className: 'sc-stat-value' }, String(summary.skus ?? 0)))),
        h(Section, { title: '库存周转', desc: '周转天数 = 现有库存 ÷ 日均销量（90 天）；滞销 = 90 天无销量。' },
          items.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '读取中…')
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, 'SKU'), h('th', { style: { textAlign: 'right' } }, '库存'),
                h('th', { style: { textAlign: 'right' } }, '30 天销量'), h('th', { style: { textAlign: 'right' } }, '90 天销量'),
                h('th', { style: { textAlign: 'right' } }, '周转天数'), h('th', null, '状态'))),
              h('tbody', null, items.slice(0, 200).map((item) => h('tr', { key: item.sku },
                h('td', { className: 'sc-log' }, item.sku),
                h('td', { style: { textAlign: 'right' } }, String(item.inventory)),
                h('td', { style: { textAlign: 'right' } }, String(item.sales30)),
                h('td', { style: { textAlign: 'right' } }, String(item.sales90)),
                h('td', { style: { textAlign: 'right' } }, item.days === null ? '—' : String(item.days)),
                h('td', null, h('span', { className: `sc-chip ${item.status === 'dead' || item.status === 'slow' ? 'sc-chip-remove' : item.status === 'ok' ? '' : 'sc-chip-adopt'}` },
                  { dead: '滞销', slow: '慢动销', fast: '快动销', out: '已断货', ok: '正常' }[item.status] ?? item.status))))))))
    }

    function InventoryTab(props) {
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [rules, setRules] = React.useState(null)
      const [rows, setRows] = React.useState([])
      const [editing, setEditing] = React.useState(false)
      const [filter, setFilter] = React.useState('low')
      const [alert, setAlert] = React.useState(null)
      const [suppliers, setSuppliers] = React.useState([])
      const [suggestionSupplier, setSuggestionSupplier] = React.useState('')

      const fillRows = (value) => {
        const list = []
        for (const [key, item] of Object.entries(value?.categories ?? {})) list.push({ scope: 'category', key, stock: item.stock, days: item.days })
        for (const [key, item] of Object.entries(value?.skus ?? {})) list.push({ scope: 'sku', key, stock: item.stock, days: item.days })
        setRows(list)
      }

      const load = async () => {
        setBusy('load')
        try {
          const [report, ruleData, alertData, supplierData] = await Promise.all([
            call('/inventory/report'),
            call('/inventory/rules'),
            call('/inventory/alert').catch(() => null),
            call('/erp/suppliers').catch(() => ({ items: [] })),
          ])
          setData(report)
          setRules(ruleData.rules)
          setAlert(alertData)
          setSuppliers(supplierData?.items ?? [])
          fillRows(ruleData.rules)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }
      React.useEffect(() => { load() }, [])

      const saveRules = async () => {
        setBusy('rules')
        try {
          const categories = {}
          const skus = {}
          for (const row of rows) {
            const key = String(row.key ?? '').trim()
            if (key === '') continue
            const item = { stock: Number(row.stock) || 0, days: Number(row.days) || 30 }
            if (row.scope === 'category') categories[key] = item
            else skus[key] = item
          }
          const payload = {
            global: { stock: Number(rules.global.stock) || 0, days: Number(rules.global.days) || 30 },
            categories,
            skus,
          }
          await call('/inventory/rules', payload)
          setRules(payload)
          setEditing(false)
          setMessage({ kind: 'ok', text: '安全库存规则已保存' })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const exportList = async () => {
        setBusy('export')
        try {
          const result = await call('/inventory/export', {})
          setMessage({ kind: 'ok', text: `已导出：${result.file}` })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const saveAlert = async () => {
        setBusy('alert')
        try {
          await call('/inventory/alert', { enabled: alert.enabled, time: alert.time })
          setMessage({ kind: 'ok', text: '低库存推送设置已保存' })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const testAlert = async () => {
        setBusy('alert')
        try {
          const result = await call('/inventory/alert/test', {})
          setMessage({
            kind: result.skipped === undefined ? 'ok' : 'err',
            text: result.skipped === undefined
              ? `已推送：低于安全库存 ${result.summary.low} 个 SKU`
              : { 'no-target': '还没有配置推送地址，先去日报页设置', 'no-credentials': '还没有配置店铺凭据', disabled: '推送未开启' }[result.skipped] ?? `跳过：${result.skipped}`,
          })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const summary = data?.summary ?? {}
      const items = (data?.items ?? []).filter((item) => filter === 'all' ? true : filter === 'out' ? item.inventory <= 0 : item.gap > 0)
      const cards = [
        { label: '低于安全库存', value: data === null ? '—' : String(summary.low ?? 0), hint: 'SKU' },
        { label: '建议补货', value: data === null ? '—' : String(summary.suggested ?? 0), hint: '件' },
        { label: '补货成本（估）', value: data === null ? '—' : `$${Number(summary.cost ?? 0).toFixed(2)}`, hint: summary.missingCost ? `${summary.missingCost} 个 SKU 缺成本价` : '按成本表' },
        { label: '已断货', value: data === null ? '—' : String(summary.out ?? 0), hint: '库存 ≤ 0' },
        { label: '上次核对', value: data === null ? '—' : formatTime(summary.checkedAt), hint: `${summary.skus ?? 0} 个 SKU` },
      ]

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value),
          card.hint === '' ? null : h('div', { className: 'sc-stat-hint' }, card.hint)))),
        h('div', { className: 'sc-toolbar' },
          h('button', { className: 'sc-btn', onClick: () => setEditing((value) => !value), disabled: data === null }, editing ? '收起规则' : '安全库存规则'),
          h('select', {
            value: suggestionSupplier, style: { maxWidth: '160px' },
            onChange: (event) => setSuggestionSupplier(event.target.value),
          },
            h('option', { value: '' }, '选择供应商'),
            suppliers.map((supplier) => h('option', { key: supplier.id, value: supplier.id }, supplier.name))),
          h('button', {
            className: 'sc-btn',
            disabled: busy !== '' || data === null,
            onClick: async () => {
              setBusy('po')
              try {
                const result = await call('/erp/purchases/from-suggestions', { supplierId: suggestionSupplier })
                setMessage({ kind: 'ok', text: `已生成采购草稿 ${result.order.id}（${result.order.lines.length} 行）` })
              } catch (cause) {
                setMessage({ kind: 'err', text: cause.message })
              } finally {
                setBusy('')
              }
            },
          }, busy === 'po' ? '生成中…' : '一键转采购单'),
          h('button', { className: 'sc-btn sc-btn-primary', onClick: exportList, disabled: busy !== '' }, busy === 'export' ? '导出中…' : '导出采购清单')),
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        editing && rules !== null ? h(Section, {
          title: '安全库存规则',
          desc: '生效顺序：SKU 覆盖 → 分类默认 → 全局默认。保存后重新计算补货清单。',
          extra: h('button', { className: 'sc-btn sc-btn-primary', onClick: saveRules, disabled: busy !== '' }, '保存规则'),
        },
          h('div', { className: 'sc-toolbar' },
            h('span', null, '全局安全库存'),
            h('input', { type: 'number', value: rules.global.stock, style: { width: '80px' }, onChange: (event) => setRules({ ...rules, global: { ...rules.global, stock: event.target.value } }) }),
            h('span', null, '补货天数'),
            h('input', { type: 'number', value: rules.global.days, style: { width: '80px' }, onChange: (event) => setRules({ ...rules, global: { ...rules.global, days: event.target.value } }) })),
          h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null,
              h('th', null, '类型'), h('th', null, '分类 / SKU'), h('th', null, '安全库存'), h('th', null, '补货天数'), h('th', null, ''))),
            h('tbody', null, rows.map((row, index) => h('tr', { key: `${row.scope}-${index}` },
              h('td', null, row.scope === 'category' ? '分类' : 'SKU'),
              h('td', null, h('input', { type: 'text', value: row.key, style: { width: '220px' }, onChange: (event) => setRows(rows.map((item, position) => position === index ? { ...item, key: event.target.value } : item)) })),
              h('td', null, h('input', { type: 'number', value: row.stock, style: { width: '90px' }, onChange: (event) => setRows(rows.map((item, position) => position === index ? { ...item, stock: event.target.value } : item)) })),
              h('td', null, h('input', { type: 'number', value: row.days, style: { width: '80px' }, onChange: (event) => setRows(rows.map((item, position) => position === index ? { ...item, days: event.target.value } : item)) })),
              h('td', null, h('button', { className: 'sc-btn', onClick: () => setRows(rows.filter((_, position) => position !== index)) }, '删除')))))),
          h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: () => setRows([...rows, { scope: 'category', key: '', stock: rules.global.stock, days: rules.global.days }]) }, '添加分类'),
            h('button', { className: 'sc-btn', onClick: () => setRows([...rows, { scope: 'sku', key: '', stock: rules.global.stock, days: rules.global.days }]) }, '添加 SKU'))) : null,
        h(Section, {
          title: '补货清单',
          desc: '建议补货 = 安全库存 − 现有库存，再按 7 天销量向上取整到 5 的倍数。',
          extra: h('div', { className: 'sc-toolbar' },
            h('div', { className: 'sc-seg' },
              h('button', { className: filter === 'low' ? 'sc-seg-active' : '', onClick: () => setFilter('low') }, '低于安全库存'),
              h('button', { className: filter === 'out' ? 'sc-seg-active' : '', onClick: () => setFilter('out') }, '已断货'),
              h('button', { className: filter === 'all' ? 'sc-seg-active' : '', onClick: () => setFilter('all') }, '全部'))),
        },
          data === null
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '读取中…')
            : items.length === 0
              ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '没有需要补货的 SKU。')
              : h('table', { className: 'sc-table' },
                h('thead', null, h('tr', null,
                  h('th', null, 'SKU'), h('th', null, '商品'), h('th', { style: { textAlign: 'right' } }, '现有'),
                  h('th', { style: { textAlign: 'right' } }, '安全'), h('th', { style: { textAlign: 'right' } }, '建议补货'),
                  h('th', { style: { textAlign: 'right' } }, '7 天销量'), h('th', null, '状态'), h('th', null, ''))),
                h('tbody', null, items.slice(0, 200).map((item) => h('tr', { key: item.sku },
                  h('td', { className: 'sc-log' }, item.sku),
                  h('td', null, item.title, h('div', { className: 'sc-log' }, `/${item.handle}`)),
                  h('td', { style: { textAlign: 'right' } }, String(item.inventory)),
                  h('td', { style: { textAlign: 'right' } }, String(item.safetyStock)),
                  h('td', { style: { textAlign: 'right' } }, String(item.suggested)),
                  h('td', { style: { textAlign: 'right' } }, String(item.sold7)),
                  h('td', null, h('span', { className: `sc-chip ${item.state === 'out' ? 'sc-chip-remove' : 'sc-chip-adopt'}` }, item.state === 'out' ? '已断货' : '库存偏低')),
                  h('td', null, h('button', {
                    className: 'sc-btn',
                    onClick: () => navigator.clipboard?.writeText(item.sku).catch(() => {}),
                  }, '复制 SKU')))))),
        h(Section, {
          title: '低库存推送',
          desc: '每天到点检查一次，低于安全库存就推到日报渠道；同一天只推一次。',
          extra: h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: saveAlert, disabled: busy !== '' }, '保存'),
            h('button', { className: 'sc-btn sc-btn-primary', onClick: testAlert, disabled: busy !== '' }, '立即测试推送')),
        },
          alert === null
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '读取中…')
            : h('div', null,
              h('div', { className: 'sc-toolbar', style: { marginBottom: '8px' } },
                h('label', { className: 'sc-log', style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } },
                  h('input', {
                    type: 'checkbox', checked: alert.enabled === true,
                    onChange: (event) => setAlert({ ...alert, enabled: event.target.checked }),
                  }), '启用每日低库存推送'),
                h('span', null, '推送时间'),
                h('input', {
                  type: 'time', value: alert.time || '09:00',
                  onChange: (event) => setAlert({ ...alert, time: event.target.value }),
                })),
              h('div', { className: 'sc-note', style: { marginTop: 0 } },
                alert.configured ? `渠道 ${alert.channel} 已配置` : '还没有配置推送地址，请到「日报」页填写渠道与地址。',
                alert.lastDate === '' ? '' : ` · 上次推送 ${alert.lastDate}（${alert.lastCount} 个 SKU）`)))
        ))
    }

    function AftersaleTab(props) {
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = async () => {
        setBusy('load')
        try {
          setData(await call('/aftersale/report'))
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }
      React.useEffect(() => { load() }, [])

      React.useEffect(() => {
        if (!props.registerSync) return undefined
        props.registerSync({ label: '刷新售后', run: load })
        return () => props.registerSync(null)
      }, [])

      const exportList = async () => {
        setBusy('export')
        try {
          const result = await call('/aftersale/export', {})
          setMessage({ kind: 'ok', text: `已导出：${result.file}` })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const summary = data?.summary ?? {}
      const items = data?.items ?? []
      const cards = [
        { label: '待处理退款', value: data === null ? '—' : String(summary.pending ?? 0), hint: `$${Number(summary.amount ?? 0).toFixed(2)}` },
        { label: '超时（>3 天）', value: data === null ? '—' : String(summary.overdue ?? 0), hint: `最久 ${summary.oldestDays ?? 0} 天` },
        { label: '拒付 / 争议', value: data === null ? '—' : String(summary.disputes ?? 0), hint: '30 天内' },
        { label: '上次核对', value: data === null ? '—' : formatTime(summary.checkedAt) },
      ]

      return h('div', null,
        h('div', { className: 'sc-grid' }, cards.map((card) => h('div', { className: 'sc-stat', key: card.label },
          h('div', { className: 'sc-stat-label' }, card.label),
          h('div', { className: 'sc-stat-value' }, card.value),
          card.hint === undefined ? null : h('div', { className: 'sc-stat-hint' }, card.hint)))),
        h('div', { className: 'sc-toolbar' },
          h('button', { className: 'sc-btn sc-btn-primary', onClick: exportList, disabled: busy !== '' }, busy === 'export' ? '导出中…' : '导出待办')),
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        (data?.warnings ?? []).length > 0 ? h('div', { className: 'sc-note' }, data.warnings.join('；')) : null,
        h(Section, {
          title: '售后待办',
          desc: '只读；处理仍在 Shopify 后台完成。超过 3 天未处理标红。',
        },
          data === null
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '读取中…')
            : items.length === 0
              ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '目前没有待处理的退款、退货或拒付。')
              : h('table', { className: 'sc-table' },
                h('thead', null, h('tr', null,
                  h('th', null, '订单'), h('th', null, '类型'), h('th', { style: { textAlign: 'right' } }, '金额'),
                  h('th', null, '发起时间'), h('th', { style: { textAlign: 'right' } }, '已等待'), h('th', null, '状态'), h('th', null, '备注'))),
                h('tbody', null, items.map((item, index) => h('tr', { key: `${item.order}-${index}` },
                  h('td', null, item.order),
                  h('td', null, item.type),
                  h('td', { style: { textAlign: 'right' } }, `${item.amount} ${item.currency}`),
                  h('td', { className: 'sc-log' }, formatTime(item.startedAt)),
                  h('td', { style: { textAlign: 'right' } }, `${item.waitingDays} 天`),
                  h('td', null, h('span', { className: `sc-chip ${item.overdue ? 'sc-chip-remove' : 'sc-chip-adopt'}` }, item.status)),
                  h('td', { className: 'sc-log' }, item.note ?? '')))))),
        )
    }

    function BackupPanel() {
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = async () => {
        try {
          setData(await call('/backup/status'))
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }
      React.useEffect(() => { load() }, [])

      const run = async () => {
        setBusy('run')
        try {
          const result = await call('/backup/run', {})
          setMessage({ kind: 'ok', text: `已备份 ${result.manifest.name}：订单 ${result.manifest.counts.orders} · 客户 ${result.manifest.counts.customers} · 商品 ${result.manifest.counts.products} · 折扣码 ${result.manifest.counts.discounts}` })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const download = async (name, file) => {
        try {
          const result = await call(`/backup/file?name=${encodeURIComponent(name)}&file=${encodeURIComponent(file)}`)
          const blob = new Blob([result.content], { type: 'application/json' })
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = url
          link.download = `${name}-${file}`
          link.click()
          URL.revokeObjectURL(url)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }

      const items = data?.items ?? []
      return h(Section, {
        title: '数据快照',
        desc: '把订单、客户、商品、折扣码导出到本地目录；只读导出，不含凭据。',
        extra: h('button', { className: 'sc-btn sc-btn-primary', onClick: run, disabled: busy !== '' }, busy === 'run' ? '备份中…' : '立即备份'),
      },
        h('div', { className: 'sc-log' }, `目录：${data?.dir ?? '—'} · 保留 ${data?.keep ?? 8} 份`),
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        items.length === 0
          ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '还没有备份。点「立即备份」生成第一份。')
          : h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null,
              h('th', null, '备份时间'), h('th', null, '内容'), h('th', { style: { textAlign: 'right' } }, '大小'), h('th', null, '下载'))),
            h('tbody', null, items.map((item) => h('tr', { key: item.name },
              h('td', { className: 'sc-log' }, formatTime(item.startedAt)),
              h('td', null, `订单 ${item.counts?.orders ?? 0} · 客户 ${item.counts?.customers ?? 0} · 商品 ${item.counts?.products ?? 0} · 折扣码 ${item.counts?.discounts ?? 0}`),
              h('td', { style: { textAlign: 'right' } }, `${Math.round((item.bytes ?? 0) / 1024)} KB`),
              h('td', null,
                h('button', { className: 'sc-btn', onClick: () => download(item.name, 'manifest.json') }, '清单'),
                h('span', null, ' '),
                h('button', { className: 'sc-btn', onClick: () => download(item.name, 'orders.json') }, '订单'),
                h('span', null, ' '),
                h('button', { className: 'sc-btn', onClick: () => download(item.name, 'customers.json') }, '客户')))))))
    }

    function Ga4Panel() {
      const [status, setStatus] = React.useState(null)
      const [form, setForm] = React.useState({ propertyId: '', serviceAccount: '' })
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = async () => {
        try {
          const result = await call('/ga4/status')
          setStatus(result)
          setForm((current) => ({ ...current, propertyId: result.propertyId ?? '' }))
        } catch {
          /* 未配置时忽略 */
        }
      }
      React.useEffect(() => { load() }, [])

      const connect = async () => {
        setBusy('connect')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/ga4/connect', form)
          setStatus(result.status)
          setMessage(result.error === '' ? { kind: 'ok', text: `已连接，近 7 天转化率 ${result.test?.conversionRate ?? 0}%` } : { kind: 'err', text: result.error })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      return h(Section, {
        title: 'GA4 接入',
        desc: '用服务账号读取 GA4：在 Google Cloud 建服务账号 → 下载 JSON → 把邮箱加入 GA4 媒体资源的「查看者」。',
        extra: h('button', { className: 'sc-btn sc-btn-primary', onClick: connect, disabled: busy !== '' }, busy === 'connect' ? '连接中…' : '保存并测试'),
      },
        h('div', { className: 'sc-log' }, status?.configured
          ? `已配置 · 媒体资源 ${status.propertyId} · ${status.accountEmail}`
          : '未配置'),
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        h('div', { className: 'sc-grid' },
          h('label', { className: 'sc-field' },
            h('span', { className: 'sc-label' }, 'GA4 媒体资源 ID'),
            h('input', {
              className: 'sc-input', value: form.propertyId, placeholder: '例如 123456789',
              onChange: (event) => setForm({ ...form, propertyId: event.target.value }),
            })),
          h('label', { className: 'sc-field' },
            h('span', { className: 'sc-label' }, '服务账号 JSON'),
            h('textarea', {
              className: 'sc-input', rows: 5, value: form.serviceAccount,
              placeholder: '把下载的 JSON 文件内容整段粘贴到这里',
              onChange: (event) => setForm({ ...form, serviceAccount: event.target.value }),
            }))),
        h('div', { className: 'sc-note' }, '服务账号只有只读权限（analytics.readonly）；密钥保存在 DSH 凭据库，不写入配置文件。'),
      )
    }

    function renderLongDescription(markdown) {
      const escape = (value) => String(value ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const inline = (value) => escape(value)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
        .replace(/\n/g, '<br>')
      const blocks = String(markdown ?? '').split(/\n{2,}/).map((block) => block.trim()).filter((block) => block !== '')
      const html = []
      for (const block of blocks) {
        if (/^#{2,3}\s+/.test(block)) {
          html.push(`<h3>${inline(block.replace(/^#{2,3}\s+/, ''))}</h3>`)
          continue
        }
        const lines = block.split('\n')
        if (lines.every((line) => /^[-*]\s+/.test(line.trim()))) {
          html.push('<ul>')
          for (const line of lines) html.push(`<li>${inline(line.trim().replace(/^[-*]\s+/, ''))}</li>`)
          html.push('</ul>')
          continue
        }
        html.push(`<p>${inline(block)}</p>`)
      }
      return html.join('')
    }

    const ERP_FIELD_LABELS = {
      title: '标题', handle: 'Handle', status: '状态', vendor: '厂商', tags: '标签',
      seoTitle: 'SEO 标题', seoDescription: 'SEO 描述', images: '图片',
      longDescription: '描述', variants: '变体',
    }
    const ERP_STATUS = { active: 'Active', draft: 'Draft', archived: 'Archived', unlisted: 'Unlisted' }

    function ErpProductsTab(props) {
      const [items, setItems] = React.useState([])
      const [query, setQuery] = React.useState('')
      const [filter, setFilter] = React.useState('all')
      const [handle, setHandle] = React.useState('')
      const [detail, setDetail] = React.useState(null)
      const [form, setForm] = React.useState(null)
      const [pane, setPane] = React.useState('basic')
      const [choices, setChoices] = React.useState({})
      const [selected, setSelected] = React.useState([])
      const [full, setFull] = React.useState(false)
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [alts, setAlts] = React.useState({})
      const [imgList, setImgList] = React.useState([])
      const longRef = React.useRef(null)
      const [previewDesc, setPreviewDesc] = React.useState(false)
      const [showCreate, setShowCreate] = React.useState(false)
      const [createForm, setCreateForm] = React.useState({ category: '', handle: '', title: '', price: '0.00', sku: '', status: 'draft' })
      const [deleteRemote, setDeleteRemote] = React.useState(false)
      const [changes, setChanges] = React.useState(null)
      const [changesOpen, setChangesOpen] = React.useState(false)
      const [changesBusy, setChangesBusy] = React.useState(false)
      const [dragName, setDragName] = React.useState('')
      const [videoUrl, setVideoUrl] = React.useState('')

      const loadList = async () => {
        try {
          const data = await call('/products/list')
          setItems(data.items ?? [])
          if (handle === '' && (data.items ?? []).length > 0) selectHandle(data.items[0].handle)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }
      React.useEffect(() => { loadList() }, [])

      const loadDetail = async (target) => {
        try {
          const data = await call(`/products/detail?handle=${encodeURIComponent(target)}`)
          setDetail(data)
          setForm({ ...data.fields })
          setChoices({})
          const map = {}
          for (const image of data.images ?? []) map[image.name] = image.alt
          setAlts(map)
          setImgList(data.images ?? [])
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }

      const selectHandle = (target) => {
        setHandle(target)
        setPane('basic')
        setDetail(null)
        loadDetail(target)
      }

      const saveDraft = async () => {
        setBusy('draft')
        try {
          await call('/products/draft', { handle, fields: form })
          setMessage({ kind: 'ok', text: '草稿已保存（product.draft.json）' })
          await loadDetail(handle)
          await loadList()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const discardDraft = async () => {
        setBusy('discard')
        try {
          await call('/products/discard', { handle })
          setMessage({ kind: 'ok', text: '已放弃草稿' })
          await loadDetail(handle)
          await loadList()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const saveAlts = async () => {
        setBusy('images')
        try {
          const images = imgList.map((image, index) => ({ name: image.name, alt: alts[image.name] ?? image.alt ?? '', position: index }))
          await call('/products/images', { handle, images })
          setMessage({ kind: 'ok', text: '图片 alt 已保存到 images/metadata.json' })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const publish = async (handles) => {
        if (handles.length === 0) return
        setBusy('publish')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/products/publish', { handles, choices: { [handle]: choices } })
          const warnings = (result.results ?? []).flatMap((entry) => entry.warnings ?? [])
          const warnText = warnings.length > 0 ? `；alt 未推送 ${warnings.length} 张` : ''
          setMessage({ kind: result.failed === 0 ? 'ok' : 'err', text: `发布 ${result.ok} 个，失败 ${result.failed} 个${warnText}` })
          setSelected([])
          await loadList()
          if (handles.includes(handle)) await loadDetail(handle)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const loadChanges = async () => {
        setChangesBusy(true)
        try {
          const result = await call('/products/changes')
          setChanges(result.items ?? [])
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setChangesBusy(false)
        }
      }

      const importOnline = async () => {
        setBusy('import')
        try {
          const result = await call('/products/import', {})
          const count = Array.isArray(result.imported) ? result.imported.length : 0
          setMessage({
            kind: result.notice === '' ? 'ok' : 'err',
            text: count === 0 ? (result.notice || '线上没有可导入的商品') : `已从线上导入 ${count} 个商品（分类 99-online-import）`,
          })
          await loadList()
        } catch (cause) {
          setMessage({ kind: 'err', text: `导入失败：${cause.message}` })
        } finally {
          setBusy('')
        }
      }

      const pullChange = async (target) => {
        try {
          await call('/products/pull', { handle: target })
          setMessage({ kind: 'ok', text: `已把线上内容拉进草稿：${target}` })
          await loadList()
          if (target === handle) await loadDetail(target)
          await loadChanges()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }

      const saveVideoLink = async () => {
        setBusy('video')
        try {
          const result = await call('/products/video', { handle, url: videoUrl })
          setMessage({ kind: 'ok', text: '视频链接已保存（发布后出现在商品图库）' })
          setDetail((current) => current === null ? current : { ...current, video: result.video })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const uploadVideo = async (file) => {
        if (!file) return
        setBusy('video')
        try {
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = reject
            reader.readAsDataURL(file)
          })
          const result = await call('/products/videos/upload', { handle, filename: file.name, data })
          setDetail((current) => current === null ? current : { ...current, video: result.video })
          setMessage({ kind: 'ok', text: `视频已上传：${file.name}（发布后出现在商品图库）` })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const removeVideo = async () => {
        setBusy('video')
        try {
          await call('/products/video', { handle, clear: true })
          setDetail((current) => current === null ? current : { ...current, video: null })
          setMessage({ kind: 'ok', text: '已移除视频' })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const createProduct = async () => {
        setBusy('create')
        try {
          const result = await call('/products/create', createForm)
          setMessage({ kind: 'ok', text: `已创建 ${result.folder}` })
          setShowCreate(false)
          setCreateForm({ category: '', handle: '', title: '', price: '0.00', sku: '', status: 'draft' })
          await loadList()
          selectHandle(result.handle)
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const deleteItems = async (list) => {
        if (list.length === 0) return
        const scope = deleteRemote ? '本地和线上' : '本地（移到回收站）'
        if (!window.confirm(`删除 ${list.length} 个商品的${scope}？`)) return
        setBusy('delete')
        try {
          const result = await call('/products/delete', { handles: list, deleteRemote, confirm: true })
          setMessage({ kind: result.failed === 0 ? 'ok' : 'err', text: `删除 ${result.ok} 个，失败 ${result.failed} 个` })
          setSelected([])
          setDetail(null)
          setHandle('')
          await loadList()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const uploadImageFile = async (file) => {
        if (!file) return
        try {
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = reject
            reader.readAsDataURL(file)
          })
          await call('/products/images/upload', { handle, filename: file.name, data })
          await loadDetail(handle)
          setMessage({ kind: 'ok', text: `已上传 ${file.name}` })
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }

      const doRollback = async (stamp) => {
        setBusy('rollback')
        try {
          const result = await call('/products/rollback', { handle, stamp })
          setMessage({ kind: 'ok', text: result.note ?? '已写回文件' })
          await loadDetail(handle)
          await loadList()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      const filtered = items.filter((item) => {
        if (query !== '' && !`${item.title} ${item.handle}`.toLowerCase().includes(query.toLowerCase())) return false
        if (filter === 'draft') return item.hasDraft
        if (filter === 'invalid') return item.invalid > 0
        if (filter === 'conflict') return (detail?.diff ?? []).some((row) => row.status === 'conflict') && item.handle === handle
        return true
      })
      const toggleSelected = (target) => {
        setSelected((current) => current.includes(target) ? current.filter((item) => item !== target) : [...current, target])
      }

      const diffRows = detail?.diff ?? []
      const diffText = (row, side) => {
        if (row.field === 'variants') {
          const list = Array.isArray(row[side]) ? row[side] : []
          return list.map((variant) => `${variant.name} ${variant.price}`).join(' / ') || '—'
        }
        if (row.field === 'longDescription') {
          const value = String(row[side] ?? '')
          return value.length > 90 ? `${value.slice(0, 90)}…` : (value || '—')
        }
        return String(row[side] ?? '')
      }
      const changed = diffRows.filter((row) => row.status !== 'unchanged')
      const conflictCount = diffRows.filter((row) => row.status === 'conflict').length

      const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }))

      const wrapLong = (before, after) => {
        const element = longRef.current
        const value = form?.longDescription ?? ''
        const start = element?.selectionStart ?? value.length
        const end = element?.selectionEnd ?? value.length
        const selected = value.slice(start, end) === '' ? 'text' : value.slice(start, end)
        const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`
        setField('longDescription', next)
        setTimeout(() => {
          if (element === null) return
          element.focus()
          element.setSelectionRange(start + before.length, start + before.length + selected.length)
        }, 0)
      }

      const prefixLong = (prefix) => {
        const element = longRef.current
        const value = form?.longDescription ?? ''
        const start = element?.selectionStart ?? value.length
        const lineStart = value.lastIndexOf('\n', start - 1) + 1
        const next = `${value.slice(0, lineStart)}${prefix}${value.slice(lineStart)}`
        setField('longDescription', next)
        setTimeout(() => {
          if (element === null) return
          element.focus()
          element.setSelectionRange(start + prefix.length, start + prefix.length)
        }, 0)
      }

      React.useEffect(() => {
        if (!props.registerSync) return undefined
        props.registerSync({
          label: '同步商品',
          run: async () => { await loadChanges(); await loadList() },
        })
        return () => props.registerSync(null)
      }, [])

      return h('div', { className: full ? 'sc-erp-focus' : null },
        full ? h('div', { className: 'sc-erp-focusbar' },
          h('div', null,
            h('div', { style: { fontWeight: 650 } }, form?.title ?? '商品'),
            h('div', { className: 'sc-log' }, detail?.dir ?? '')),
          h('div', { className: 'grow' }),
          h('button', { className: 'sc-btn', onClick: () => setFull(false) }, '退出全屏'),
          h('button', { className: 'sc-btn', onClick: () => setShowCreate((value) => !value) }, showCreate ? '收起新建' : '新建商品'),) : null,
        h('div', { className: 'sc-toolbar' },
          h('input', {
            type: 'text', placeholder: '搜索标题或 handle…', value: query,
            onChange: (event) => setQuery(event.target.value), style: { maxWidth: '280px' },
          }),
          h('div', { className: 'sc-seg' },
            h('button', { className: filter === 'all' ? 'sc-seg-active' : '', onClick: () => setFilter('all') }, `全部 ${items.length}`),
            h('button', { className: filter === 'draft' ? 'sc-seg-active' : '', onClick: () => setFilter('draft') }, '待发布'),
            h('button', { className: filter === 'conflict' ? 'sc-seg-active' : '', onClick: () => setFilter('conflict') }, '冲突'),
            h('button', { className: filter === 'invalid' ? 'sc-seg-active' : '', onClick: () => setFilter('invalid') }, '校验错误')),
          h('div', { className: 'sc-erp-toolbar-grow' }),
          full ? null : h('button', { className: 'sc-btn', onClick: () => setShowCreate((value) => !value) }, showCreate ? '收起新建' : '新建商品'),
          full ? null : h('button', { className: 'sc-btn', onClick: () => setFull((value) => !value) }, '全屏编辑'),
          full ? null : h('button', { className: 'sc-btn', onClick: loadList }, '刷新')),
        selected.length === 0 ? null : h('div', { className: 'sc-erp-selbar' },
          h('span', { className: 'count' }, `已选 ${selected.length} 项`),
          h('span', { className: 'sc-log' }, '批量操作只作用于勾选的商品'),
          h('div', { className: 'grow' }),
          h('label', { className: 'sc-log', style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } },
            h('input', { type: 'checkbox', checked: deleteRemote, onChange: (event) => setDeleteRemote(event.target.checked) }),
            '同时删线上'),
          h('button', { className: 'sc-btn', disabled: busy !== '', onClick: () => publish(selected) }, busy === 'publish' ? '发布中…' : '批量发布'),
          h('button', { className: 'sc-btn sc-btn-danger', disabled: busy !== '', onClick: () => deleteItems(selected) }, '批量删除'),
          h('button', { className: 'sc-btn', onClick: () => setSelected([]) }, '清除选择')),
        changes === null ? null : h('div', { className: 'sc-erp-banner' },
          h('span', null, '⚠'),
          h('div', { className: 'grow' }, h('b', null, `${changes.length} 个商品在 Shopify 上有改动`), ' · 拉取只写草稿，不覆盖本地文件'),
          h('button', { className: 'sc-btn', onClick: () => setChangesOpen((value) => !value) }, changesOpen ? '收起' : '查看变更'),
          h('button', { className: 'sc-btn', onClick: () => { setChanges(null); setChangesOpen(false) } }, '忽略')),
        showCreate ? h(Section, { title: '新建商品', desc: '按模板生成目录与 product.md；创建后可继续编辑并发布。' },
          h('div', { className: 'sc-erp-grid3' },
            h('label', { className: 'sc-erp-field' }, h('span', null, '分类'), h('input', { type: 'text', placeholder: '如 outdoor-tools', value: createForm.category, onChange: (event) => setCreateForm({ ...createForm, category: event.target.value }) })),
            h('label', { className: 'sc-erp-field' }, h('span', null, 'Handle'), h('input', { type: 'text', placeholder: 'my-new-product', value: createForm.handle, onChange: (event) => setCreateForm({ ...createForm, handle: event.target.value }) })),
            h('label', { className: 'sc-erp-field' }, h('span', null, '标题'), h('input', { type: 'text', value: createForm.title, onChange: (event) => setCreateForm({ ...createForm, title: event.target.value }) }))),
          h('div', { className: 'sc-erp-grid3' },
            h('label', { className: 'sc-erp-field' }, h('span', null, '价格'), h('input', { type: 'text', value: createForm.price, onChange: (event) => setCreateForm({ ...createForm, price: event.target.value }) })),
            h('label', { className: 'sc-erp-field' }, h('span', null, 'SKU'), h('input', { type: 'text', value: createForm.sku, onChange: (event) => setCreateForm({ ...createForm, sku: event.target.value }) })),
            h('label', { className: 'sc-erp-field' }, h('span', null, '状态'), h('select', { value: createForm.status, onChange: (event) => setCreateForm({ ...createForm, status: event.target.value }) },
              h('option', { value: 'draft' }, 'Draft'), h('option', { value: 'active' }, 'Active')))),
          h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn sc-btn-primary', onClick: createProduct, disabled: busy !== '' }, busy === 'create' ? '创建中…' : '创建商品'))) : null,
        changes === null || changesOpen === false ? null : h(Section, {
          title: `线上变更明细（${changes.length}）`,
          desc: '线上 updatedAt 与本地基线不同的商品；拉取只写草稿，不覆盖 product.md。',
          extra: h('button', { className: 'sc-btn', onClick: () => setChanges(null) }, '收起'),
        },
          changes.length === 0
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '线上没有新的变更。')
            : h('table', { className: 'sc-table' },
              h('thead', null, h('tr', null,
                h('th', null, '商品'), h('th', null, '状态'), h('th', null, '线上更新时间'), h('th', null, ''))),
              h('tbody', null, changes.map((item) => h('tr', { key: item.handle },
                h('td', null, item.title, h('div', { className: 'sc-log' }, item.handle)),
                h('td', null, h('span', { className: `sc-chip ${item.status === 'remote' ? 'sc-chip-adopt' : 'sc-chip-remove'}` },
                  { remote: '仅线上改', both: '两边都改', deletedOnline: '线上已删' }[item.status] ?? item.status)),
                h('td', { className: 'sc-log' }, item.remoteUpdatedAt === undefined ? '—' : formatTime(item.remoteUpdatedAt)),
                h('td', null, item.status === 'deletedOnline' ? null : h('button', { className: 'sc-btn', onClick: () => pullChange(item.handle) }, '拉取到草稿'))))))),
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        h('div', { className: 'sc-erp' },
          h('div', { className: 'sc-erp-list' },
            h('div', { className: 'sc-erp-list-head' },
              h('span', null, '商品列表'),
              h('span', { className: 'sc-log' }, `${filtered.length} 个`)),
            filtered.length === 0
              ? h('div', { className: 'sc-note', style: { padding: '12px' } },
                h('div', null, '还没有商品。可以新建，也可以把 Shopify 上已有的商品导入本地。'),
                h('div', { className: 'sc-toolbar', style: { marginTop: '8px' } },
                  h('button', { className: 'sc-btn', onClick: importOnline, disabled: busy !== '' }, busy === 'import' ? '导入中…' : '从线上导入商品')))
              : null,
            h('div', { className: 'sc-erp-rows' },
              filtered.map((item) => h('div', {
                key: item.handle,
                className: `sc-erp-row ${handle === item.handle ? 'sc-erp-row-active' : ''}`,
                onClick: () => selectHandle(item.handle),
              },
                h('input', {
                  type: 'checkbox', checked: selected.includes(item.handle),
                  onClick: (event) => event.stopPropagation(),
                  onChange: () => toggleSelected(item.handle),
                }),
                h('div', { style: { minWidth: 0, flex: 1 } },
                  h('div', { className: 'sc-erp-name' }, item.title),
                  h('div', { className: 'sc-erp-meta' }, `${item.handle} · ${item.price || '—'}`),
                  h('div', { style: { marginTop: '3px' } },
                    item.hasDraft ? h('span', { className: 'sc-chip sc-chip-adopt' }, '草稿') : null,
                    item.invalid > 0 ? h('span', { className: 'sc-chip sc-chip-remove', style: { marginLeft: '4px' } }, `校验 ${item.invalid}`) : null,
                    item.synced ? h('span', { className: 'sc-chip', style: { marginLeft: '4px' } }, '已同步') : null)))))),
          h('div', { className: 'sc-erp-editor' },
            detail === null
              ? h('div', { className: 'sc-note', style: { padding: '14px' } }, '选择左侧商品…')
              : h('div', null,
                full ? null : h('div', { className: 'sc-erp-head' },
                  h('div', { style: { minWidth: 0 } },
                    h('div', { style: { fontSize: '15px', fontWeight: 650 } }, form?.title ?? detail.handle),
                    h('div', { className: 'sc-log', style: { marginTop: '3px' } }, detail.dir),
                    h('div', { style: { marginTop: '4px' } },
                      detail.source === 'draft' ? h('span', { className: 'sc-chip sc-chip-adopt' }, '草稿') : h('span', { className: 'sc-chip' }, '文件'),
                      conflictCount > 0 ? h('span', { className: 'sc-chip sc-chip-remove', style: { marginLeft: '4px' } }, `${conflictCount} 冲突`) : null)),
                  h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
                    h('button', { className: 'sc-btn', onClick: saveDraft, disabled: busy !== '' }, '保存草稿'),
                    h('button', { className: 'sc-btn', onClick: discardDraft, disabled: busy !== '' }, '放弃草稿'),
                    h('button', { className: 'sc-btn', onClick: () => deleteItems([handle]), disabled: busy !== '' }, '删除'),
                    h('button', { className: 'sc-btn sc-btn-primary', onClick: () => publish([handle]), disabled: busy !== '' }, busy === 'publish' ? '发布中…' : '发布到线上'))),
                h('div', { className: 'sc-erp-subtabs' },
                  ['basic', 'variants', 'images', 'diff', 'history'].map((key) => h('button', {
                    key, className: `sc-erp-subtab ${pane === key ? 'sc-erp-subtab-active' : ''}`,
                    onClick: () => setPane(key),
                  }, { basic: '基本信息', variants: '变体', images: '图片', diff: `差异 ${changed.length > 0 ? changed.length : ''}`, history: '历史' }[key]))),
                pane === 'basic'
                  ? h('div', { className: 'sc-erp-pane' },
                    h('div', { className: 'sc-erp-group' },
                      h('div', { className: 'sc-erp-group-head' },
                        h('span', { className: 'sc-erp-group-title' }, '基础信息'),
                        h('span', { className: 'sc-erp-group-desc' }, '标题、状态与分类')),
                      h('div', { className: 'sc-erp-grid2' },
                        h('label', { className: 'sc-erp-field' }, h('span', null, '标题'), h('input', { type: 'text', value: form?.title ?? '', onChange: (event) => setField('title', event.target.value) })),
                        h('label', { className: 'sc-erp-field' }, h('span', null, 'Handle'), h('input', { type: 'text', value: form?.handle ?? '', onChange: (event) => setField('handle', event.target.value) }))),
                      h('div', { className: 'sc-erp-grid3' },
                        h('label', { className: 'sc-erp-field' }, h('span', null, '状态'), h('select', { value: form?.status ?? 'draft', onChange: (event) => setField('status', event.target.value) },
                          Object.entries(ERP_STATUS).map(([value, label]) => h('option', { key: value, value }, label)))),
                        h('label', { className: 'sc-erp-field' }, h('span', null, '厂商'), h('input', { type: 'text', value: form?.vendor ?? '', onChange: (event) => setField('vendor', event.target.value) })),
                        h('label', { className: 'sc-erp-field' }, h('span', null, '分类'), h('input', { type: 'text', value: form?.category ?? '', onChange: (event) => setField('category', event.target.value) }))),
                      h('label', { className: 'sc-erp-field', style: { marginBottom: 0 } }, h('span', null, '标签'), h('input', { type: 'text', value: form?.tags ?? '', onChange: (event) => setField('tags', event.target.value) }))),
                    h('div', { className: 'sc-erp-group' },
                      h('div', { className: 'sc-erp-group-head' },
                        h('span', { className: 'sc-erp-group-title' }, 'SEO'),
                        h('span', { className: 'sc-erp-group-desc' }, '搜索结果展示')),
                      h('label', { className: 'sc-erp-field' }, h('span', null, 'SEO 标题'), h('input', { type: 'text', value: form?.seoTitle ?? '', onChange: (event) => setField('seoTitle', event.target.value) })),
                      h('label', { className: 'sc-erp-field', style: { marginBottom: 0 } }, h('span', null, 'SEO 描述'), h('textarea', { rows: 3, value: form?.seoDescription ?? '', onChange: (event) => setField('seoDescription', event.target.value) }))),
                    h('div', { className: 'sc-erp-group', style: { marginBottom: 0 } },
                      h('div', { className: 'sc-erp-group-head' },
                        h('span', { className: 'sc-erp-group-title' }, '长描述'),
                        h('span', { className: 'sc-erp-group-desc' }, '空行分段；小标题用 ###，行首 - 为列表')),
                      h('div', { className: 'sc-toolbar', style: { marginBottom: '8px' } },
                        h('button', { className: 'sc-btn', onClick: () => wrapLong('**', '**') }, '加粗'),
                        h('button', { className: 'sc-btn', onClick: () => wrapLong('*', '*') }, '斜体'),
                        h('button', { className: 'sc-btn', onClick: () => prefixLong('### ') }, '小标题'),
                        h('button', { className: 'sc-btn', onClick: () => prefixLong('- ') }, '列表'),
                        h('button', { className: 'sc-btn', onClick: () => wrapLong('[', '](https://)') }, '链接'),
                        h('div', { className: 'sc-erp-toolbar-grow' }),
                        h('button', { className: 'sc-btn', onClick: () => setPreviewDesc((value) => !value) }, previewDesc ? '返回编辑' : '预览')),
                      previewDesc
                        ? h('div', {
                          className: 'sc-erp-preview',
                          dangerouslySetInnerHTML: { __html: renderLongDescription(form?.longDescription ?? '') },
                        })
                        : h('textarea', {
                          ref: longRef, rows: 7, value: form?.longDescription ?? '',
                          onChange: (event) => setField('longDescription', event.target.value),
                        })),
                    h('div', { className: 'sc-note' }, '保存草稿只写本地 product.draft.json；发布时写回 product.md 并生成描述 HTML。'))
                  : pane === 'variants'
                    ? h('div', { className: 'sc-erp-pane' },
                      h('table', { className: 'sc-table', style: { tableLayout: 'fixed' } },
                        h('thead', null, h('tr', null,
                          h('th', { style: { width: '22%' } }, '变体'), h('th', { style: { width: '24%' } }, 'SKU'), h('th', { style: { width: '14%' } }, '价格'), h('th', { style: { width: '14%' } }, '划线价'), h('th', { style: { textAlign: 'right', width: '12%' } }, '库存'), h('th', { style: { width: '6%' } }, ''))),
                        h('tbody', null, (form?.variants ?? []).map((variant, index) => h('tr', { key: index },
                          h('td', null, h('input', {
                            type: 'text', value: variant.name ?? '',
                            onChange: (event) => setField('variants', form.variants.map((item, position) => position === index ? { ...item, name: event.target.value } : item)),
                          })),
                          h('td', null, h('input', {
                            type: 'text', value: variant.sku ?? '',
                            onChange: (event) => setField('variants', form.variants.map((item, position) => position === index ? { ...item, sku: event.target.value } : item)),
                          })),
                          h('td', null, h('input', {
                            type: 'text', value: variant.price ?? '',
                            onChange: (event) => setField('variants', form.variants.map((item, position) => position === index ? { ...item, price: event.target.value } : item)),
                          })),
                          h('td', null, h('input', {
                            type: 'text', value: variant.compareAtPrice ?? '',
                            onChange: (event) => setField('variants', form.variants.map((item, position) => position === index ? { ...item, compareAtPrice: event.target.value } : item)),
                          })),
                          h('td', { style: { textAlign: 'right' } }, detail?.inventoryBySku?.[variant.sku] === undefined ? '—' : String(detail.inventoryBySku[variant.sku])),
                          h('td', { style: { whiteSpace: 'nowrap' } }, h('button', {
                            className: 'sc-btn',
                            onClick: () => setField('variants', form.variants.filter((_, position) => position !== index)),
                          }, '删除')))))),
                      h('div', { className: 'sc-toolbar' },
                        h('button', {
                          className: 'sc-btn',
                          onClick: () => setField('variants', [...(form?.variants ?? []), { name: 'Default', price: '0.00', compareAtPrice: '', sku: '' }]),
                        }, '添加变体')),
                      h('div', { className: 'sc-note' }, '变体表会写回 product.md 的「## 变体」；库存由线上管理，不在此编辑。'))
                    : pane === 'images'
                    ? h('div', { className: 'sc-erp-pane' },
                      h('div', { className: 'sc-toolbar' },
                        h('button', { className: 'sc-btn sc-btn-primary', onClick: saveAlts, disabled: busy !== '' }, '保存图片信息'),
                        h('label', { className: 'sc-btn' }, '上传图片',
                          h('input', {
                            type: 'file', accept: 'image/*', style: { display: 'none' },
                            onChange: (event) => uploadImageFile(event.target.files?.[0]),
                          })),
                        h('span', { className: 'sc-note', style: { margin: 0 } }, '拖动卡片或「设为主图」调整顺序；顺序与 alt 存在 images/metadata.json，发布时同步到线上。')),
                      h('div', { className: 'sc-erp-pane', style: { padding: '0 0 12px' } },
                        h('div', { className: 'sc-card-title' }, '商品视频'),
                        detail.video === null || detail.video === undefined
                          ? h('div', { className: 'sc-toolbar' },
                            h('input', {
                              type: 'text', placeholder: 'YouTube 或 Vimeo 链接', value: videoUrl,
                              style: { maxWidth: '360px' },
                              onChange: (event) => setVideoUrl(event.target.value),
                            }),
                            h('button', { className: 'sc-btn', onClick: saveVideoLink, disabled: busy !== '' || videoUrl.trim() === '' }, '保存链接'),
                            h('label', { className: 'sc-btn' }, '上传视频',
                              h('input', {
                                type: 'file', accept: 'video/*', style: { display: 'none' },
                                onChange: (event) => uploadVideo(event.target.files?.[0]),
                              })))
                          : h('div', { className: 'sc-toolbar' },
                            h('span', { className: 'sc-chip sc-chip-adopt' }, detail.video.type === 'external' ? '外链视频' : '本地视频'),
                            h('span', { className: 'sc-log' }, detail.video.type === 'external' ? detail.video.url : detail.video.file),
                            h('button', { className: 'sc-btn', onClick: removeVideo, disabled: busy !== '' }, '移除')),
                        h('div', { className: 'sc-note', style: { marginTop: '6px' } },
                          '外链仅支持 YouTube / Vimeo；发布后视频出现在 Shopify 商品图库（与图片同排）。')),
                      h('div', { className: 'sc-img-grid' },
                        imgList.map((image, index) => h('div', {
                          className: 'sc-img-card',
                          key: image.name,
                          draggable: true,
                          style: { opacity: dragName === image.name ? 0.5 : 1, cursor: 'grab' },
                          onDragStart: () => setDragName(image.name),
                          onDragEnd: () => setDragName(''),
                          onDragOver: (event) => event.preventDefault(),
                          onDrop: () => {
                            if (dragName === '' || dragName === image.name) return
                            const from = imgList.findIndex((item) => item.name === dragName)
                            const next = imgList.filter((item) => item.name !== dragName)
                            next.splice(index, 0, imgList[from])
                            setImgList(next)
                            setDragName('')
                          },
                        },
                          h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '6px' } },
                            h('div', { className: 'sc-img-name' }, `${index === 0 ? '★ ' : ''}${image.name}`),
                            h('span', { className: 'sc-log' }, `#${index + 1}`)),
                          h('input', {
                            type: 'text', placeholder: 'alt 文本', value: alts[image.name] ?? '',
                            style: { marginTop: '6px' },
                            onChange: (event) => setAlts({ ...alts, [image.name]: event.target.value }),
                          }),
                          h('div', { style: { display: 'flex', gap: '4px', marginTop: '6px' } },
                            h('button', {
                              className: 'sc-btn', disabled: index === 0,
                              onClick: () => setImgList([imgList[index], ...imgList.filter((item) => item.name !== image.name)]),
                            }, '设为主图'),
                            h('button', {
                              className: 'sc-btn', disabled: index === 0,
                              onClick: () => {
                                const next = [...imgList]
                                const [item] = next.splice(index, 1)
                                next.splice(index - 1, 0, item)
                                setImgList(next)
                              },
                            }, '上移'))))))
                    : pane === 'diff'
                      ? h('div', { className: 'sc-erp-pane' },
                        conflictCount > 0
                          ? h('div', { className: 'sc-msg sc-err' }, `${conflictCount} 个字段冲突：本地与线上都改过，请逐个选择保留哪边。`)
                          : null,
                        h('table', { className: 'sc-table' },
                          h('thead', null, h('tr', null,
                            h('th', null, '字段'), h('th', null, '本地'), h('th', null, '线上'), h('th', null, '状态'), h('th', { style: { minWidth: '132px' } }, '发布时'))),
                          h('tbody', null, diffRows.map((row) => h('tr', { key: row.field },
                            h('td', null, ERP_FIELD_LABELS[row.field] ?? row.field),
                            h('td', null, row.field === 'images'
                              ? `${(row.added ?? []).length} 新增 / ${(row.removed ?? []).length} 删除`
                              : diffText(row, 'local')),
                            h('td', null, row.field === 'images'
                              ? `${(detail.remoteImageNames ?? []).length} 张`
                              : diffText(row, 'remote')),
                            h('td', null, h('span', { className: `sc-diff-chip sc-diff-${row.status}` },
                              { local: '本地已改', remote: '线上已改', conflict: '冲突', unchanged: '无变化' }[row.status])),
                            h('td', { style: { whiteSpace: 'nowrap' } },
                              row.status === 'unchanged' || row.field === 'images'
                                ? h('span', { className: 'sc-log' }, row.field === 'images' ? '按本地' : '—')
                                : h('span', null,
                                  h('label', { style: { marginRight: '8px', fontSize: '11px' } },
                                    h('input', {
                                      type: 'radio', name: `ch-${row.field}`,
                                      checked: (choices[row.field] ?? (row.status === 'conflict' ? 'remote' : 'local')) === 'local',
                                      onChange: () => setChoices({ ...choices, [row.field]: 'local' }),
                                    }), ' 采用本地'),
                                  h('label', { style: { fontSize: '11px' } },
                                    h('input', {
                                      type: 'radio', name: `ch-${row.field}`,
                                      checked: (choices[row.field] ?? (row.status === 'conflict' ? 'remote' : 'local')) === 'remote',
                                      onChange: () => setChoices({ ...choices, [row.field]: 'remote' }),
                                    }), ' 采用线上'))))))),
                        h('div', { className: 'sc-toolbar' },
                          h('button', { className: 'sc-btn sc-btn-primary', onClick: () => publish([handle]), disabled: busy !== '' }, '按选择发布'),
                          h('button', { className: 'sc-btn', onClick: () => setChoices({}) }, '全部采用本地')),
                        h('div', { className: 'sc-note' }, '「线上已改」只提示，默认不覆盖；图片与库存不在逐字段选择范围内。'))
                      : h('div', { className: 'sc-erp-pane' },
                        h('div', { className: 'sc-note', style: { marginTop: 0 } }, '发布前自动保留快照，最多 10 份；回滚只写回本地文件，不会自动发布。'),
                        (detail.history ?? []).length === 0
                          ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '还没有历史快照；每次发布前会自动保留一份（最多 10 份）。')
                          : h('div', { className: 'sc-timeline' },
                            detail.history.map((entry) => h('div', { className: 'sc-tl-item', key: entry.stamp },
                              h('div', { className: 'sc-tl-time' }, formatTime(entry.savedAt)),
                              h('div', { style: { marginTop: '3px' } },
                                h('button', { className: 'sc-btn', onClick: () => doRollback(entry.stamp), disabled: busy !== '' }, '回滚到这一版')))))),
                h('div', { className: 'sc-erp-foot' },
                  h('span', { className: 'sc-log' }, detail.source === 'draft' ? '草稿已保存' : '取自 product.md'),
                  h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                    h('button', { className: 'sc-btn', onClick: discardDraft, disabled: busy !== '' }, '放弃草稿'),
                    h('button', { className: 'sc-btn', onClick: saveDraft, disabled: busy !== '' }, '保存草稿'),
                    h('button', { className: 'sc-btn sc-btn-primary', onClick: () => publish([handle]), disabled: busy !== '' }, '发布到线上')))
              ))
              ))
    }

    function TaskPanel() {
      const [tasks, setTasks] = React.useState([])
      const [message, setMessage] = React.useState({ kind: '', text: '' })
      const [busy, setBusy] = React.useState('')

      const load = async () => {
        try {
          const result = await call('/erp/tasks')
          setTasks(result.tasks ?? [])
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        }
      }
      React.useEffect(() => { load() }, [])

      const save = async (key, patch) => {
        setBusy(key)
        try {
          await call('/erp/tasks', { key, ...patch })
          setMessage({ kind: 'ok', text: '已保存' })
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: cause.message })
        } finally {
          setBusy('')
        }
      }

      return h(Section, {
        title: '定时任务',
        desc: '日报、新订单提醒、低库存推送、每日对账的开关与时间集中在这里。',
        extra: h('button', { className: 'sc-btn', onClick: load }, '刷新'),
      },
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),
        h('table', { className: 'sc-table' },
          h('thead', null, h('tr', null,
            h('th', null, '任务'), h('th', null, '启用'), h('th', null, '时间'), h('th', null, '上次'), h('th', null, ''))),
          h('tbody', null, tasks.map((task) => h('tr', { key: task.key },
            h('td', null, task.name),
            h('td', null, h('input', {
              type: 'checkbox', checked: task.enabled === true,
              onChange: (event) => save(task.key, { enabled: event.target.checked }),
            })),
            h('td', null, String(task.time ?? '').includes(':')
              ? h('input', {
                type: 'time', value: task.time,
                onChange: (event) => setTasks(tasks.map((item) => item.key === task.key ? { ...item, time: event.target.value } : item)),
              })
              : h('span', { className: 'sc-log' }, task.time ?? '—')),
            h('td', { className: 'sc-log' }, task.last === '' ? '—' : formatTime(task.last)),
            h('td', null, String(task.time ?? '').includes(':')
              ? h('button', { className: 'sc-btn', disabled: busy !== '', onClick: () => save(task.key, { time: task.time }) }, busy === task.key ? '保存中…' : '保存时间')
              : null))))))
    }

    function StoresTab(props) {
      const t = props.t
      const [stores, setStores] = React.useState([])
      const [current, setCurrent] = React.useState('')
      const [status, setStatus] = React.useState(null)
      const [editing, setEditing] = React.useState('')
      const [form, setForm] = React.useState({ publicDomain: '', currency: 'USD', timezone: 'Asia/Shanghai', clientId: '', clientSecret: '' })
      const [addForm, setAddForm] = React.useState({ adminDomain: '', publicDomain: '', clientId: '', clientSecret: '' })
      const [globalForm, setGlobalForm] = React.useState({ dataRoot: '', syncConcurrency: 3, enableThemeWrite: false })
      const [setup, setSetup] = React.useState(null)
      const [importProducts, setImportProducts] = React.useState(false)
      const [setupBusy, setSetupBusy] = React.useState('')
      const [busy, setBusy] = React.useState('')
      const [message, setMessage] = React.useState({ kind: '', text: '' })

      const load = React.useCallback(async () => {
        try {
          const data = await call('/stores')
          setStores(data.stores ?? [])
          setCurrent(data.current ?? '')
          const next = await call('/status')
          setStatus(next)
          setGlobalForm({
            dataRoot: next.settings?.dataRoot ?? '',
            syncConcurrency: next.settings?.syncConcurrency ?? 3,
            enableThemeWrite: next.settings?.enableThemeWrite === true,
          })
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        }
      }, [])

      React.useEffect(() => { load() }, [load])

      const loadSetup = React.useCallback(async () => {
        try {
          setSetup(await call('/setup/status'))
        } catch {
          setSetup(null)
        }
      }, [])

      React.useEffect(() => { loadSetup() }, [loadSetup])

      const runSetup = async () => {
        setSetupBusy('init')
        setMessage({ kind: '', text: '' })
        try {
          const result = await call('/setup/init', { importProducts })
          const parts = []
          if (result.created.length > 0) parts.push(`新建 ${result.created.length} 项`)
          if (result.products.createdDirs.length > 0) parts.push(`商品分类 ${result.products.createdDirs.length} 个`)
          if (result.products.importedDirs.length > 0) parts.push(`导入商品 ${result.products.importedDirs.length} 个`)
          if (result.failed.length > 0) parts.push(`失败 ${result.failed.length} 项`)
          setMessage({
            kind: result.failed.length > 0 ? 'err' : 'ok',
            text: parts.length === 0 ? '工作区已完整，无需初始化' : `初始化完成：${parts.join(' · ')}${result.products.notice ? `（${result.products.notice}）` : ''}`,
          })
          await loadSetup()
          await load()
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
        } finally {
          setSetupBusy('')
        }
      }

      const run = async (action, fn) => {
        setBusy(action)
        setMessage({ kind: '', text: '' })
        try {
          const result = await fn()
          await load()
          return result
        } catch (cause) {
          setMessage({ kind: 'err', text: `${t('errorPrefix')}${cause.message}` })
          return null
        } finally {
          setBusy('')
        }
      }

      const switchStore = async (domain) => {
        await run('switch', async () => {
          setCurrent(domain)
          shopState.value = domain
          if (typeof props.onShopChange === 'function') await props.onShopChange(domain)
        })
      }

      const beginEdit = (entry) => {
        setEditing(entry.adminDomain)
        setForm({
          publicDomain: entry.publicDomain ?? '',
          currency: entry.currency ?? 'USD',
          timezone: entry.timezone ?? 'Asia/Shanghai',
          clientId: '',
          clientSecret: '',
        })
        setMessage({ kind: '', text: '' })
      }

      const saveEdit = async () => {
        await run('save', async () => {
          const result = await call('/stores/update', {
            adminDomain: editing,
            publicDomain: form.publicDomain.trim(),
            currency: form.currency,
            timezone: form.timezone,
            clientId: form.clientId.trim(),
            clientSecret: form.clientSecret.trim(),
          })
          setEditing('')
          setMessage({
            kind: result.test !== null && result.test.ok === false ? 'err' : 'ok',
            text: result.test === null ? '已保存' : result.test.ok ? `已保存，连接成功：${result.test.name}` : `已保存，但连接失败：${result.test.error}`,
          })
          if (typeof props.onShopChange === 'function') await props.onShopChange(current)
        })
      }

      const addStore = async () => {
        if (addForm.adminDomain.trim() === '') return
        await run('add', async () => {
          const result = await call('/stores/add', {
            adminDomain: addForm.adminDomain.trim(),
            publicDomain: addForm.publicDomain.trim(),
            clientId: addForm.clientId.trim(),
            clientSecret: addForm.clientSecret.trim(),
          })
          setAddForm({ adminDomain: '', publicDomain: '', clientId: '', clientSecret: '' })
          setMessage({
            kind: result.test.ok ? 'ok' : 'err',
            text: result.test.ok ? `已添加并连接：${result.test.name}` : `已添加，尚未连接${result.test.error ? `：${result.test.error}` : ''}`,
          })
        })
      }

      const saveGlobal = async () => {
        await run('global', async () => {
          await call('/settings', {
            dataRoot: globalForm.dataRoot.trim(),
            syncConcurrency: Number(globalForm.syncConcurrency) || 3,
            enableThemeWrite: globalForm.enableThemeWrite === true,
          })
          setMessage({ kind: 'ok', text: '全局设置已保存' })
          if (typeof props.onShopChange === 'function') await props.onShopChange(current)
        })
      }

      const currentEntry = stores.find((item) => item.adminDomain === current) ?? null
      const connected = status !== null && status.configured && status.connectionError === ''

      return h('div', null,
        message.text === '' ? null : h('div', { className: `sc-msg ${message.kind === 'err' ? 'sc-err' : 'sc-ok'}` }, message.text),

        h('div', { className: 'sc-grid' },
          h('div', { className: 'sc-stat' },
            h('div', { className: 'sc-stat-label' }, h('span', { className: `sc-dot`, style: { background: connected ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)' } }), '当前店铺'),
            h('div', { className: 'sc-stat-value', style: { fontSize: '17px' } }, currentEntry?.publicDomain || current || '—'),
            h('div', { className: 'sc-stat-hint' }, current || '')),
          h('div', { className: 'sc-stat' },
            h('div', { className: 'sc-stat-label' }, '连接状态'),
            h('div', { className: 'sc-stat-value', style: { fontSize: '17px' } }, connected ? '已连接' : '未连接'),
            h('div', { className: 'sc-stat-hint' }, status?.shop?.name ?? status?.connectionError ?? '')),
          h('div', { className: 'sc-stat' },
            h('div', { className: 'sc-stat-label' }, '币种 / 时区'),
            h('div', { className: 'sc-stat-value', style: { fontSize: '17px' } }, currentEntry?.currency ?? '—'),
            h('div', { className: 'sc-stat-hint' }, currentEntry?.timezone ?? '')),
          h('div', { className: 'sc-stat' },
            h('div', { className: 'sc-stat-label' }, '店铺数量'),
            h('div', { className: 'sc-stat-value' }, String(stores.length)),
            h('div', { className: 'sc-stat-hint' }, `权限 ${status?.scopes?.length ?? 0} 项`))),

        h(Section, {
          title: '店铺列表',
          desc: '切换店铺后，商品、订单、物流、SEO/GEO、日报、对账都指向该店铺。',
        },
          h('table', { className: 'sc-table' },
            h('thead', null, h('tr', null,
              h('th', null, '店铺'),
              h('th', null, '公开域名'),
              h('th', null, '币种 / 时区'),
              h('th', null, '令牌'),
              h('th', null, '状态'),
              h('th', null, ''))),
            h('tbody', null, stores.map((entry) => h('tr', { key: entry.adminDomain },
              h('td', null,
                entry.adminDomain,
                entry.isDefault ? h('span', { className: 'sc-chip sc-chip-adopt', style: { marginLeft: '6px' } }, '默认') : null,
                entry.adminDomain === current ? h('span', { className: 'sc-chip sc-chip-update', style: { marginLeft: '6px' } }, '当前') : null),
              h('td', null, entry.publicDomain || '—'),
              h('td', null, `${entry.currency} · ${entry.timezone}`),
              h('td', null, h('span', { className: `sc-chip ${entry.configured ? 'sc-chip-create' : 'sc-chip-adopt'}` }, entry.configured ? t('storeConfigured') : t('storeUnconfigured'))),
              h('td', null, entry.adminDomain === current && connected ? h('span', { className: 'sc-chip sc-chip-create' }, '已连接') : h('span', { className: 'sc-note', style: { margin: 0 } }, '—')),
              h('td', { className: 'sc-toolbar' },
                entry.adminDomain === current
                  ? null
                  : h('button', { className: 'sc-btn', style: { padding: '3px 9px', fontSize: '11px' }, disabled: busy !== '', onClick: () => switchStore(entry.adminDomain) }, '切换'),
                h('button', { className: 'sc-btn', style: { padding: '3px 9px', fontSize: '11px' }, disabled: busy !== '', onClick: () => beginEdit(entry) }, '编辑'),
                h('button', { className: 'sc-btn', style: { padding: '3px 9px', fontSize: '11px' }, disabled: busy !== '', onClick: () => run('test', () => call('/stores/test', { adminDomain: entry.adminDomain })) }, t('testConn')),
                entry.isDefault
                  ? null
                  : h('button', { className: 'sc-btn', style: { padding: '3px 9px', fontSize: '11px' }, disabled: busy !== '', onClick: () => run('default', () => call('/stores/default', { adminDomain: entry.adminDomain })) }, t('setDefault')),
                entry.primary
                  ? null
                  : h('button', { className: 'sc-btn sc-err', style: { padding: '3px 9px', fontSize: '11px' }, disabled: busy !== '', onClick: () => run('remove', () => call('/stores/remove', { adminDomain: entry.adminDomain })) }, t('removeStore'))))))) ),

        editing === '' ? null : h(Section, {
          title: `连接设置 · ${editing}`,
          desc: '令牌保存在 DSH 凭据库，按店铺分开；留空表示不修改。',
        },
          h('div', { className: 'sc-grid' },
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('publicDomain')),
              h('input', { className: 'sc-input', value: form.publicDomain, onChange: (event) => setForm({ ...form, publicDomain: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, '币种'),
              h('input', { className: 'sc-input', value: form.currency, onChange: (event) => setForm({ ...form, currency: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, '时区'),
              h('input', { className: 'sc-input', value: form.timezone, onChange: (event) => setForm({ ...form, timezone: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('clientId')),
              h('input', { className: 'sc-input', value: form.clientId, placeholder: '留空不修改', onChange: (event) => setForm({ ...form, clientId: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('clientSecret')),
              h('input', { className: 'sc-input', type: 'password', value: form.clientSecret, placeholder: '••••••••', onChange: (event) => setForm({ ...form, clientSecret: event.target.value }) }))),
          h('div', { className: 'sc-toolbar', style: { marginTop: '12px' } },
            h('button', { className: 'sc-btn sc-btn-primary', onClick: saveEdit, disabled: busy !== '' }, busy === 'save' ? t('testing') : t('saveAndTest')),
            h('button', { className: 'sc-btn', onClick: () => setEditing(''), disabled: busy !== '' }, '取消'))),

        h(Section, {
          title: '添加店铺',
          desc: '需要先在 Shopify 后台创建 Custom App，拿到 Admin API 令牌。',
        },
          h('div', { className: 'sc-grid' },
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, '店铺域名'),
              h('input', { className: 'sc-input', value: addForm.adminDomain, placeholder: 'xxx.myshopify.com', onChange: (event) => setAddForm({ ...addForm, adminDomain: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('publicDomain')),
              h('input', { className: 'sc-input', value: addForm.publicDomain, placeholder: 'xxx.com', onChange: (event) => setAddForm({ ...addForm, publicDomain: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('clientId')),
              h('input', { className: 'sc-input', value: addForm.clientId, onChange: (event) => setAddForm({ ...addForm, clientId: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, t('clientSecret')),
              h('input', { className: 'sc-input', type: 'password', value: addForm.clientSecret, onChange: (event) => setAddForm({ ...addForm, clientSecret: event.target.value }) }))),
          h('div', { className: 'sc-toolbar', style: { marginTop: '12px' } },
            h('button', { className: 'sc-btn sc-btn-primary', onClick: addStore, disabled: busy !== '' || addForm.adminDomain.trim() === '' }, t('addStore')))),

        h(Section, {
          title: '工作区',
          desc: '插件运行需要的数据目录与模板；新机器安装后点一次初始化即可。',
          extra: h('div', { className: 'sc-toolbar' },
            h('button', { className: 'sc-btn', onClick: loadSetup, disabled: setupBusy !== '' }, '刷新'),
            h('button', { className: 'sc-btn sc-btn-primary', onClick: runSetup, disabled: setupBusy !== '' },
              setupBusy === 'init' ? '初始化中…' : '初始化工作区')),
        },
          setup === null
            ? h('div', { className: 'sc-note', style: { marginTop: 0 } }, '正在检查工作区…')
            : h('div', null,
              h('table', { className: 'sc-table' },
                h('thead', null, h('tr', null, h('th', null, '目录'), h('th', null, '路径'), h('th', null, '状态'))),
                h('tbody', null,
                  setup.dirs.map((dir) => h('tr', { key: dir.dir },
                    h('td', null, dir.label),
                    h('td', { className: 'sc-mono' }, dir.dir),
                    h('td', null, h('span', { className: `sc-chip ${dir.exists ? 'sc-chip-create' : 'sc-chip-invalid'}` }, dir.exists ? '已存在' : '缺失')))),
                  setup.files.map((file) => h('tr', { key: file.file },
                    h('td', null, '成本模板'),
                    h('td', { className: 'sc-mono' }, file.file),
                    h('td', null, h('span', { className: `sc-chip ${file.exists ? 'sc-chip-create' : 'sc-chip-adopt'}` }, file.exists ? '已存在' : '待创建')))))),
              h('label', { className: 'sc-log', style: { display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '10px' } },
                h('input', { type: 'checkbox', checked: importProducts, onChange: (event) => setImportProducts(event.target.checked) }),
                '商品目录为空时，从线上导入商品（只在空目录生效）'),
              h('div', { className: 'sc-note' }, `数据根目录：${setup.root}`))),

        h(Section, {
          title: '全局设置',
          desc: '所有店铺共用；写主题默认关闭，发布前仍会自动备份。',
        },
          h('div', { className: 'sc-grid' },
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, '数据根目录'),
              h('input', { className: 'sc-input', value: globalForm.dataRoot, onChange: (event) => setGlobalForm({ ...globalForm, dataRoot: event.target.value }) })),
            h('label', { className: 'sc-field' },
              h('span', { className: 'sc-label' }, '同步并发'),
              h('input', { className: 'sc-input', value: String(globalForm.syncConcurrency), onChange: (event) => setGlobalForm({ ...globalForm, syncConcurrency: event.target.value }) }))),
          h('label', { className: 'sc-log', style: { display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '12px' } },
            h('input', { type: 'checkbox', checked: globalForm.enableThemeWrite, onChange: (event) => setGlobalForm({ ...globalForm, enableThemeWrite: event.target.checked }) }),
            t('allowThemeWrite')),
          h('div', { className: 'sc-toolbar', style: { marginTop: '12px' } },
            h('button', { className: 'sc-btn sc-btn-primary', onClick: saveGlobal, disabled: busy !== '' }, busy === 'global' ? '保存中…' : '保存全局设置'))),
        h(BackupPanel, null),
        h(Ga4Panel, null),
        h(TaskPanel, null),
      )
    }

    function ConsolePage(props) {
      const t = makeT(props)
      const { status, error, reload } = useStatus()
      const [tab, setTab] = React.useState('overview')
      const [logs, setLogs] = React.useState([])
      const [stores, setStores] = React.useState([])
      const [shop, setShop] = React.useState('')
      const [shopKey, setShopKey] = React.useState(0)

      // 切页签或窗口重新聚焦时刷新连接状态：在设置里刚填完凭据，回到控制台应立刻显示「已连接」
      React.useEffect(() => { reload() }, [tab])
      React.useEffect(() => {
        const onFocus = () => { reload() }
        window.addEventListener('focus', onFocus)
        return () => window.removeEventListener('focus', onFocus)
      }, [])

      const loadStores = React.useCallback(async () => {
        try {
          const data = await call('/stores')
          setStores(data.stores ?? [])
          if (shop === '') setShop(data.current ?? '')
        } catch {
          setStores([])
        }
      }, [shop])

      const loadLogs = React.useCallback(async () => {
        try {
          const data = await call('/log?limit=12')
          setLogs(data.entries ?? [])
        } catch {
          setLogs([])
        }
      }, [])

      React.useEffect(() => { loadLogs() }, [loadLogs, tab])
      React.useEffect(() => { loadStores() }, [loadStores])

      const refreshAll = async () => {
        await reload()
        await loadLogs()
      }

      const [syncInfo, setSyncInfo] = React.useState('')
      const [syncing, setSyncing] = React.useState(false)
      const [tabSync, setTabSync] = React.useState(null)
      const runTabSync = async () => {
        if (tabSync === null) return
        setSyncing(true)
        try {
          await tabSync.run()
        } catch (cause) {
          setSyncInfo(`同步失败：${cause.message}`)
        } finally {
          setSyncing(false)
        }
      }

      const syncAll = async () => {
        setSyncing(true)
        setSyncInfo('')
        try {
          const result = await call('/sync/all', {})
          setSyncInfo(`已同步：订单 +${result.orders.added}（共 ${result.orders.total}）· 商品线上变更 ${result.changes} 个 · ${formatTime(result.at)}`)
          await refreshAll()
        } catch (cause) {
          setSyncInfo(`同步失败：${cause.message}`)
        } finally {
          setSyncing(false)
        }
      }

      const handleShopChange = async (domain) => {
        if (typeof domain === 'string' && domain !== '') {
          shopState.value = domain
          setShop(domain)
          setShopKey((count) => count + 1)
        }
        await reload()
        await loadStores()
      }

      const switchShop = async (value) => {
        if (value === shop) return
        await handleShopChange(value)
      }

      const connected = status !== null && status.configured && status.connectionError === ''
      const pageMeta = {
        overview: { zone: 'ops', eyebrow: '运营 · 概览', title: '今天的经营情况', desc: '连接状态、昨日指标、待办与最近操作。切换店铺用右上角下拉，管理店铺去「店铺」页签。' },
        products: { zone: 'ops', eyebrow: '运营 · 商品', title: '本地文件即商品主数据', desc: '左边选商品，右边改字段与图片；保存只写本地草稿，点「发布到线上」才按字段差异写入。' },
        inventory: { zone: 'ops', eyebrow: '运营 · 库存与补货', title: '哪些 SKU 该补货', desc: '按安全库存规则比对线上库存，算出建议补货量；只读 Admin API，导出清单后线下采购。' },
        aftersale: { zone: 'ops', eyebrow: '运营 · 售后', title: '退款、退货与拒付', desc: '把需要人工处理的售后集中到一页：按类型筛选、按已等待天数排序，超时标红；只读，处理仍在 Shopify 后台完成。' },
        orders: { zone: 'ops', eyebrow: '运营 · 订单', title: '订单导出', desc: '按区间拉取订单，导出 Excel（订单 / 明细 / 元信息），可选脱敏。' },
        shipping: { zone: 'ops', eyebrow: '运营 · 物流', title: '发货与运单', desc: '查看发货状态、承运商与运单号，一键复制或打开追踪页。' },
        themes: { zone: 'ops', eyebrow: '运营 · 模板', title: '主题备份与发布', desc: '默认只备份代码与配置；发布前自动备份，写主题需在「店铺」页开启。' },
        seogeo: { zone: 'growth', eyebrow: '增长 · 搜索与 AI', title: 'SEO / GEO 审计', desc: 'SEO 看商品/集合/页面的内容与字段，GEO 看结构化数据素材与主题输出；全部只读 Admin API，不抓取页面。' },
        daily: { zone: 'growth', eyebrow: '增长 · 日报', title: '每日推送与新订单提醒', desc: '每天定时把昨日汇总推到钉钉或微信；有新订单也可以即时提醒。' },
        reconcile: { zone: 'growth', eyebrow: '增长 · 对账', title: '按 SKU 毛利', desc: '按区间拉订单与退款，按 SKU 汇总销售额、退款、运费、手续费与成本。' },
        stores: { zone: 'admin', eyebrow: '设置 · 店铺', title: '店铺与工作区', desc: '连接设置、多店铺、数据目录与全局参数；凭据保存在 DSH 凭据库。' },
        guide: { zone: 'admin', eyebrow: '帮助 · 使用说明', title: '从零开始用起来', desc: '按顺序完成即可开始；已经有商品和连接的可跳过前两步。' },
      }
      const zoneColor = { ops: ['#2563eb', '#eef4ff'], growth: ['#7c3aed', '#f5f0ff'], admin: ['#475467', '#f2f4f7'] }
      const meta = pageMeta[tab] ?? pageMeta.overview
      const zone = zoneColor[meta.zone] ?? zoneColor.ops

      return h('div', { className: 'sc-console' },
        h('style', null, css),
        h('div', { className: 'sc-shell' },
          h('div', { className: 'sc-topbar' },
            h('div', null,
              h('div', { className: 'sc-console-title' }, t('title')),
              h('div', { className: 'sc-console-sub' }, t('subtitle'))),
            h('div', { className: 'sc-topbar-actions' },
              h('span', { className: `sc-pill ${connected ? 'sc-pill-ok' : 'sc-pill-bad'}` },
                h('span', { className: 'sc-dot', style: { background: connected ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)' } }),
                connected ? (status?.shop?.name ?? '已连接') : '未连接'),
              h('select', {
                className: 'sc-input',
                value: shop,
                onChange: (event) => switchShop(event.target.value),
                style: { width: 'auto' },
              }, stores.map((item) => h('option', { key: item.adminDomain, value: item.adminDomain },
                `${item.publicDomain || item.adminDomain}${item.isDefault ? ' · 默认' : ''}`))),
              error !== '' ? h('span', { className: 'sc-log sc-err' }, error) : null,
              h('button', { className: 'sc-btn', onClick: syncAll, disabled: syncing }, syncing ? '同步中…' : '同步数据'),
              h('button', { className: 'sc-btn', onClick: refreshAll }, t('refresh')))),
        h('div', { className: 'sc-tabs' },
          h('div', { className: 'sc-tabgroup sc-tabgroup-ops' },
            h('button', { className: `sc-tab ${tab === 'overview' ? 'sc-tab-active' : ''}`, onClick: () => setTab('overview') }, t('overview')),
            h('button', { className: `sc-tab ${tab === 'products' ? 'sc-tab-active' : ''}`, onClick: () => setTab('products') }, t('products')),
            h('button', { className: `sc-tab ${tab === 'orders' ? 'sc-tab-active' : ''}`, onClick: () => setTab('orders') }, t('orders')),
            h('button', { className: `sc-tab ${tab === 'shipping' ? 'sc-tab-active' : ''}`, onClick: () => setTab('shipping') }, t('shipping')),
            h('button', { className: `sc-tab ${tab === 'inventory' ? 'sc-tab-active' : ''}`, onClick: () => setTab('inventory') }, '库存'),
            h('button', { className: `sc-tab ${tab === 'aftersale' ? 'sc-tab-active' : ''}`, onClick: () => setTab('aftersale') }, '售后'),
            h('button', { className: `sc-tab ${tab === 'themes' ? 'sc-tab-active' : ''}`, onClick: () => setTab('themes') }, t('themes'))),
          h('div', { className: 'sc-tabgroup sc-tabgroup-growth' },
            h('button', { className: `sc-tab ${tab === 'seogeo' ? 'sc-tab-active' : ''}`, onClick: () => setTab('seogeo') }, t('seoGeo')),
            h('button', { className: `sc-tab ${tab === 'daily' ? 'sc-tab-active' : ''}`, onClick: () => setTab('daily') }, t('daily')),
            h('button', { className: `sc-tab ${tab === 'reconcile' ? 'sc-tab-active' : ''}`, onClick: () => setTab('reconcile') }, t('reconcile'))),
          h('div', { className: 'sc-tabgroup sc-tabgroup-admin' },
            h('button', { className: `sc-tab ${tab === 'stores' ? 'sc-tab-active' : ''}`, onClick: () => setTab('stores') }, '店铺'),
            h('button', { className: `sc-tab ${tab === 'guide' ? 'sc-tab-active' : ''}`, onClick: () => setTab('guide') }, '使用说明'))),
        syncInfo === '' ? null : h('div', { className: 'sc-note' }, syncInfo),
        status !== null && (status.settings?.adminDomain ?? '') === ''
          ? h('div', { className: 'sc-msg sc-err', style: { marginBottom: '10px' } },
            '还没有连接店铺：打开 设置 → Shopify，按三步向导填写域名与凭据。')
          : null,
        h('div', { className: 'sc-pagehead', style: { '--zone': zone[0], '--zone-soft': zone[1] } },
          h('div', null,
            h('div', { className: 'sc-eyebrow' }, meta.eyebrow),
            h('div', { className: 'sc-headline' }, meta.title),
            h('div', { className: 'sc-headdesc' }, meta.desc)),
          h('div', { className: 'sc-head-actions' },
            tabSync === null ? null : h('button', {
              className: 'sc-btn sc-btn-primary', onClick: runTabSync, disabled: syncing,
            }, syncing ? '同步中…' : tabSync.label))),
        h('div', { key: shopKey },
          tab === 'overview'
          ? h(OverviewTab, {
            t, status, logs,
            onGoProducts: () => setTab('products'),
            onGoStores: () => setTab('stores'),
            onNavigate: (next) => setTab(next),
          })
          : tab === 'orders'
            ? h(OrdersTab, { t, registerSync: setTabSync })
            : tab === 'shipping'
              ? h(LogisticsTab, { t, registerSync: setTabSync })
              : tab === 'themes'
                ? h(TemplatesTab, { t })
                : tab === 'seogeo'
                  ? h(SeoGeoTab, { t })
                  : tab === 'daily'
                    ? h(DailyTab, { t })
                    : tab === 'reconcile'
                      ? h(ReconcileTab, { t })
                      : tab === 'stores'
                        ? h(StoresTab, { t, onShopChange: handleShopChange })
                        : tab === 'guide'
                          ? h(GuideTab, { onNavigate: (next) => setTab(next) })
                          : tab === 'inventory'
                            ? h(InventoryPage, { registerSync: setTabSync })
                            : tab === 'aftersale'
                              ? h(AftersaleTab, { registerSync: setTabSync })
                              : h(ErpProductsTab, { t, onApplied: refreshAll, status, registerSync: setTabSync })),
        ),
      )
    }

    function ShopifyIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 18
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true,
        style: { display: 'block', opacity: props.active ? 1 : 0.72 },
      },
      h('path', {
        d: 'M5.5 8.2h13l1.2 11a1.6 1.6 0 0 1-1.6 1.8H6a1.6 1.6 0 0 1-1.6-1.8z',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M9 8.2V6.4a3 3 0 0 1 6 0v1.8',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
      }),
      h('path', {
        d: 'M12.4 11.2l-2.2 3.8h1.9l-.5 3 2.7-4.2h-1.9z',
        fill: 'currentColor',
      }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'shopify-connector: locale')
        ctx.effect(
          () => ctx.slots.inject('settings.section', () => ctx.slots.register({
            name: 'settings.section',
            id: 'shopify',
            order: 18,
            label: () => 'Shopify',
          }, SettingsPage)),
          'shopify-connector: settings page',
        )
        ctx.effect(
          () => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 20,
            locale: NS,
            label: () => 'Shopify 控制台',
          }, ShopifyIcon)),
          'shopify-connector: console entry',
        )
        ctx.effect(
          () => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
            locale: NS,
          }, ConsolePage)),
          'shopify-connector: console panel',
        )
      },
    }
  },
})
