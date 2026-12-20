> 本地修订版 v2.6 · 2026-12-20　请先读[本轮变更与执行边界](../../references/search-202612.md)。下面保留原团队的工作台文档，历史验收与旧功能规划以本轮复测和版本说明为准。

# SEO Copilot 插件 + 工作台 PRD

> **Superseded by V2:** 本文保留为历史功能账本。新的权威产品、研究、规则、接口和验收规范见 [PRD-seo-evidence-decision-system-v2.md](./PRD-seo-evidence-decision-system-v2.md)。本文中的完成勾选和历史 verifier 结果不能替代当前真实运行证据。

当前 verifier 唯一来源是 `verifier-manifest.mjs`；完整 CLI/CI 验收使用 `node scripts/run-verifiers.mjs --suite=all --include-privileged`。当前登记 68 个 verifier；`verify-prd-v2.mjs` 与 `verify-outcome-validation-v2.mjs` 为 CLI/CI 专用，不进入插件 suite。

版本：v2.0 草案  
产品形态：Chrome 插件 + 本地 SEO 工作台 + 数据管道 + 任务队列  
产品参考：SEMrush 的完整 SEO 工作流 + AITDK 的轻量浏览器小组件体验  
目标用户：SEO 小白、内容运营、独立站站长、增长团队、SEO 专家、开发团队  
核心定位：让用户在浏览网页时像 AITDK 一样一键看懂页面 SEO，同时在后台拥有 SEMrush 式的站点审计、关键词、竞品、排名、外链、GSC 数据和任务闭环。

---

## 1. 产品定义

### 1.1 一句话

一个“打开页面就能看懂、回到工作台就能执行”的 SEO Copilot：前端像 AITDK 一样轻，能力像 SEMrush 一样完整。

### 1.2 核心问题

用户现在面临的问题不是“缺一个 title 检查器”，而是：

- 看页面时，不知道 Google 能不能收录。
- 做 SEO 时，不知道优先修哪个页面。
- 做关键词时，不知道哪些词能做承接页。
- 看竞品时，不知道竞品反复使用的长尾结构是什么。
- 看排名时，不知道哪些词已经 rank、哪些词丢失、哪些词缺页面。
- 看 GSC 时，不知道 impressions/clicks/query/page 怎么变成任务。
- 看外链时，不知道哪些是风险，哪些是机会。
- 看一堆报告时，不知道下一步谁去做、做到哪里、怎么验收。

### 1.3 产品目标

- 插件端：让用户在任意网页上一键完成 AITDK 式 SEO 快速诊断。
- 工作台端：提供 SEMrush 式模块化 SEO 系统。
- 数据端：接入 GSC、CSV、爬虫、PageSpeed、排名、竞品和外链数据。
- 执行端：把问题自动变成 P0/P1/P2 任务、内容 brief、落地页建议和修复 ticket。
- 验证端：每个修复项都有可复查标准，不停留在“建议”。

### 1.4 非目标

短期不承诺：

- 绕过 Google Search Console 手动 Request Indexing。
- 绕过 SEMrush 账号权限抓取付费数据。
- 直接保证排名增长。
- 未经用户确认自动改线上站点。
- 替代所有企业级爬虫基础设施。

---

## 2. 产品总树状图

```mermaid
mindmap
  root((SEO Copilot))
    入口层
      Chrome 插件
        当前页小白体检
        AITDK 快捷工具
        页面高亮
        复制报告
        发送到工作台
      本地工作台
        多站点 Profile
        项目首页
        数据导入
        自动快照
        任务队列
      命令行/自动化
        daily GSC
        weekly snapshot
        crawl site
        build keyword matrix
        generate tasks
        export report
    页面级 AITDK 能力
      TDK 检查
        title
        description
        keywords
        SERP 预览
      Indexability
        meta robots
        googlebot
        noindex
        X-Robots-Tag
        robots txt 阻断
      Canonical
        是否存在
        是否唯一
        是否自指
        是否 200
        canonical 链
      H 标签结构
        H1 数量
        H2-H6 层级
        空标题
        页面高亮
      内容可见性
        SSR 可见正文
        客户端渲染风险
        可见字数
        HTML 体积
        Google 2MB fetch 风险
      图片
        缺 alt
        缺尺寸
        大图
        lazy loading
      链接
        内链
        外链
        nofollow
        sponsored
        ugc
        空锚文本
        target blank noopener
      Schema
        JSON-LD
        Microdata
        RDFa
        Rich Result 类型
        解析错误
      Social
        OG
        Twitter Card
        分享图
      性能
        PageSpeed 快捷入口
        Core Web Vitals
        LCP/INP/CLS
    SEMrush 式工作台
      Site Audit
        Crawl Overview
        Errors
        Warnings
        Notices
        Indexability
        HTTPS
        International SEO
        Core Web Vitals
        Internal Linking
        Structured Data
        Crawl Depth
        Redirect Chains
        Broken Links
        Duplicate Content
      On Page SEO Checker
        Ideas 总览
        Strategy Ideas
        SERP Features Ideas
        Content Ideas
        Semantic Ideas
        Backlink Ideas
        Technical Ideas
        UX Ideas
        Page Ideas 明细
      Keyword Overview
        Volume
        KD
        Intent
        CPC
        SERP Features
        Trend
        Keyword Variations
        Questions
        Related Keywords
      Keyword Magic
        全量关键词
        分组
        Intent
        Volume
        KD
        Word Count
        Include/Exclude
        Long-tail Pattern
        Cluster
      Keyword Gap
        Missing
        Weak
        Strong
        Shared
        Untapped
        Competitor Landing Page
        My Landing Page
      Position Tracking
        Current Rankings
        Changes
        Winners
        Losers
        Tags
        Devices
        Locations
        SERP Features
      Backlink Analytics
        Referring Domains
        Backlinks
        Authority
        Anchors
        Lost/New
        Competitor Links
      Backlink Audit
        Toxic Score
        Anchor Risk
        Link Network Risk
        Disavow Candidates
        Outreach/Remove
      AI Visibility
        Prompt Tracking
        Mention Tracking
        Citation Tracking
        AI Overview Presence
        LLM Answer Share
      Content Brief
        Target Query
        Intent
        SERP Analysis
        Competitor Structure
        H2/H3 Outline
        FAQ
        Entities
        Internal Links
      Landing Page Tasks
        Missing Page
        Rewrite Page
        Merge Page
        Noindex Page
        Add Internal Links
        Add Schema
        Improve CTR
    数据层
      GSC
        Search Analytics
        Pages
        Queries
        CTR
        Position
        Sitemaps
        URL Inspection 手动/导入
      CSV 导入
        SEMrush Keyword Overview
        SEMrush Keyword Magic
        On Page SEO Checker
        Position Tracking
        Keyword Gap
        Backlink Analytics
        Backlink Audit
        AI Visibility
        Screaming Frog
        GA4
      爬虫
        HTTP Status
        Meta
        Canonical
        Robots
        Headings
        Links
        Images
        Schema
        Rendered DOM
      数据库
        SQLite
        site_profiles
        pages
        queries
        rankings
        keywords
        competitors
        backlinks
        tasks
        snapshots
    自动化闭环
      采集
        插件采集当前页
        爬虫采集全站
        GSC 拉取真实搜索数据
        CSV 导入第三方数据
      分析
        页面技术诊断
        关键词矩阵
        竞品差距
        排名变化
        内容缺口
        外链风险
      决策
        P0/P1/P2 优先级
        页面保留/合并/删除/noindex
        新建承接页
        内容重写
        内链任务
      执行
        任务队列
        PR patch
        Markdown brief
        Excel 报告
        Jira/Linear/GitHub Issue
      验证
        插件复查
        爬虫复查
        GSC 复查
        排名复查
        报告归档
```

---

## 3. 核心用户流程

### 3.1 小白单页体检流程

1. 用户打开任意网页。
2. 点击 SEO Copilot 插件。
3. 插件显示：
   - 总分。
   - 这页能不能被 Google 收录。
   - Google 能不能看懂页面主题。
   - 搜索结果展示是否完整。
   - 哪些地方要先修。
4. 用户点击“标出问题”。
5. 页面上直接高亮 H 标签、缺 alt 图片、nofollow 链接、canonical 状态。
6. 用户点击“复制给开发”。
7. 插件生成修复 ticket。
8. 修复后重新检查。

闭环标准：

- 用户知道问题。
- 用户知道为什么。
- 用户知道怎么修。
- 用户能复查是否修好。

### 3.2 SEMrush 式全站审计流程

1. 用户在工作台创建站点 Profile。
2. 输入站点域名、语言、市场、竞品。
3. 启动 Crawl。
4. 导入 GSC / SEMrush / Screaming Frog / GA4 CSV。
5. 工作台生成 Site Audit。
6. 系统把问题分成：
   - P0：影响收录。
   - P1：影响理解/排名。
   - P2：增强机会。
   - P3：质量和体验。
7. 用户进入任务队列。
8. 开发/内容团队处理。
9. 再次 crawl/GSC 验证。

### 3.3 关键词矩阵流程

1. 导入 Keyword Overview。
2. 导入 Keyword Magic 全量关键词。
3. 导入 GSC query/page。
4. 导入 Position Tracking。
5. 系统合并：
   - 关键词。
   - 搜索量。
   - KD。
   - intent。
   - 当前排名。
   - 当前承接页。
   - 竞品承接页。
6. 系统输出：
   - 已 rank 关键词。
   - 丢失关键词。
   - weak 关键词。
   - missing 关键词。
   - 高意图长尾。
   - 值得新建页面的词。
   - 应该合并/重写的页面。

### 3.4 竞品差距流程

1. 用户配置 3-5 个竞品域名。
2. 导入 Keyword Gap / Organic Research / Position CSV。
3. 系统抽取竞品长尾结构：
   - best X for Y
   - AI X alternative
   - X vs Y
   - free X tool
   - X for creators
4. 系统对比我的站点：
   - 竞品有页面，我没有。
   - 竞品排名，我没有排名。
   - 竞品有内链结构，我没有。
   - 竞品有 Schema/FAQ，我没有。
5. 输出页面任务：
   - 新建 landing page。
   - 加强现有页。
   - 创建 hub-spoke。
   - 写 content brief。

### 3.5 内容 Brief 流程

1. 用户选择目标关键词。
2. 系统读取：
   - Keyword Magic。
   - GSC。
   - 竞品 SERP。
   - Keyword Gap。
   - 当前页面内容。
3. 生成 brief：
   - 页面目标。
   - 搜索意图。
   - 标题建议。
   - H1/H2/H3。
   - 必须覆盖实体。
   - FAQ。
   - 内链入口。
   - Schema 建议。
   - 竞品对比。
4. 用户复制给写手/AI/开发。
5. 发布后进入 Position Tracking 验证。

---

## 4. 功能点 Checklist：SEMrush + AITDK 完整版

### 4.1 插件端：AITDK 式页面小组件

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| 历史记录 | 当前页 SEO 总分 | 已被 V2 决策摘要取代 | 保留兼容字段，不作为 UI 或结论 |
| ✅ | title 检查 | 长度、缺失、可读性 | `document.title` |
| ✅ | description 检查 | 长度、缺失 | meta description |
| ✅ | canonical 检查 | 缺失、host mismatch | link canonical |
| ✅ | robots/noindex 检查 | 是否禁止收录 | meta robots/googlebot |
| ✅ | H1 检查 | 缺失/多个 | DOM headings |
| ✅ | lang 检查 | 语言标记 | html lang |
| ✅ | 图片 alt 检查 | 缺 alt | img alt |
| ✅ | 链接检查 | 内链/外链/nofollow/noopener | a[href] |
| ✅ | Schema 检查 | JSON-LD 数量/类型/错误 | JSON.parse |
| ✅ | 页面高亮 H 标签 | 可视化定位 | content script |
| ✅ | 页面高亮缺 alt 图片 | 可视化定位 | content script |
| ✅ | 外部工具入口 | Google/PageSpeed/Rich Results | URL 模板 |
| ✅ | SERP 预览 | 类似 AITDK 预览搜索结果 | popup UI |
| ✅ | 页面 SEO 截图 | 报告带页面截图 | `chrome.tabs.captureVisibleTab` 复制可见区域截图 |
| ✅ | X-Robots-Tag | 读取响应头 | extension fetch headers |
| ✅ | robots.txt 解析 | 判断是否阻断当前页/资源 | fetch + lightweight robots parser |
| ✅ | sitemap 包含当前 URL | 检查 sitemap 是否收录 | robots sitemap + default sitemap + sitemap index |
| ✅ | canonical 状态码 | canonical URL 是否 200 | fetch GET + redirect final URL |
| ✅ | hreflang 检查 | 多语言站必需 | alternate hreflang |
| ✅ | SSR/CSR 风险 | 初始 HTML vs DOM 差异 | fetch raw HTML + compare DOM |
| ✅ | 2MB fetch 风险 | Google 抓取窗口 | raw HTML bytes |
| ✅ | Core Web Vitals 轻量提示 | LCP/FCP 初步信号 | browser performance entries；真实 CrUX 仍需 PageSpeed/CrUX |
| ✅ | 发送当前页到工作台 | 页面沉淀到项目 | local API POST `/api/page-audits`，后端离线不伪造成功 |
| ✅ | 本地工作台接收审计 | page audit 真正持久化 | `workbench-api.mjs` JSON DB |
| ✅ | 本地历史 | 最近审计可回看 | Chrome local storage |
| ✅ | JSON 导出 | 当前审计可转移/入库 | Clipboard JSON payload |
| ✅ | 统一操作反馈 | 复制/标记/导出失败可见 | action wrapper |
| ✅ | P0 分数封顶 | blocker 不被轻项稀释 | score cap rules |

### 4.2 Site Audit

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | 全站 URL 爬取 | 建立 URL inventory | bounded crawler + sitemap seed |
| ✅ | HTTP 状态码 | 200/3xx/4xx/5xx | fetch/head + imported crawl rows |
| ✅ | Redirect chain | 跳转链 | follow redirect trace |
| ✅ | Broken links | 断链 | link graph + status |
| ✅ | Indexability | noindex/robots/canonical | HTML + headers |
| ✅ | Canonical conflicts | 多 canonical/跨域/非自指 | canonical graph |
| ✅ | Duplicate title | 重复标题 | DB group by title |
| ✅ | Duplicate description | 重复描述 | DB group by description |
| ✅ | Missing H1 | 缺 H1 | parser |
| ✅ | Multiple H1 | 多 H1 | parser |
| ✅ | Thin content | 内容过薄 | word count + quality rubric |
| ✅ | Image alt | 图片缺 alt | parser |
| ✅ | Structured data | Schema 错误 | JSON-LD parser |
| ✅ | Internal link depth | 点击深度 | graph BFS |
| ✅ | Orphan pages | sitemap/GSC 有但 crawl 没有 | URL set diff |
| ✅ | HTTPS issues | mixed content/http URL | parser |
| ✅ | International SEO | hreflang return tag | hreflang graph |
| ✅ | Core Web Vitals | 页面速度 | PSI/CrUX/manual import |
| ✅ | Crawl 报告 | errors/warnings/notices | workbench DB + UI + reports |

### 4.3 On Page SEO Checker

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | Page Ideas 总览 | 类 SEMrush ideas | page + issue aggregation |
| ✅ | Technical Ideas | 技术问题 | crawl evidence |
| ✅ | Content Ideas | 内容缺口 | imported ideas + SERP/quality evidence |
| ✅ | Semantic Ideas | 相关实体/词 | keyword/entity/brief rules |
| ✅ | Strategy Ideas | 页面定位建议 | intent classifier + agent review |
| ✅ | SERP Feature Ideas | FAQ/HowTo/Review 等 | SERP feature import |
| ✅ | UX Ideas | 性能/移动端 | PSI/CrUX/manual import |
| ✅ | Backlink Ideas | 页面外链机会 | backlink + competitor |
| ✅ | Ideas CSV 解析器 | 184 ideas/29 pages | CSV parser |
| ✅ | Ideas -> Tasks | 自动生成任务 | task generator |

### 4.4 Keyword Overview

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | 单词概览 | Volume/KD/CPC/Intent | SEMrush CSV parser |
| ✅ | SERP Features | 当前 SERP 特征 | CSV/imported SERP evidence |
| ✅ | Trend | 趋势 | monthly/trend fields |
| ✅ | Keyword Variations | 变体词 | parser + keyword intelligence |
| ✅ | Questions | 问题词 | parser + keyword intelligence |
| ✅ | Related Keywords | 相关词 | parser + structure map |
| ✅ | Overview -> Matrix | 合并到关键词矩阵 | workbench DB join |

### 4.5 Keyword Magic

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | 全量关键词导入 | 例如 408 个词 | CSV parser |
| ✅ | Intent 分类 | informational/commercial/transactional | SEMrush field + classifier |
| ✅ | 长尾结构抽取 | 反复出现的 modifier | n-gram/pattern mining |
| ✅ | 聚类 | topic cluster | rules + imported evidence |
| ✅ | Include/Exclude | 过滤词 | UI filters |
| ✅ | 搜索量/KD 阈值 | 机会筛选 | query filter |
| ✅ | 承接页建议 | 是否需要新页面 | keyword-page matcher |

### 4.6 Keyword Gap

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | Missing keywords | 竞品有我没有 | CSV parser |
| ✅ | Weak keywords | 我排名弱于竞品 | rank compare |
| ✅ | Strong keywords | 我强于竞品 | rank compare |
| ✅ | Shared keywords | 共同排名词 | set join |
| ✅ | Untapped keywords | 多竞品覆盖我没有 | competitor matrix |
| ✅ | 竞品 URL 映射 | 竞品哪个页面承接 | landing URL field |
| ✅ | 我的 URL 映射 | 我有没有承接页 | URL matcher |
| ✅ | Gap -> Brief | 差距生成内容 brief | generator |

### 4.7 Position Tracking

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | Current Rankings | 当前排名 | CSV parser |
| ✅ | Changes | 排名变化 | snapshot diff |
| ✅ | Winners/Losers | 上升/下降词 | delta |
| ✅ | Tags | 关键词分组 | imported fields |
| ✅ | Device/Location | 设备/地区 | imported fields |
| ✅ | SERP Features | 功能位变化 | imported fields |
| ✅ | Alerts | 排名异常提醒 | rules |
| ✅ | Rank -> Tasks | 下降词生成任务 | task generator |

### 4.8 Backlink Analytics / Audit

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | Referring Domains | 引荐域名 | CSV parser |
| ✅ | Backlinks | 外链明细 | parser |
| ✅ | Authority Score | 域名质量 | field |
| ✅ | Anchor Text | 锚文本 | group by anchor |
| ✅ | New/Lost Links | 新增/丢失 | snapshot diff |
| ✅ | Toxic Score | 风险 | SEMrush field/rules |
| ✅ | Disavow Candidates | 拒绝候选 | rule engine |
| ✅ | Competitor Links | 竞品外链机会 | gap analysis |
| ✅ | Link Tasks | outreach/remove/disavow | task queue |

### 4.9 AI Visibility

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | Prompt Tracking | 提示词监控 | CSV/import |
| ✅ | Mention Tracking | 品牌是否被提及 | parser |
| ✅ | Citation Tracking | 是否被引用 | parser |
| ✅ | AI Overview Presence | Google AI Overview 出现 | manual/CSV |
| ✅ | Competitor Mentions | 竞品被提及 | compare |
| ✅ | Prompt -> Content Gap | 生成内容任务 | brief generator |

### 4.10 GSC 数据层

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | OAuth 授权 | 本机 start/callback + PKCE + Secret Vault；真实授权依赖 Google callback | GSC setup guide + OAuth start/callback + encrypted vault |
| ✅ | Search Analytics | query/page/clicks/impressions | GSC CSV/local SQLite/API pipe |
| ✅ | GSC 连接向导 | 诊断检查、下一步、配置模板、真实性边界 | Traffic panel setup guide |
| ✅ | Page 数据 | 页面表现 | dimensions page/local rows |
| ✅ | Query 数据 | 查询表现 | dimensions query/local rows |
| ✅ | Query x Page | 关键词到页面 | dimensions query,page/local rows |
| ✅ | Sitemap 状态 | 公开 sitemap 诊断已闭环；Service Account 可只读列出 GSC Sitemaps submitted/download/error/warning，权限/网络不足时返回结构化诊断 | public XML diagnostics + readonly GSC Sitemaps API via service account |
| ✅ | URL Inspection 导入 | 手动结果导入 | CSV/manual fields |
| ✅ | CTR Opportunity | 高曝光低点击 | rules |
| ✅ | Decay Detection | 衰退页面 | time-series diff |

### 4.11 关键词矩阵

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | keyword_id | 统一关键词实体 | workbench DB |
| ✅ | volume/KD/intent | 市场数据 | SEMrush parser |
| ✅ | gsc clicks/impressions | 搜索现实 | GSC/local SQLite/CSV |
| ✅ | current rank | 排名 | Position Tracking |
| ✅ | competitor rank | 竞品排名 | Gap/Organic CSV |
| ✅ | my landing page | 我的承接页 | URL matcher |
| ✅ | competitor landing page | 竞品承接页 | CSV field |
| ✅ | page status | 页面是否存在/可索引 | Site Audit |
| ✅ | action | keep/rewrite/create/merge/noindex | rules |

### 4.12 内容 Brief

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | 搜索意图 | 为什么搜这个词 | classifier |
| ✅ | 页面类型 | blog/landing/tool/category | rules |
| ✅ | 标题建议 | title/H1 | generator |
| ✅ | 大纲 | H2/H3 | deterministic generator + imported evidence |
| ✅ | FAQ | 问题词 | Keyword Magic Questions |
| ✅ | 实体覆盖 | 必须出现的概念 | content quality/entity rules |
| ✅ | 内链建议 | 从哪些页链入 | link graph |
| ✅ | Schema 建议 | Article/FAQ/Product | rules |
| ✅ | 竞品对比 | 竞品覆盖什么 | SERP parser/import |
| ✅ | Brief 导出 | Markdown report | exporter |

### 4.13 任务队列

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | P0/P1/P2/P3 | 优先级 | rule engine |
| ✅ | 技术任务 | canonical/noindex/404/schema | Site Audit |
| ✅ | 内容任务 | brief/rewrite/FAQ | Keyword matrix |
| ✅ | 内链任务 | anchor/source/target | link graph |
| ✅ | 外链任务 | outreach/disavow | backlink audit |
| ✅ | 状态流转 | todo/doing/done/verified | workbench DB |
| ✅ | Owner | 责任人 | 内联排期表单 |
| ✅ | Due date | 截止日期 | 内联排期表单 |
| ✅ | 验证证据 | 修复后截图/数据 | 内联 proof 表单 + snapshot/proof |

### 4.14 报告

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | Markdown 报告 | 周报/月报 | template |
| ✅ | Excel 报告 | 表格交付 | SpreadsheetML exporter |
| ✅ | PDF 报告 | 客户交付 | binary PDF base64 |
| ✅ | 页面级报告 | 插件报告 | popup exporter |
| ✅ | 导出前确认 | 网页内确认、取消、不打断读屏 | Export Confirm Panel |
| ✅ | 竞品报告 | gap/backlink/rank | report builder |
| ✅ | 任务报告 | 本周完成/待做 | task DB |

---

## 5. 数据输入 Checklist

### 5.1 必需输入

| 数据源 | 用途 | 格式 | 解析器 |
|---|---|---|---|
| 当前网页 DOM | AITDK 插件检测 | DOM | content script |
| Raw HTML | SSR/CSR/2MB 检查 | HTML | fetch parser |
| sitemap.xml | URL 发现 | XML | sitemap parser |
| robots.txt | 抓取限制 | TXT | robots parser |
| GSC Search Analytics | 真实点击/曝光/排名 | API/CSV | GSC parser |
| Site Crawl | 全站技术 SEO | crawler/SF CSV | crawl parser |

### 5.2 SEMrush 输入

| SEMrush 模块 | CSV 字段需求 | 用途 |
|---|---|---|
| Keyword Overview | Keyword, Volume, KD, Intent, CPC, Trend, SERP Features | 单词价值判断 |
| Keyword Magic | Keyword, Volume, KD, Intent, CPC, Com., Results, Trend, Group | 关键词矩阵/长尾结构 |
| On Page SEO Checker | Page, Idea Type, Idea, Priority, Difficulty | 页面优化任务 |
| Position Tracking | Keyword, Position, Previous, Difference, URL, SERP Features | 排名变化 |
| Keyword Gap | Keyword, Volume, KD, My Position, Competitor Positions, URLs | 竞品差距 |
| Backlink Analytics | Source URL, Target URL, Anchor, Authority, First Seen, Last Seen | 外链分析 |
| Backlink Audit | Source URL, Toxic Score, Anchor, Category, Action | 外链风险 |
| AI Visibility | Prompt, Mentioned Brand, Citation URL, Competitor, Position | AI 可见性 |

### 5.3 可选输入

| 数据源 | 用途 |
|---|---|
| GA4 | 页面参与度/转化 |
| Ahrefs | 外链和关键词补充 |
| DataForSEO | 排名和 SERP 数据 |
| PageSpeed API | 性能指标 |
| Screaming Frog | 高质量 crawl truth |
| 手动 URL Inspection | GSC 不开放 request indexing API，只能导入结果 |

---

## 6. 数据库设计草案

```mermaid
erDiagram
  sites ||--o{ pages : has
  sites ||--o{ competitors : tracks
  sites ||--o{ snapshots : has
  pages ||--o{ page_issues : has
  pages ||--o{ page_keywords : targets
  keywords ||--o{ page_keywords : maps
  keywords ||--o{ rankings : has
  keywords ||--o{ keyword_competitors : compares
  pages ||--o{ internal_links : links
  pages ||--o{ tasks : generates
  backlinks ||--o{ tasks : creates
  snapshots ||--o{ rankings : includes

  sites {
    string id
    string domain
    string default_locale
    string market
  }
  pages {
    string id
    string site_id
    string url
    int status_code
    string canonical
    bool indexable
    string title
    string h1
  }
  keywords {
    string id
    string keyword
    string intent
    int volume
    float kd
  }
  rankings {
    string keyword_id
    string snapshot_id
    int position
    string url
  }
  tasks {
    string id
    string page_id
    string type
    string priority
    string status
    string evidence
  }
```

---

## 7. 功能闭环验收 Checklist

### 7.1 插件闭环

| 验收项 | 通过标准 |
|---|---|
| 当前页能生成分数 | 3 秒内显示结果 |
| 小白能看懂结论 | 非 SEO 用户能说出“先修什么” |
| P0 问题能被识别 | noindex、缺 title、缺 canonical、缺 H1 |
| 页面问题能高亮 | H 标签/缺 alt 图片可视化 |
| 报告能复制 | Markdown 可粘贴给开发 |
| 外部工具能打开 | 当前 URL 自动带入 |
| 结果能发送工作台 | 页面记录进入项目 DB |

### 7.2 Site Audit 闭环

| 验收项 | 通过标准 |
|---|---|
| 能 crawl 站点 | 生成 URL inventory |
| 能识别 404/redirect/noindex | 问题进入 page_issues |
| 能识别 canonical 冲突 | 显示冲突类型 |
| 能识别 sitemap 缺失 | 页面是否在 sitemap 中 |
| 能生成任务 | P0/P1 进入 task queue |
| 修复后能复查 | issue 状态变 verified |

### 7.3 关键词闭环

| 验收项 | 通过标准 |
|---|---|
| Keyword Magic CSV 能导入 | 关键词进入 keywords 表 |
| Keyword Overview 能导入 | volume/KD/intent 不丢 |
| GSC query/page 能导入 | clicks/impressions/position 入库 |
| Position Tracking 能导入 | current/change 入库 |
| 能生成关键词矩阵 | 每词有状态和建议 |
| 能识别 missing page | 高意图词无承接页被标记 |
| 能生成 brief | 有目标、意图、大纲、内链 |

### 7.4 竞品闭环

| 验收项 | 通过标准 |
|---|---|
| 能配置竞品 | 每站点 3-5 个竞品 |
| Keyword Gap 能导入 | missing/weak/shared 入库 |
| 能识别竞品承接页 | competitor URL 可见 |
| 能抽取长尾结构 | modifier pattern 可见 |
| 能输出差距任务 | create/rewrite/internal link |

### 7.5 排名闭环

| 验收项 | 通过标准 |
|---|---|
| 能导入排名 | 每个关键词有 position |
| 能计算变化 | previous/current/diff |
| 能标记 winners/losers | 上升下降清晰 |
| 下降词生成任务 | rank drop -> task |
| 修复后能追踪 | 下个 snapshot 对比 |

### 7.6 外链闭环

| 验收项 | 通过标准 |
|---|---|
| Backlink Analytics 能导入 | referring domains/backlinks |
| Backlink Audit 能导入 | toxic score/action |
| 能识别风险链接 | toxic/high-risk |
| 能识别机会链接 | competitor links |
| 能生成外链任务 | outreach/remove/disavow |

### 7.7 AI Visibility 闭环

| 验收项 | 通过标准 |
|---|---|
| prompt CSV 能导入 | prompt 入库 |
| mention 能统计 | brand/competitor mentioned |
| citation 能统计 | citation URL 可见 |
| 能生成内容缺口 | prompt no mention -> content task |

### 7.8 报告闭环

| 验收项 | 通过标准 |
|---|---|
| 插件报告 | 单页可复制 |
| 周报 | Markdown/Excel 导出 |
| 任务报告 | 本周新增/完成/阻塞 |
| 竞品报告 | missing/weak/opportunity |
| 验证报告 | 修复前后证据 |

---

## 8. 实测 Checklist

### 8.1 插件测试页面

| 测试页 | 应发现 |
|---|---|
| 正常 SEO 页面 | 高分，无 P0 |
| noindex 页面 | P0 noindex |
| 缺 title 页面 | P0 title |
| 缺 description 页面 | P0 description |
| 缺 canonical 页面 | P0 canonical |
| 缺 H1 页面 | P0 H1 |
| 多 H1 页面 | P1 H1 |
| 图片缺 alt 页面 | P2 alt |
| 客户端渲染页面 | SSR/CSR 风险 |
| hreflang 页面 | 多语言检查 |

### 8.2 工作台测试数据

| 数据集 | 通过标准 |
|---|---|
| Keyword Magic 408 rows | 全部入库，无乱码 |
| On Page SEO 184 ideas/29 pages | ideas 关联页面 |
| Position Tracking CSV | 排名变化可计算 |
| Keyword Gap CSV | missing/weak 可筛选 |
| Backlink Analytics CSV | referring domains 可统计 |
| Backlink Audit CSV | toxic tasks 可生成 |
| GSC 28 天数据 | query/page 矩阵可生成 |
| Screaming Frog Internal HTML | crawl truth 可进入 Site Audit |

### 8.3 端到端场景

| 场景 | 闭环标准 |
|---|---|
| 新页面发布 | 插件检查 -> 发送工作台 -> sitemap/canonical/H1 验证 |
| 关键词扩展 | Keyword Magic -> matrix -> missing page -> brief |
| 排名下降 | Position Tracking -> loser -> 页面审计 -> 修复任务 |
| 竞品超过我 | Keyword Gap -> competitor URL -> content brief |
| GSC 高曝光低 CTR | GSC -> CTR task -> title/description rewrite |
| 外链风险 | Backlink Audit -> toxic -> disavow candidate |
| AI mention 缺失 | AI Visibility -> prompt gap -> 内容任务 |

---

## 9. MVP 分期

### Phase 1：AITDK 插件增强

- 单页诊断。
- SERP 预览。
- robots.txt / sitemap 检查。
- SSR/CSR 风险。
- 页面报告。
- 发送到工作台。

### Phase 2：本地 Site Audit

- 多站点 Profile。
- Crawl。
- URL inventory。
- 技术问题。
- 任务队列。

### Phase 3：关键词矩阵

- GSC。
- Keyword Overview。
- Keyword Magic。
- Position Tracking。
- Keyword Gap。
- Missing page / weak page。

### Phase 4：内容和落地页自动化

- Content Brief。
- Landing Page Task。
- Internal Link Task。
- Title/Meta/H1 Rewrite。
- PR patch / issue。

### Phase 5：外链和 AI Visibility

- Backlink Analytics。
- Backlink Audit。
- AI Visibility。
- 竞品引用和 mention gap。

---

## 10. 数据分析与影响评估

这一层是产品从“检查工具”变成“SEO 决策系统”的关键。它不只告诉用户哪里错，还要告诉用户：

- 这个问题影响多少曝光？
- 这个问题可能损失多少点击？
- 修复后预计能提升多少？
- 应该先做哪个？
- 是技术问题、内容问题、CTR 问题、权威问题，还是搜索意图不匹配？

### 10.1 数据分析总树状图

```mermaid
mindmap
  root((SEO 数据分析层))
    GSC Performance
      Clicks
      Impressions
      CTR
      Average Position
      Query Page Mapping
      Date Comparison
      Device
      Country
    CTR Opportunity
      高曝光低点击
      Position Bucket CTR Benchmark
      Expected Clicks
      Lost Clicks
      Title Rewrite
      Meta Rewrite
      Rich Result Opportunity
    Ranking Impact
      Position Change
      Winners
      Losers
      Top 3 Loss
      Page 1 Loss
      Page 2 Opportunity
      Cannibalization
    Traffic Impact
      Estimated Click Gain
      Estimated Click Loss
      Search Volume Impact
      Seasonal Trend
      Branded vs Non Branded
      Country/Device Split
    Business Impact
      Conversion Value
      Landing Page Type
      Funnel Stage
      Revenue Proxy
      Lead Value
      Priority Score
    Content Impact
      Intent Match
      Content Depth
      Entity Coverage
      FAQ Coverage
      Freshness
      Helpful Content Risk
      E E A T Signals
    Technical Impact
      Indexability Block
      Crawl Waste
      Duplicate Canonical
      Internal Link Weakness
      CWV Risk
      JS Rendering Risk
    Competitive Impact
      Competitor Ranking Page
      Competitor Content Structure
      Competitor Long Tail Pattern
      Competitor Backlink Gap
      SERP Feature Gap
    Action Prioritization
      Impact
      Confidence
      Effort
      Risk
      Owner
      Due Date
      Verification Metric
```

### 10.2 核心分析指标

| 指标 | 公式/来源 | 解释 | 用途 |
|---|---|---|---|
| CTR | clicks / impressions | 曝光后有多少人点击 | 判断 title/description 是否吸引点击 |
| Expected CTR | position bucket benchmark | 同位置正常 CTR | 计算点击损失 |
| Lost Clicks | impressions × expected CTR - clicks | 可能损失点击 | 生成 CTR 优化任务 |
| Search Impact | volume × rank opportunity | 关键词机会规模 | 判断是否值得做页面 |
| Rank Delta | current position - previous position | 排名变化 | 发现 winners/losers |
| Visibility Score | Σ(position weight × volume) | 可见性分数 | 追踪整体 SEO 走势 |
| Page Opportunity Score | traffic impact × intent value × confidence / effort | 页面优先级 | 排任务 |
| Keyword Fit Score | intent match + page relevance + content coverage | 关键词和页面匹配度 | 判断是否换承接页 |
| Cannibalization Score | 多页面同 query 曝光/排名重叠 | 内耗风险 | 合并/规范页面 |
| Content Gap Score | 竞品覆盖 - 我方覆盖 | 内容缺口 | 生成 brief |
| Link Equity Gap | 竞品 referring domains - 我方 | 权威差距 | 外链任务 |

### 10.3 CTR 机会模型

#### 输入

- GSC query/page clicks。
- GSC query/page impressions。
- GSC average position。
- 当前 title。
- 当前 description。
- SERP features。
- 品牌词/非品牌词分类。

#### 规则

| 场景 | 判断 | 动作 |
|---|---|---|
| 高曝光低 CTR | impressions 高，CTR 低于同 position benchmark | title/meta rewrite |
| 排名 1-3 但 CTR 低 | 可能标题不吸引或 SERP feature 抢流量 | SERP preview + snippet rewrite |
| 排名 4-10 且曝光高 | 小幅排名提升收益大 | 内容增强 + 内链 |
| 排名 11-20 且 volume 高 | Page 2 opportunity | 页面重写/补内容/外链 |
| 品牌词 CTR 低 | 品牌 SERP 展示异常 | title/brand entity/schema |
| 非品牌词 CTR 低 | 搜索意图或标题不匹配 | intent rewrite |

#### 输出

每个 CTR 任务必须包含：

- query。
- page。
- impressions。
- clicks。
- current CTR。
- expected CTR。
- lost clicks。
- current title。
- suggested title。
- current description。
- suggested description。
- 验证周期：14-28 天。

### 10.4 流量影响模型

```txt
Estimated Click Gain =
  impressions × (target_ctr - current_ctr)
```

```txt
Ranking Upside Click Gain =
  search_volume × (target_position_ctr - current_position_ctr)
```

```txt
Business Impact =
  estimated_click_gain × conversion_rate × conversion_value
```

如果没有 GA4/转化数据，则使用 proxy：

| 页面类型 | 默认意图价值 |
|---|---:|
| 商业 landing page | 1.0 |
| 产品页/工具页 | 0.9 |
| 对比页/alternative 页 | 0.85 |
| 教程页 | 0.6 |
| 资讯页 | 0.35 |
| 品牌页 | 0.7 |

### 10.5 优先级评分

任务优先级不只看问题严重程度，还看收益和执行成本。

```txt
Priority Score =
  (Impact × Intent Value × Confidence × Urgency) / Effort
```

字段定义：

| 字段 | 1 分 | 3 分 | 5 分 |
|---|---|---|---|
| Impact | 低曝光/低 volume | 中等机会 | 高曝光/高 volume/核心页面 |
| Intent Value | 信息型弱商业 | 混合意图 | 高商业/交易/注册意图 |
| Confidence | 推测 | 有多源证据 | GSC+排名+竞品都支持 |
| Urgency | 可延后 | 本月要做 | 影响收录/流量大跌 |
| Effort | 大改版 | 中等内容/开发 | 小改 title/meta/schema |

任务优先级映射：

| Priority Score | 优先级 |
|---:|---|
| >= 15 | P0 |
| 8-14.9 | P1 |
| 4-7.9 | P2 |
| < 4 | P3 |

### 10.6 数据分析功能 Checklist

| 状态 | 功能点 | 说明 | 技术实现 |
|---|---|---|---|
| ✅ | GSC 趋势分析 | clicks/impressions/CTR/position 环比 | Search Analytics time series |
| ✅ | Query/Page 矩阵 | 每个 query 对应哪个页面 | GSC dimensions query,page |
| ✅ | CTR 机会识别 | 高曝光低点击 | expected CTR benchmark |
| ✅ | Lost Clicks 计算 | 估算点击损失 | impressions × CTR gap |
| ✅ | Rank Winners/Losers | 排名上升下降 | Position snapshot diff |
| ✅ | Traffic Impact | 估算修复收益 | GSC + volume |
| ✅ | Business Impact | 估算业务价值 | GA4/proxy with proof boundary |
| ✅ | Cannibalization | 多页面抢同词 | query/page overlap |
| ✅ | Decay Detection | 页面流量衰退 | 28/90 天对比 |
| ✅ | Freshness Alert | 内容过旧 | lastmod + traffic decay |
| ✅ | SERP Feature Gap | 竞品有 FAQ/Review/Video | SEMrush/SERP import |
| ✅ | Impact/Effort Matrix | 决策优先级 | scoring engine |
| ✅ | Optimization Strategy | 自动输出策略 | agent synthesis |

---

## 11. 专业 SEO Agent 策略层

这个产品不应该只有“规则检查”，还应该有多个专业 SEO Agent 像一个团队一样协作。每个 Agent 都有自己的证据、判断边界和输出格式，最后由 Reviewer Agent 合并成可执行策略。

### 11.1 Agent 总树状图

```mermaid
flowchart TD
  A[Evidence Collector Agent] --> B[Technical SEO Agent]
  A --> C[GSC Analytics Agent]
  A --> D[Keyword Intent Agent]
  A --> E[Content Quality Agent]
  A --> F[Competitor Strategy Agent]
  A --> G[Backlink Authority Agent]
  A --> H[SERP CTR Agent]
  A --> I[AI Visibility Agent]
  A --> J[UX Conversion Agent]
  B --> K[SEO Strategy Reviewer]
  C --> K
  D --> K
  E --> K
  F --> K
  G --> K
  H --> K
  I --> K
  J --> K
  K --> L[Prioritized Task Queue]
  K --> M[Content Brief]
  K --> N[Landing Page Plan]
  K --> O[Weekly Report]
```

### 11.2 Agent 角色定义

| Agent | 核心职责 | 输入 | 输出 |
|---|---|---|---|
| Evidence Collector Agent | 收集证据，不做结论 | DOM、crawl、GSC、CSV、headers、sitemap | evidence ledger |
| Technical SEO Agent | 判断能不能抓、能不能收、技术是否阻断 | crawl、headers、robots、canonical、schema | P0/P1 技术任务 |
| GSC Analytics Agent | 分析点击、曝光、CTR、排名、页面衰退 | GSC Search Analytics | CTR/decay/rank opportunity |
| Keyword Intent Agent | 判断关键词意图和页面匹配度 | Keyword Magic、Overview、GSC | keyword matrix、intent map |
| SERP CTR Agent | 优化 title/meta，提高点击率 | GSC CTR、SERP features、title/meta | rewrite tasks |
| Content Quality Agent | 判断内容质量、帮助性、差异化 | 页面正文、竞品结构、实体覆盖 | content brief、rewrite plan |
| Lily Ray Style Quality Agent | 风险保守的质量系统视角 | 内容、作者、品牌、更新、UGC/AI 风险 | Helpful Content 风险和质量建议 |
| Competitor Strategy Agent | 看竞品怎么承接长尾和页面结构 | Keyword Gap、竞品 URL、SERP | competitor gap tasks |
| Backlink Authority Agent | 判断权威差距和链接风险 | Backlink Analytics/Audit | outreach/disavow/link gap |
| AI Visibility Agent | 判断 AI 搜索/LLM 提及和引用 | AI Visibility CSV、prompt data | AI mention/citation tasks |
| UX Conversion Agent | 判断 SEO 流量是否能转化 | GA4、CWV、页面体验 | UX/CRO tasks |
| SEO Strategy Reviewer | 合并冲突、排序、给最终建议 | 所有 Agent 输出 | task queue + strategy |

### 11.3 Lily Ray Style Quality Agent

说明：这里不是声称 Lily Ray 本人参与，也不编造引语，而是采用她公开方法论中常见的质量/Helpful Content/风险保守视角。

核心判断：

- 不只看单页关键词，而看整个站点质量系统。
- 不把流量下降简单归因于一个 meta 问题。
- 优先排查内容是否真正有帮助、有经验、有清晰作者/品牌信号。
- 对 AI 生成、模板化、重复、低差异化内容保持风险敏感。
- 对论坛/UGC/视频/社交搜索结果变化保持 SERP 现实感。
- 对 AI Overview/AI Search 关注来源质量、引用、品牌实体和内容可信度。

Checklist：

| 状态 | 检查项 | 说明 |
|---|---|---|
| ✅ | 内容是否有第一手经验 | 是否只是泛泛复述 |
| ✅ | 页面是否满足搜索意图 | 用户搜这个词真正想完成什么 |
| ✅ | 作者/品牌信号是否清楚 | 是否知道谁写的、为什么可信 |
| ✅ | 是否模板化重复 | 多页面是否只是换关键词 |
| ✅ | 是否有实证/数据/截图 | 内容是否有支撑 |
| ✅ | 是否过度 SEO 化 | 是否为了词而写，不像给人看 |
| ✅ | 是否有更新机制 | 老内容是否维护 |
| ✅ | 是否有站点级质量风险 | 低质页面是否过多 |
| ✅ | 是否适合 AI 搜索引用 | 答案清晰、结构化、可引用 |

输出：

- Helpful Content Risk：Low / Medium / High。
- Quality System Notes。
- 内容升级建议。
- 页面保留/合并/删除/noindex 建议。

### 11.4 GSC Analytics Agent

核心任务：

- 找高曝光低 CTR。
- 找排名 4-10 的 quick win。
- 找排名 11-20 的 page 2 opportunity。
- 找 clicks/impressions 衰退页面。
- 找 query 和 landing page 不匹配。
- 找 cannibalization。

输出示例：

```txt
任务：优化 /en/ai-roleplay-app 的 title/meta
证据：过去 28 天 impressions 12,400，CTR 0.7%，平均排名 5.8
预估：同排名 benchmark CTR 2.4%，lost clicks ≈ 210
建议：重写 title，突出 “AI roleplay app with memory”
验证：14 天后 CTR 是否提升到 >= 1.5%
```

### 11.5 Technical SEO Agent

核心任务：

- noindex。
- robots 阻断。
- canonical 错误。
- sitemap 缺失。
- 404/redirect。
- JS 渲染风险。
- 结构化数据错误。
- 内链弱。
- hreflang 错。
- 2MB fetch 风险。

输出必须包含：

- URL。
- 问题。
- 证据。
- 影响。
- 修复方式。
- 验证方式。

### 11.6 Keyword Intent Agent

核心任务：

- 把关键词分成 informational/commercial/transactional/navigational。
- 判断是否需要独立承接页。
- 判断当前页面是否匹配 intent。
- 把长尾 modifier 提炼成页面结构。

典型输出：

| Keyword | Intent | Current Page | Gap | Action |
|---|---|---|---|---|
| ai roleplay chat with memory | Commercial | /ai-roleplay-app | 内容不够具体 | rewrite |
| slow burn ai roleplay | Informational/Commercial | 无 | 缺承接页 | create page |
| character ai alternative | Commercial | /character-ai-alternative | 已承接 | improve CTR |

### 11.7 Competitor Strategy Agent

核心任务：

- 竞品哪些词在 rank。
- 竞品排名多少。
- 竞品用哪个 URL 承接。
- 竞品页面结构是什么。
- 竞品反复使用哪些长尾结构。
- 我方是否有对应页面。
- 我方页面是否内容/内链/Schema 不如竞品成熟。

输出：

- 竞品长尾结构词库。
- Missing Landing Page。
- Weak Landing Page。
- Hub-Spoke 建议。
- 内容差异化建议。

### 11.8 SERP CTR Agent

核心任务：

- 基于 GSC CTR 和排名判断 title/meta 是否弱。
- 根据 SERP intent 生成 title/meta 改写。
- 标注品牌词/非品牌词。
- 判断是否需要 FAQ/Review/HowTo 等富结果。

输出：

- 当前 snippet。
- 问题诊断。
- 新 title 3 个版本。
- 新 description 3 个版本。
- 预期 CTR uplift。
- 验证周期。

### 11.9 Backlink Authority Agent

核心任务：

- 判断外链是否支撑目标关键词。
- 识别 toxic links。
- 识别 lost links。
- 找竞品共同外链来源。
- 生成 outreach list。

输出：

- Link Risk Tasks。
- Link Opportunity Tasks。
- Disavow Candidates。
- Competitor Link Gap。

### 11.10 AI Visibility Agent

核心任务：

- 追踪品牌/页面是否在 AI prompt 回答中出现。
- 追踪是否被引用。
- 判断竞品是否被 AI 引用。
- 生成 AI answer-friendly 内容建议。

输出：

- Prompt mention share。
- Citation gap。
- Brand/entity improvement tasks。
- AI Overview 内容结构建议。

### 11.11 SEO Strategy Reviewer

Reviewer 不直接创造新证据，只做：

- 合并重复任务。
- 解决 Agent 冲突。
- 校验证据是否充分。
- 按 impact/confidence/effort 排序。
- 输出最终任务队列。

冲突处理规则：

| 冲突 | 信任顺序 |
|---|---|
| 页面是否可索引 | crawl/header/GSC inspection > SEMrush |
| 真实搜索表现 | GSC > SEMrush |
| 市场搜索量 | SEMrush/DataForSEO > GSC impressions |
| 页面内容事实 | live HTML/source > 旧 CSV |
| 排名变化 | Position Tracking/GSC > 手动搜索 |
| 外链风险 | Backlink Audit + 人工审核 > 单一毒性分 |

---

## 12. 优化策略库

### 12.1 CTR 优化策略

| 问题 | 策略 |
|---|---|
| 高曝光低 CTR | 重写 title/meta，增强利益点和匹配 intent |
| 品牌词 CTR 低 | 加品牌实体、官网信号、Organization Schema |
| 排名高但点击低 | 检查 SERP feature 是否抢流量，补 FAQ/Review/HowTo |
| title 太泛 | 加具体场景、对象、差异化 |
| description 像废话 | 写清楚“适合谁 + 解决什么 + 为什么点” |

### 12.2 排名提升策略

| 问题 | 策略 |
|---|---|
| 排名 4-10 | 补内容深度、内链、FAQ、Schema |
| 排名 11-20 | 重写页面结构，补竞品缺口 |
| 多页面抢同词 | 合并/ canonical / 内链重新分配 |
| 高意图词无页面 | 新建 landing page |
| 有页面但不匹配 intent | 改页面类型或换承接页 |

### 12.3 技术 SEO 策略

| 问题 | 策略 |
|---|---|
| noindex | 移除或确认是否故意 |
| canonical 错 | 统一主 URL，自指 canonical |
| sitemap 缺页 | 加入 sitemap 并确保 200/indexable |
| robots 阻断 JS/CSS | 放开渲染资源 |
| CSR 主体内容 | SSR 输出关键正文和链接 |
| 404 有内链 | 修链接或 301 |

### 12.4 内容质量策略

| 问题 | 策略 |
|---|---|
| 模板化页面 | 增加独特经验、案例、数据 |
| 内容薄 | 补完整场景、FAQ、步骤、对比 |
| 缺信任信号 | 作者、品牌、来源、更新时间 |
| AI 内容风险 | 加人工经验、截图、测试证据 |
| 竞品覆盖更完整 | 生成 brief 补实体和结构 |

### 12.5 内链策略

| 问题 | 策略 |
|---|---|
| P0 页面内链弱 | 从 hub/首页/相关文章链入 |
| anchor 泛 | 用目标关键词或自然变体 |
| orphan page | 加入导航、hub、sitemap |
| hub-spoke 缺失 | 建主题 hub + 子页面互链 |

---

## 13. 数据分析验收 Checklist

| 验收项 | 通过标准 |
|---|---|
| 能计算 CTR | clicks/impressions 正确 |
| 能识别高曝光低 CTR | 输出 CTR task |
| 能计算 lost clicks | 有 expected CTR 和差值 |
| 能识别排名下降 | current vs previous |
| 能识别 page 2 opportunity | position 11-20 + volume/impressions |
| 能识别 cannibalization | 多 URL 对同 query 有曝光/排名 |
| 能计算 priority score | impact/confidence/effort |
| 能输出优化策略 | 每个任务有 strategy |
| 能输出验证指标 | 每个任务有 14/28 天复查指标 |
| 能区分证据来源 | GSC/SEMrush/crawl/插件/人工 |

---

## 14. Agent 验收 Checklist

| Agent | 验收标准 |
|---|---|
| Evidence Collector | 所有结论都有证据 ID 或来源 |
| Technical SEO Agent | 能发现 noindex/canonical/robots/sitemap/CSR |
| GSC Analytics Agent | 能生成 CTR、decay、ranking opportunity |
| Keyword Intent Agent | 能给关键词 intent 和承接页建议 |
| SERP CTR Agent | 能输出 title/meta 改写和预估影响 |
| Content Quality Agent | 能输出内容缺口和 brief |
| Lily Ray Style Quality Agent | 能指出 Helpful Content/质量系统风险 |
| Competitor Strategy Agent | 能输出竞品长尾结构和 missing page |
| Backlink Authority Agent | 能输出风险链接和机会链接 |
| AI Visibility Agent | 能输出 mention/citation gap |
| SEO Strategy Reviewer | 能合并任务、排序、标注证据强度 |

---

## 15. 三开审查 23 项补强规格

本章节把三开 review 发现的 23 个不足全部固化进 PRD。每一项都必须进入后续设计、开发和验收，不能只停留在概念。

### 15.1 URL 规范化规则

目标：保证 GSC、SEMrush、爬虫、插件、Screaming Frog、GA4 的 URL 能准确 join 到同一个页面实体。

必须处理：

| 规则 | 说明 |
|---|---|
| protocol | `http` 统一到 `https`，除非 profile 明确允许 |
| host | `www` / non-www 按站点 profile 统一 |
| trailing slash | 按 canonical policy 统一 |
| query params | 区分保留参数和追踪参数 |
| fragment | 默认移除 `#fragment` |
| case | host 小写，path 是否小写由 profile 决定 |
| percent encoding | 解码后再规范化 |
| locale prefix | `/en`、`/zh`、`/ja` 进入 locale 字段 |
| redirect target | 3xx URL 归并到最终目标 |
| canonical target | 可索引页面归并到 canonical cluster |

数据字段：

```txt
raw_url
normalized_url
canonical_url
final_url
url_hash
site_id
locale
url_type
normalization_notes
```

验收标准：

- 同一页面的 `https://example.com/a`、`https://example.com/a/`、`https://example.com/a?utm_source=x` 能按规则归并。
- 不同语言页面不会被错误合并。
- CSV 导入、GSC 导入、crawl 结果都使用同一个 URL normalization function。

### 15.2 Evidence Ledger 证据账本

目标：每条 SEO 建议都能追溯证据来源，避免“AI 凭空建议”。

每条证据必须记录：

```txt
evidence_id
site_id
url
source_type
source_name
source_file
source_row
api_endpoint
date_range_start
date_range_end
collected_at
metric_name
metric_value
confidence
freshness
raw_payload_path
notes
```

证据来源类型：

```txt
plugin_dom
raw_html_fetch
crawl
gsc_api
semrush_csv
screaming_frog_csv
ga4
pagespeed
manual
agent_inference
```

验收标准：

- 每个 task 至少绑定 1 条 evidence。
- P0/P1 task 必须绑定机器可验证证据。
- Agent 推理必须标注为 inference，不能伪装成原始事实。

### 15.3 CSV / API 导入解析器契约

目标：让 SEMrush/GSC/Screaming Frog/GA4 CSV 导入稳定可测试。

每个 parser 必须定义：

```txt
parser_id
parser_version
source_product
report_type
required_columns
optional_columns
header_aliases
date_format
number_format
currency_format
locale
dedupe_key
row_validation_rules
bad_row_policy
output_schema
fixture_files
```

导入流程：

1. 上传文件。
2. 自动识别 report type。
3. 展示字段映射预览。
4. 校验 required columns。
5. 显示 bad rows。
6. 用户确认导入。
7. 写入 staging table。
8. normalize URL / keyword。
9. merge 到正式表。
10. 生成 import report。
11. Workbench Import History 分页展示所有入库记录，包含 report type、site、host、row count、source、imported time，便于追溯真实输入来源。

验收标准：

- 缺列时不能静默导入。
- 表头变体能通过 aliases 识别。
- 坏行进入 quarantine，不影响好行导入。
- 导入历史能完整翻页，不只展示前几条；import 记录不能被当作排名、点击、外链或 AI mention 改善证明。
- 每个 parser 有 golden fixture 测试。

### 15.4 插件到工作台 Local API

目标：插件采集的当前页证据能进入本地工作台和数据库。

架构：

```txt
Chrome Extension -> localhost API -> SQLite -> Workbench UI
```

必须接口：

| Endpoint | 方法 | 用途 |
|---|---|---|
| `/api/health` | GET | 检查本地服务是否在线 |
| `/api/pair` | POST | 插件和本地工作台配对 |
| `/api/sites/match` | POST | 根据 URL 匹配 site profile |
| `/api/pages/capture` | POST | 保存当前页 DOM/SEO 信号 |
| `/api/tasks/create-from-page` | POST | 根据当前页问题创建任务 |
| `/api/snapshots/page` | GET | 读取该页历史快照 |

安全：

- 使用本地 pairing token。
- 默认只监听 `127.0.0.1`。
- 插件请求必须带 token。
- 不允许任意网页直接写入本地 API。

失败处理：

- 本地服务离线时，插件显示“未连接工作台”。
- 支持复制报告作为 fallback。
- 支持稍后重试发送。

### 15.5 Job / Snapshot 生命周期

目标：让 daily GSC、weekly crawl、CSV import、report export 都可追踪、可重试、可审计。

Job 字段：

```txt
job_id
site_id
job_type
status
priority
created_at
started_at
finished_at
progress_current
progress_total
retry_count
error_code
error_message
log_path
input_refs
output_refs
snapshot_id
created_by
```

状态机：

```txt
queued -> running -> succeeded
queued -> running -> failed -> retrying -> running
queued -> canceled
running -> canceled
```

Snapshot 类型：

```txt
page_snapshot
crawl_snapshot
gsc_snapshot
keyword_snapshot
ranking_snapshot
backlink_snapshot
report_snapshot
```

验收标准：

- 每次自动化运行都有 run_manifest。
- 失败 job 有错误日志。
- 重跑不会覆盖旧 snapshot。
- UI 可以查看 job 历史。

### 15.6 多站点数据隔离

目标：支持多个网站，不再只为 alphane 服务。

强制规则：

- 所有核心表必须有 `site_id`。
- 所有 import 必须绑定 `site_id`。
- 所有 competitor 必须绑定 `site_id`。
- 所有 task 必须绑定 `site_id`。
- 所有 schedule 必须绑定 `site_id`。
- 查询默认按当前 site profile 过滤。
- 禁止跨站 keyword/page/task 自动 join。

Profile 字段：

```txt
site_id
domain
canonical_host
default_locale
supported_locales
market
timezone
brand_terms
competitors
gsc_property
sitemap_urls
repository_path
framework
```

验收标准：

- 创建两个站点后，任务/关键词/报告不会串站。
- 同一个关键词在不同 site 下可有不同状态。
- 每个站点有独立 schedule 和 snapshot。

### 15.7 失败模式矩阵

目标：提前定义数据源失败、网络失败、权限失败时产品如何表现。

| 失败场景 | 用户提示 | 系统行为 |
|---|---|---|
| GSC token 失效 | 需要重新授权 Google | 标记 job failed，不阻断其他模块 |
| SEMrush CSV 缺列 | 文件格式不匹配 | 进入 import validation，不写正式表 |
| CSV 编码乱码 | 文件编码异常 | 提供 UTF-8/GBK 重试 |
| Crawl 被 robots 阻断 | 页面被 robots 阻止抓取 | 记录 blocked_by_robots |
| 页面超时 | 页面响应超时 | 重试，超限后标记 timeout |
| sitemap 太大 | sitemap 超过处理上限 | 分块处理或提示升级配置 |
| 本地服务离线 | 插件未连接工作台 | 插件只保留本地报告 |
| 插件无权限访问页面 | 当前页面无法检查 | 显示限制说明 |
| 重复导入 | 检测到同一数据集 | 提示覆盖/跳过/新 snapshot |
| 数据日期冲突 | 日期范围不一致 | 标注 confidence 降低 |

验收标准：

- 所有失败场景都有用户可理解提示。
- 失败不能产生半导入脏数据。
- 失败 job 可重试。

### 15.8 测试策略

目标：让 PRD 中的每个核心能力都能被实际测试，不靠手工感觉。

测试层级：

| 层级 | 测试内容 |
---|---|
| Unit | parser、URL normalization、scoring、priority |
| Fixture | SEMrush/GSC/SF CSV golden files |
| Integration | import -> SQLite -> matrix |
| E2E Plugin | popup 打开、当前页采集、页面高亮 |
| E2E Workbench | 创建站点、导入、生成任务、导出报告 |
| Snapshot Diff | weekly ranking/crawl/GSC 对比 |
| Failure | token 失效、CSV 缺列、crawl timeout |
| Report | Markdown/Excel/PDF 输出结构 |

验收标准：

- 每个 parser 至少 3 个 fixture。
- 每个 P0 规则至少 1 个测试页面。
- 每个导出格式至少 1 个 golden output。

### 15.9 屏幕级产品地图

目标：把产品树变成可设计、可开发的页面。

插件端：

```txt
Popup Home
Page Audit
Beginner Explanation
Expert Data
SERP Preview
Highlight Controls
Send to Workbench
Settings/Pairing
```

工作台端：

```txt
Project Dashboard
Site Profile Settings
Import Center
Parser Validation View
Site Audit Overview
Issue Detail Drawer
Page Detail
Keyword Matrix
Keyword Detail
Competitor Gap
Position Tracking
Backlink Risk
AI Visibility
Content Brief Editor
Task Board
Task Detail
Report Center
Automation Jobs
Evidence Ledger
```

验收标准：

- 每个核心模块都有入口。
- 每个 issue/task 都能打开 evidence drawer。
- 每个页面都能回到 project dashboard。

### 15.10 产品模式

目标：同一产品同时服务小白、专家、开发、管理者。

| 模式 | 默认展示 | 隐藏内容 |
|---|---|---|
| Beginner | 人话结论、Top 3 修复 | 原始 header/复杂表 |
| Expert | 全部 SEO 字段、证据、CSV | 无 |
| Developer | 代码片段、框架修复模板 | 业务影响图表 |
| Manager | 影响、优先级、owner、进度 | 技术细节 |

验收标准：

- 用户可切换模式。
- 同一 issue 在不同模式下展示不同解释。
- Beginner mode 不出现未解释缩写。

### 15.11 CTR Benchmark 规范

目标：让 expected CTR 和 lost clicks 更可信。

Benchmark 维度：

```txt
brand_type: branded / non_branded
position_bucket: 1 / 2-3 / 4-5 / 6-10 / 11-20
device: desktop / mobile / tablet
country
query_intent
page_type
serp_features
site_historical_baseline
```

输出字段：

```txt
current_ctr
expected_ctr
ctr_gap
lost_clicks
benchmark_source
benchmark_confidence
```

验收标准：

- 没有足够数据时不输出确定性 lost clicks，只输出估算。
- 品牌词和非品牌词分开计算。
- CTR 任务必须显示 benchmark 来源。

### 15.12 SEO 实验 / 变更日志

目标：知道每次优化是否真的有效。

Change Log 字段：

```txt
change_id
site_id
url
task_id
change_type
changed_fields
before_value
after_value
deployed_at
expected_metric
baseline_window
evaluation_window
control_group
seasonality_note
result_status
```

实验类型：

```txt
title_meta_rewrite
content_rewrite
internal_link_update
schema_added
canonical_fix
page_created
page_merged
noindex_changed
```

验收标准：

- 每个 CTR/ranking 任务完成后生成 change log。
- 14/28 天后自动提醒复查。
- 报告显示 before/after。

### 15.13 GSC Index Coverage 工作流

目标：把 GSC 覆盖状态转成正确任务，不把所有“未收录”混为一谈。

状态处理：

| GSC 状态 | 可能原因 | 动作 |
|---|---|---|
| Discovered - currently not indexed | 发现但未抓 | 强内链/sitemap/请求索引手动提醒 |
| Crawled - currently not indexed | 抓了但不收 | 内容质量/重复/弱内链检查 |
| Duplicate, Google chose different canonical | canonical/重复问题 | canonical 和内容差异化 |
| Alternate page with proper canonical | 正常替代页 | 通常不处理 |
| Soft 404 | 内容太薄/像错误页 | 补内容/改 404/noindex |
| Blocked by robots | robots 阻断 | 检查 robots.txt |
| Excluded by noindex | noindex | 移除或确认故意 |

验收标准：

- 每个 coverage 状态有独立任务模板。
- 用户能标记“故意排除”。
- Coverage 任务带 URL Inspection 证据来源。

### 15.14 内部链接图谱分析

目标：把内链从“数量统计”升级成策略。

指标：

```txt
inlink_count
outlink_count
crawl_depth
anchor_text_distribution
hub_score
orphan_status
contextual_relevance
over_optimized_anchor_score
link_equity_score
```

任务类型：

- 给 P0 页面增加 hub 内链。
- 给高意图 landing page 增加上下文内链。
- 修复空锚文本。
- 修复 “Learn more” 泛锚文本。
- 建 hub-spoke。
- 处理 orphan page。

验收标准：

- 每个内链任务包含 source URL、target URL、anchor 建议、位置建议。
- 内链修复后 crawl depth 或 inlink count 有变化。

### 15.15 Live SERP 证据模块

目标：不要只依赖 SEMrush 表格，增加真实 SERP 结构证据。

采集内容：

```txt
query
country
device
timestamp
top_10_results
title_patterns
meta_patterns
serp_features
paa_questions
reddit_forum_presence
video_presence
ai_overview_presence
competitor_urls
```

注意：

- Google SERP 自动抓取可能受政策和反爬限制。
- MVP 可支持手动导入、截图、第三方 SERP API。

验收标准：

- Content Brief 能引用 SERP evidence。
- CTR Agent 能根据 SERP feature 调整建议。
- 竞品结构能从 SERP evidence 进入 brief。

### 15.16 内容质量评分 Rubric

目标：把 Lily Ray 风格的质量判断变成可执行评分。

评分项：

| 项目 | 0 分 | 3 分 | 5 分 |
|---|---|---|---|
| First-hand Experience | 无经验 | 有泛泛描述 | 有实测/截图/案例 |
| Original Evidence | 无证据 | 有少量数据 | 有原创数据/对比 |
| Author/Brand Trust | 不清楚来源 | 有品牌 | 有作者/品牌/资质 |
| Intent Satisfaction | 偏题 | 部分满足 | 完整满足 |
| Freshness | 过旧 | 部分更新 | 明确更新维护 |
| Template Duplication | 高重复 | 中重复 | 明显差异化 |
| Helpful Content | 为 SEO 写 | 混合 | 明显为用户解决问题 |

输出：

```txt
quality_score
helpful_content_risk
rewrite_priority
evidence_needed
```

验收标准：

- 质量分低的页面进入 rewrite/noindex/merge 候选。
- Agent 必须说明扣分原因。

### 15.17 Log File Analysis

目标：分析 Googlebot 实际抓取行为，发现 crawl budget 和抓取浪费。

输入：

- Nginx/Apache/CDN logs。
- Googlebot user agent。
- IP 验证结果。
- 时间范围。

指标：

```txt
googlebot_hits
hits_by_directory
hits_by_status
hits_on_404
hits_on_redirects
hits_on_params
important_pages_not_crawled
crawl_frequency
googlebot_vs_inspectiontool
```

验收标准：

- 区分 Googlebot、Google-InspectionTool、GoogleOther。
- 输出 crawl waste task。
- 输出 important pages not crawled 列表。

### 15.18 Entity / Brand SEO

目标：增强品牌实体和 AI 搜索可引用性。

检查项：

```txt
Organization schema
sameAs links
logo
contactPoint
founder/person entities
author pages
brand query trend
branded SERP ownership
social profile consistency
knowledge graph signals
```

任务：

- 补 Organization Schema。
- 补 sameAs。
- 建 About/Author/Contact 页面。
- 统一品牌名。
- 追踪品牌词 CTR。

验收标准：

- 品牌实体信息在插件和工作台可见。
- AI Visibility Agent 能使用 entity evidence。

### 15.19 Local SEO

目标：支持本地业务、城市页、区域页 SEO。

功能：

```txt
Google Business Profile checklist
NAP consistency
local schema
city/service pages
review signals
map pack keywords
local landing page cannibalization
```

任务：

- 补 LocalBusiness Schema。
- 修 NAP 不一致。
- 合并重复城市页。
- 给城市页加本地证据/案例/FAQ。

验收标准：

- Local profile 可按城市/地区配置。
- 城市页能进入 keyword matrix。

### 15.20 International SEO

目标：支持多语言/多地区站点。

检查项：

```txt
hreflang exists
return tags
x-default
language-region mapping
localized canonical
localized sitemap
mixed language content
cross-locale duplicate risk
auto-redirect risk
```

验收标准：

- `/en`、`/zh`、`/ja` 页面不会错误 canonical 到同一语言。
- hreflang 缺 return tag 能生成任务。
- sitemap 可按 locale 拆分。

### 15.21 安全 / OAuth / 隐私策略

目标：保护 GSC token、客户数据和本地 API。

要求：

```txt
OAuth scopes 最小化
refresh token 加密存储
local API token
只监听 127.0.0.1
CSV 原文件访问控制
报告敏感字段脱敏
用户可删除站点数据
导出前提示包含敏感数据
```

验收标准：

- token 不明文出现在报告或日志。
- local API 未配对不能写入数据。
- 用户可清除某个 site 的全部数据。

### 15.22 框架修复模板

目标：让任务能直接交给开发落地。

必须支持：

| 框架 | 模板 |
|---|---|
| Next.js App Router | metadata、generateMetadata、sitemap、robots |
| Next.js Pages Router | Head、next-sitemap |
| Nuxt | useSeoMeta、route rules |
| WordPress | Yoast/RankMath、theme header |
| Shopify | Liquid title/meta/canonical |
| Static HTML | head tags |
| Generic | JSON-LD、robots.txt、sitemap.xml |

验收标准：

- task 根据 site profile.framework 输出对应代码模板。
- 用户能复制模板给开发。

### 15.23 UI 组件规格

目标：让复杂 SEO 数据能被稳定使用。

核心组件：

```txt
Project Switcher
Decision Evidence Card
Evidence Drawer
Issue Table
Task Board
Keyword Matrix Table
SERP Snapshot Viewer
Competitor Gap Matrix
Import Wizard
Parser Validation Table
Agent Recommendation Card
Impact/Effort Matrix
Change Log Timeline
Report Export Modal
Settings/Profile Form
```

表格能力：

- 排序。
- 筛选。
- 搜索。
- 分页。
- 列显示/隐藏。
- CSV 导出。
- 行级 evidence drawer。

验收标准：

- 1000 行 keyword matrix 不卡顿。
- 每条建议能展开证据。
- 每个任务能从 UI 修改状态。

---

## 16. 发布标准

v2.0 可内部使用标准：

- 插件能完成 AITDK 样式单页审计。
- 工作台能管理多个站点。
- Site Audit 能产生 P0/P1 任务。
- GSC 能进入 SQLite。
- Keyword Magic/Overview/Gap/Position CSV 至少各有一个解析器。
- 能生成关键词矩阵。
- 能生成内容 brief。
- 能生成落地页任务。
- 能导出 Markdown/Excel 报告。
- 每个任务都有证据、优先级、验证方式。
- 能计算 CTR opportunity 和 lost clicks。
- 能基于 impact/confidence/effort 生成任务优先级。
- 至少 5 个 Agent 能跑通：Technical、GSC Analytics、Keyword Intent、Content Quality、Reviewer。

---

## 17. 2026-06-18 实现状态校准

本节记录当前代码已经验证通过的真实能力。这里的状态不是产品愿望，而是以本地 verifier 跑通为准。

### 17.1 已闭环模块

| 模块 | 当前状态 | 闭环内容 | 验证脚本 |
|---|---|---|---|
| AITDK 式单页审计 | ✅ 已闭环 | DOM、raw HTML、robots、sitemap、canonical、hreflang、schema、图片、链接、SSR/CSR、2MB 风险、页面报告、发送工作台 | `verify-static.mjs`, `verify-logic.mjs` |
| Accessibility / Screen Reader | ✅ 已闭环 | 标准 tab/tabpanel、方向键/Home/End 切换、跳过导航、focus-visible、高优先级状态播报；页面顶部新增读屏行动摘要，打开插件后直接读出分数、P0/P1、索引/Canonical/Sitemap、Workbench、真实 GSC 状态和下一步按钮，可复制带 evidence id 的文本，未知点击不写成 0；工作台 Markdown/Excel/HTML/PDF 报告第一节新增 `Screen Reader Action Summary`，先读当前主风险、真实 GSC/live proof 状态、任务 proof 和推荐下一步；盲人可用性纳入静态、运行时、浏览器渲染和报告导出验收 | `verify-static.mjs`, `verify-ui-closure.mjs`, `verify-popup-runtime.mjs`, `verify-browser-render.mjs`, `verify-report-builder.mjs` |
| UI Closure / Usable Controls | ✅ 已闭环 | 检查 tab/panel 一一对应、静态 ID 不重复、按钮有可读名称、按钮/文件输入都被 popup 逻辑引用、select/input 有标签、Workbench 分组齐全、危险操作不用原生 prompt/confirm | `verify-ui-closure.mjs` |
| Popup Runtime Smoke | ✅ 已闭环 | 在无 Chrome API 的受控环境执行完整 `popup.js` 预览模式，验证 `buildAudit(createPreviewRaw())`、`renderAudit`、命令搜索、ARIA 初始化、关键面板渲染和启动不崩溃 | `verify-popup-runtime.mjs` |
| Browser Render Smoke | ✅ 已闭环 | 用本机 Chrome headless 打开本地 `popup.html`，生成截图和 DOM dump，验证真实浏览器里能看到 Copilot shell、预览分数、预览状态、ARIA tab/tabpanel、Workbench 搜索、导入真实数据和关键词矩阵控件，且无启动 JS 错误；不访问外网、不声称真实 SEO 结果改善 | `verify-browser-render.mjs` |
| Beginner Workflow Runbook | ✅ 已闭环 | Overview 给出可索引性、真实点击、CSV 导入、关键词矩阵/Brief/任务、验证/导出的顺序化操作清单，并可复制文字版 | `verify-static.mjs` |
| Beginner Decision Workflow | ✅ 已闭环 | 新增 `PRD-seo-decision-workflow.md`，把三开评审收束为“用户决策完整”蓝图；小白模式默认只保留 Overview/Traffic/Issues/Workbench 主路径，专家/开发入口标为 secondary 并可通过模式切换恢复；Workbench 先显示 Action Center，高级控制板默认折叠；行动状态中文化为可以做/缺数据/被卡住/已完成；SEO Workflow Tree 报告先输出可见性/增长/验证决策和下一轮行动，再输出专家 counts；可见性树新增 `index_worthiness_gate`，明确“可抓取/在 sitemap 中”不等于“大规模值得索引”，会识别 URL 规模过大、sitemap-only/orphan、模板/placeholder 内容风险，并建议 lean sitemap、hub/tag 优先、分页/浏览路径和小批量 request indexing；不删除功能、不制造 SEO outcome proof | `verify-beginner-journey.mjs`, `verify-static.mjs`, `verify-report-builder.mjs`, `verify-seo-workflow-tree.mjs`, `verify-popup-runtime.mjs` |
| Project Dashboard / Project Switcher | ✅ 已闭环 | Workbench 顶部显示当前项目、已验证 P0/P1、Workbench 在线状态、GSC 点击就绪度、真实数据源数、竞品数和已保存站点列表；行动按钮只定位到对应模块/控件，不自动执行、不造数据；保存/刷新 Site Profile 后同步更新 | `verify-static.mjs` |
| Workbench Action Center | ✅ 已闭环 | Workbench 顶部给出下一步行动、状态、数据缺口、证据要求和目标模块；可复制文字版；`打开` 会切换模块并聚焦到具体控件，避免盲人用户在按钮堆里查找 | `verify-static.mjs` |
| Data Readiness Panel | ✅ 已闭环 | Workbench 顶部读取本地 DB 真实入库记录，集中展示 GSC、Semrush/Ahrefs、URL Inspection、SERP、AI Visibility、GA4/转化、日志、PageSpeed/CrUX 输入是否 ready/needs data/blocked；可复制补数清单，列出状态、入库行数、证据边界、下一步和定位控件；新增 `生成补数任务`，把所有缺失输入转成 `data_readiness_setup` / `data_pipeline` 任务，默认 proof=missing，进入任务队列、Job History 和 Verification Center；新增 `附数据 proof 到任务`，并在 GSC CSV、Semrush、URL Inspection、SERP、AI Visibility、GA4、log、PageSpeed 导入成功或 GSC service account sync 成功后自动尝试同样的 proof attach，把 ready 数据源的 snapshots/imports/rows/latest id 摘要附回对应补数任务 proof，并写入 Change Log；自动/手动附 proof 都不自动 verified、不把输入存在说成点击/排名/收入/外部平台结果改善，自动附 proof 失败也不回滚已成功导入；任务必须附后续 CSV/API/SQLite/import manifest/Traffic snapshot proof 才能 verified；相关导入/刷新后即时重读 DB；只诊断、定位、创建数据管道待办和附输入 proof，不导入、不调用外部平台、不生成假指标 | `verify-static.mjs`, `verify-logic.mjs`, `verify-workbench-logic.mjs`, `verify-workbench.mjs`, `verify-popup-runtime.mjs`, `verify-browser-render.mjs` |
| CSV Import Diagnostics | ✅ 已闭环 | GSC、估算流量、AI Visibility、Site Audit、Semrush/Ahrefs 导入失败会生成读屏友好的最近导入诊断，保留读取行数、接受行数、模板/占位行、缺列、错误/警告和下一步；诊断面板可复制/清空，模板/占位行和错误/警告明细可分页读完，也可用 Workbench Command Finder 搜索定位；最近诊断安全持久化到 Chrome 本地 storage，关闭插件后仍可回看；只保存净化后的诊断摘要，会 redacted token、authorization、cookie、private key、private key id 等敏感字段，不保存 CSV 原文、OAuth token、API token、cookie 或私钥；成功导入会清空旧诊断，避免误导；不把模板行写入正式数据 | `verify-static.mjs`, `verify-logic.mjs` |
| Workbench Command Finder | ✅ 已闭环 | Workbench 支持按 GSC、Semrush、任务、报告、外链、索引、矩阵等关键词搜索操作；结果只定位现有按钮，不执行操作、不生成数据、不伪造状态 | `verify-static.mjs` |
| Workbench Grouped Controls | ✅ 已闭环 | Workbench 操作按站点与系统、导入真实数据、关键词排名落地页、技术内容框架、竞品权威 AI、任务验证影响、报告历史备份分组；保留所有核心按钮 id 和事件绑定 | `verify-static.mjs` |
| Task Board Search / Filter / Pagination | ✅ 已闭环 | 任务队列显示 open/P0/missing proof/verified 汇总；支持按状态、优先级、来源、proof 筛选，按标题、URL、关键词、负责人、日期、proof、evidenceId 搜索，并分页读完当前筛选结果；Issue 包只复制当前筛选 open tasks | `verify-static.mjs` |
| Workbench API | ✅ 已闭环 | 本地 API、token、`/api/pages/capture` 当前页 DOM/SEO 证据沉淀、`/api/snapshots/page` 本地页面历史快照、page audit 兼容入口、screenshot、reports、tasks、jobs、profiles | `verify-workbench-logic.mjs`, `verify-workbench.mjs`, `verify-static.mjs` |
| Workbench Settings / Pairing | ✅ 已闭环 | Workbench 顶部可配置本机 API 地址和 API token；地址只允许 localhost 且必须以 `/api` 结尾；token 保存在 Chrome `storage.local`，保存后不回显，不进入报告/备份/复制内容；所有 Workbench 请求统一走当前设置和 `x-seo-copilot-token`；`测试连接` 会 POST `/api/pair` 并在 Change Log 写入 `local_pairing checked`，只证明本机 token 可用，不证明 SEO 成果；可恢复默认开发设置 | `verify-static.mjs`, `verify-workbench-logic.mjs` |
| Local Security Diagnostics / Secret Vault | ✅ 已闭环 | 检查 localhost only、token required、默认开发 token 风险、secret redaction、Secret Vault readiness；后端支持 `SEO_COPILOT_SECRET_KEY` 派生 AES-256-GCM 本机加密 vault，状态/list 不回显 secret，DB backup/report/export 不嵌入 vault；未配置 master key 时拒绝保存 OAuth/platform token；UI 只显示 readiness 和元数据，不在浏览器小窗索要 token | `verify-static.mjs`, `verify-secret-vault.mjs` |
| Site Data Deletion | ✅ 已闭环 | 支持按 host dry-run 和网页内二次确认清除本地 workbench 数据；必须输入匹配 host；只删除匹配站点 records，不删除 GSC SQLite/CSV/截图/源码仓库 | `verify-workbench-logic.mjs`, `verify-static.mjs` |
| Workbench DB Backup / Restore | ✅ 已闭环 | 支持复制本地 DB JSON 备份、网页内 Restore Wizard、merge 去重追加、replace 强确认覆盖；恢复不会触碰 GSC SQLite/CSV/截图/源码仓库/secret，也不会自动 verified 任务 | `verify-workbench-logic.mjs`, `verify-static.mjs` |
| Site Profile | ✅ 已闭环 | 多站点 profile、匹配当前域名、站点配置入库；面板显示并可用内联输入框设置竞品配置完整度，保存时去重并排除当前站点自己，建议每站 3-5 个核心竞品；保存并保留 framework、GSC、sitemap 和本机 repositoryPath；可复制站点/竞品配置与导入 checklist；重复保存当前站点会保留已有竞品/GSC/repo 配置；站点列表支持分页读完全部 profile | `verify-site-profiles.mjs`, `verify-static.mjs` |
| Site Audit / Crawl | ✅ 当前本机集成范围已验证 | bounded crawl、HTTP、逐跳 redirect、canonical、noindex、title/H1/schema/links/images；可选本机 Chrome 真实执行目标页 JavaScript，保存 raw/rendered hash、浏览器身份、时间、覆盖、运行错误、进程退出和失败状态；入口/重定向/sitemap 网络目标默认拒绝 localhost、私网、metadata、保留地址和请求自带 userinfo，私网只允许后端精确 host 授权；差异仅为 P2 `observed_render_delta` 人工复核，不自动生成任务或 Google 索引/排名结论。完整浏览器子资源隔离以独立 CDP verifier 为准，未验证时保持证据缺口 | `verify-site-audit.mjs`, `verify-site-crawler.mjs`, `verify-javascript-renderer.mjs`, `verify-rendering-truth-gates.mjs`, `verify-network-target-policy.mjs` |
| URL Inspection CSV | ✅ 已闭环 | 导入 GSC 手动 inspection 导出/整理结果，识别 noindex、canonical、not indexed、accepted exclusions | `verify-url-inspection.mjs` |
| URL Inventory / Sitemap Coverage | ✅ 已闭环 | 合并 Site Audit/crawl、URL Inspection、site profile 证据，识别 indexable missing sitemap、sitemap non-indexable、orphan、canonical conflict、accepted exclusions，并生成需要 proof 的 URL 任务；不调用 live URL Inspection API、不自动 Request Indexing | `verify-url-inventory.mjs`, `verify-workbench-logic.mjs`, `verify-report-builder.mjs` |
| Public Sitemap Diagnostics / GSC Sitemap Readiness | ✅ 已闭环 | 读取公开 sitemap XML / sitemap index，合并 Site Audit 与 URL Inventory 证据，识别 sitemap 4xx、noindex、redirect、canonical conflict、uncrawled URL，并生成 proof-gated sitemap 任务；Service Account 后端可只读列出 GSC Sitemaps submitted/download/error/warning 摘要，失败时返回 network/permission/property 诊断；不写 Search Analytics SQLite、不产生 clicks、不把 submitted/discovered 当成 indexed proof | `verify-sitemap-diagnostics.mjs`, `verify-gsc-service-account-sync.mjs`, `verify-report-builder.mjs` |
| Semrush CSV Parsers | ✅ 已闭环 | Keyword Overview、Keyword Magic、Keyword Gap、Position Tracking、On Page Ideas、Backlink Analytics、Backlink Audit、AI Visibility | `verify-semrush-parsers.mjs` |
| Keyword Matrix | ✅ 已闭环 | 合并导入关键词证据并输出页面归属复核；默认 `allowNewPages=false`，volume/KD/竞品 URL 不能单独触发建页或 P0/P1，完整新页 gate 也只允许 P2 proposal；UI 支持筛选、排序、分页、CSV 和行级 evidence | `verify-keyword-matrix.mjs`, `verify-static.mjs` |
| Keyword Structure Map | ✅ 已闭环 | 从已导入关键词 CSV 生成长尾结构、topic cluster、缺承接页结构和结构任务；报告/Excel/UI/API 全接入，不抓 Google、不编 volume/KD/rank/竞品 URL | `verify-keyword-matrix.mjs`, `verify-workbench-logic.mjs`, `verify-static.mjs`, `verify-report-builder.mjs` |
| Keyword Intelligence | ✅ 已闭环 | Keyword Overview/Magic 关键词资产、questions、variations、modifier clusters、SERP features、trend、关键词机会任务、UI、API、report、Excel；不实时抓 Google/Semrush、不编 volume/KD | `verify-keyword-intelligence.mjs`, `verify-report-builder.mjs`, `verify-static.mjs` |
| Content Brief | ✅ 已闭环 | 证据复核壳；title/H1/outline/FAQ/schema/internal links 默认不生成，各自等待页面角色、用户意图、可见内容、官方资格、源句与 UI placement evidence；visible change 必须过 UX Guard 和独立 apply/publish approval | `verify-keyword-matrix.mjs`, `verify-report-builder.mjs` |
| Position Tracking | ✅ 已闭环 | current/previous/difference、winners、losers、lost、new、rank recovery tasks、UI、report、Excel | `verify-position-tracking.mjs` |
| On Page SEO Ideas | ✅ 已闭环 | ideas/page 聚合、idea type、priority、difficulty、page task、UI、report、Excel | `verify-on-page-ideas.mjs` |
| Backlink Intelligence | ✅ 已闭环 | referring domains、anchor text、risk/disavow review、lost links、competitor outreach tasks、UI、API、report、Excel；不编外链数或已获得链接 | `verify-backlink-intelligence.mjs`, `verify-report-builder.mjs`, `verify-static.mjs` |
| AI Visibility Intelligence | ✅ 已闭环 | prompt observations、mention/citation gap、competitor mentions、AI Overview rows、AI 内容任务、UI、API、report、Excel；GEO 面板里的 AI Visibility observation 表支持分页读完全部导入行；不请求实时 AI 平台、不编 AI 可见性 | `verify-ai-visibility-intelligence.mjs`, `verify-report-builder.mjs`, `verify-static.mjs` |
| GSC Traffic Insights | ✅ 已闭环 | verified GSC rows only、当前页 query / 全站 query / 全站 page / Traffic opportunity 均支持分页读完；CTR opportunity、ranking opportunity、cannibalization、lost clicks、traffic tasks；不使用估算访问量造真实点击 | `verify-traffic-insights.mjs`, `verify-static.mjs` |
| GSC Setup Guide / OAuth Readiness / Service Account Readiness | ✅ 已闭环 | 检查 gsc-sources 配置、host mapping、SQLite 文件、Search Analytics rows、query/page 维度；Traffic 页直接显示诊断检查、下一步、真实性边界和配置模板；新增 `GSC Clicks Troubleshooter` 四步排障阶梯，按 Workbench、Google API 网络、Service Account/GSC 权限、Search Analytics SQLite 入库逐步显示 OK/BLOCKED/WAIT、下一步动作和直接操作按钮：刷新真实点击、检查 Google API 网络、只读列出 GSC Property、试运行 Search Analytics、同步到 SQLite；点击连接会刷新面板并复制文字说明；面板内可复制 GSC 执行清单/配置 JSON/OAuth 安全接入包、Google API 网络诊断包，也可用网页表单保存 host/property/SQLite/sourceLabel 到本地 gsc-sources 并重新诊断；OAuth readiness 提供 readonly scope、SQLite 合约、实现 checklist 和 secret 边界；Service Account 面板显示 key 是否配置、账号邮箱、Google Cloud 项目、目标 property、推荐 SQLite、同步前置检查、只读 list-sites 命令和 Search Analytics 入库命令，并可复制同步清单；网页端新增 `保存 key 路径并解析`，只把本机 service account JSON 文件路径保存到 `data/gsc-service-account-config.json`，后端解析出邮箱/项目，不保存/返回 JSON 内容、私钥字段、key id 字段、access token、refresh token、cookie 或 client secret，且保存成功只证明 key 可解析，不证明 GSC 权限或 clicks；新增 `生成 GSC 设置任务`，把 key 未配置、Google API 网络不可达、GSC property 权限未验证、Search Analytics SQLite 未入库转成 `gsc_readiness_setup` / `data_pipeline` 任务，默认 proof=missing，必须附后续 network/list-sites/dry-run/sync/SQLite proof 才能 verified，任务创建本身不是 SEO 结果 proof；Verification Center 现在能识别 GSC setup task，读取 GSC readiness snapshot 作为 evidence ledger，并提示补 network/list-sites/dry-run/sync/SQLite/Traffic proof；Workbench E2E 已通过 localhost POST 验证 key path 接口、readiness 回读、配置文件只存路径、DB changelog 不含 key 内容、GSC setup tasks 插入和去重；网页端提供 `一键跑 GSC 证据流`、检查 Google API 网络、只读列出 GSC property、Search Analytics dry-run、同步到 SQLite 五个按钮，其中 `/api/gsc/service-account/live-proof-run` 会按顺序串起 Google API 网络、本机 key 解析、只读 list-sites、Search Analytics dry-run，失败即停并保存 blockedAt/diagn断/下一步，默认不写 SQLite、不生成 clicks；`/api/gsc/network-check` 只探测 `oauth2.googleapis.com` / `searchconsole.googleapis.com` 是否可达，不读取 key、不换 token、不调用 Search Analytics、不生成 clicks，且会保存为安全 readiness 诊断，GET readiness 会按 host 返回最近一次 `lastNetworkCheck` / `lastLiveProofRun`；Google API 网络诊断包会复制 endpoint/category/latency/下一步/`curl -I` 手动检查命令，但不证明 GSC 权限或真实点击；后端只运行固定 `scripts/sync-gsc-service-account.mjs` 与白名单参数，失败时返回 network/permission/property 结构化诊断，成功同步后才保存本机 SQLite 数据源映射；每次网页端运行都会沉淀安全 readiness snapshot，GET readiness 会按 host 返回最近一次 lastRun / lastNetworkCheck 诊断，刷新后仍可追溯，但不会被 Data Readiness 当作 traffic proof；runtime 和 Chrome headless 均验证该面板、按钮、同步命令、GSC 设置任务按钮和 no-overclaim 文案真实渲染；拒绝 OAuth token/client secret/cookie/authorization header，不在浏览器保存私钥，不返回 access token，不把网络、key、权限或配置诊断当成 GSC traffic proof；不执行 Request Indexing、不造点击 | `verify-static.mjs`, `verify-workbench-logic.mjs`, `verify-workbench.mjs`, `verify-gsc-service-account-sync.mjs`, `verify-popup-runtime.mjs`, `verify-browser-render.mjs`, `verify-verification-center.mjs` |
| Decay/Freshness | ✅ 审慎观察链已实现 | 只比较不同日期且至少有一个共同已知指标的 GSC 观察；同一快照的 raw/derived 视图去重，采集时间不冒充内容 lastmod。页面年龄不单独证明 stale，未跨阈值也不等于 no measurable change；调查任务最高 P2、propose-only、不可进入补丁模板或 Outcome Validation | `verify-decay-freshness.mjs`, `verify-framework-templates.mjs`, `verify-impact-effort.mjs`, `verify-outcome-validation-v2.mjs`, `verify-static.mjs` |
| Framework Fix Templates | ✅ 已闭环 | 根据 site profile.framework 生成 Next.js/Nuxt/WordPress/Shopify/Static/Generic 修复模板，任务卡可复制，报告/Excel 可导出；模板列表支持分页读完全部 open-task templates | `verify-framework-templates.mjs`, `verify-static.mjs` |
| Framework Patch Plan / Manual Application / Patch Handoff Package | ✅ 已闭环 | 根据站点框架、repositoryPath 和 open tasks 生成 dry-run patch plan、文件清单、PR body、手动交付包、Patch Handoff、建议分支名、测试命令、上线/回滚 checklist、proof 字段和 integrity rule；Patch Handoff 包含 patch plan markdown、PR body、工程执行 checklist、测试命令、proof fields、确认短语和 no-repo-mutation 边界；Patch Plan 面板可保存本机 repo 路径并重新生成，也可复制交付包和 Handoff；文件清单支持分页读完；不读取/修改仓库、不 git apply/commit/push、不创建 PR、不标记 verified | `verify-framework-templates.mjs`, `verify-static.mjs`, `verify-site-profiles.mjs` |
| Import Wizard / Parser Validation | ✅ 已闭环 | Semrush/SEO CSV 先预检再导入，展示 required columns、detected headers、sample rows、bad rows，坏 CSV 不写库；Import History 分页展示 type/site/host/row count/source/imported time，能追溯全部真实输入记录 | `verify-semrush-parsers.mjs`, `verify-static.mjs` |
| Evidence Drawer | ✅ 已闭环 | 页面建议和任务行可展开证据来源、值、proof 状态和验证步骤，推理不伪装成 verified proof | `verify-static.mjs` |
| External Issue Payloads / Dry Run / Live Create | ✅ 已闭环 | 当前筛选任务可复制 GitHub/Jira/Linear 友好的 issue JSON/Markdown；Workbench 支持 provider 下拉选择、网页内保存非敏感 provider 配置、配置检查、dry-run payload、live readiness、env token 状态、缺配置提示、不含 secret 的 curl preview、Change Log 记录；新增 `POST /api/external-issues/live-create` 和网页端 `Issue Live Create`，必须输入精确确认短语 `CREATE EXTERNAL ISSUES`、使用 API 进程 env token、且有可生成 payload 才会调用外部 API；live create 只保存外部 issue id/url、失败摘要和 Change Log，不返回/保存 token，不把创建 issue 说成 SEO 修复、代码修改或 Verified proof；dry-run/live payload 表格支持分页读完全部任务；拒绝保存 token/cookie/password/client secret/authorization header；无确认/无配置/无权限时不会伪造外部 API 创建结果 | `verify-static.mjs`, `verify-workbench-logic.mjs`, `verify-workbench.mjs` |
| SQLite State / Mirror | ✅ 已闭环 | 默认 JSON 状态库；可用 `SEO_COPILOT_DB_DRIVER=sqlite` 切换 SQLite state driver；可从 active DB 生成真实 SQLite 镜像文件，含 records、tasks、keyword_matrix_rows、semrush_imports 表，并用 Python sqlite3 查询验证 | `verify-workbench-logic.mjs`, `verify-static.mjs` |
| Competitor Strategy | ✅ 已闭环 | Keyword Gap missing/weak/untapped、competitor URL、long-tail pattern、competitor pages、tasks/report；长尾结构、竞品承接页、Missing Landing Pages、Weak Landing Pages 均支持分页读完，并显示 intent、volume/KD、my rank/URL、competitor rank/URL；可复制竞品证据清单，明确缺 Keyword Gap、Position Tracking、SERP、Backlink、AI Visibility 哪类导入证据；不猜竞品 URL/排名/点击 | `verify-competitor-strategy.mjs`, `verify-static.mjs` |
| Authority / AI Visibility | ✅ 已闭环 | backlink risk、outreach opportunity、AI prompt mention/citation gap、tasks/report；综合面板的 Backlink Risk、Backlink Opportunity、AI Prompt/Citation Gap 均支持分页读完，显示 source/target/action/platform/citation count；不编外链、toxic score、AI mention 或 citation | `verify-authority-visibility.mjs`, `verify-static.mjs` |
| SERP Evidence Import | ✅ 已闭环 | 手动/CSV SERP features、PAA、AI Overview presence、competitor URLs、brief enrichment | `verify-serp-evidence.mjs` |
| SERP Snapshot Viewer | ✅ 已闭环 | SERP 面板支持按 query、PAA、feature、AI Overview、论坛/视频、竞品 URL、recommended action 搜索；支持 page size 和上一页/下一页分页读完全部导入行；明确不实时抓 Google、不伪造排名或 SERP features | `verify-static.mjs`, `verify-serp-evidence.mjs` |
| Conversion Insights | ✅ 已闭环 | GA4/转化 CSV、high traffic no conversion、low engagement、SEO no conversion、conversion task、report；UI 支持 page size 和上一页/下一页读完全部导入行；缺 sessions/conversions/revenue 时保持不可用，不补 0、不估算 | `verify-conversion-insights.mjs`, `verify-static.mjs` |
| Business Impact Forecast | ✅ 已闭环 | verified GSC estimated click gain × imported conversion rate × imported/derived conversion value；缺 GA4 或 value proof 时只生成补证任务，不编收入 | `verify-business-impact-forecast.mjs`, `verify-report-builder.mjs`, `verify-static.mjs` |
| Outcome Validation / Before-After Validation | ✅ 已闭环 | 任务完成后只用后续 Site/Page Audit、GSC、Position Tracking、Conversion 快照判断是否改善；proof note 或 Verified 状态不能冒充排名/点击/转化提升 | `verify-outcome-validation.mjs`, `verify-report-builder.mjs`, `verify-static.mjs` |
| Log Analysis | ✅ 已闭环 | server/CDN log CSV、Googlebot 4xx/5xx、redirect waste、accepted crawl noise、crawl waste tasks；UI 支持 page size 和上一页/下一页读完全部日志行；Googlebot 证据只来自导入 user-agent/bot 字段，不推断 | `verify-log-analysis.mjs`, `verify-static.mjs` |
| Internal Link Graph | ✅ 已闭环 | crawled pages link graph、orphan/deep/weak pages、anchor/source/target tasks；UI 分别支持内链推荐和弱入口/孤儿/深层页面 page size、上一页/下一页，可读完全部 Internal Link Graph 行；无抓取证据不猜链接 | `verify-internal-link-graph.mjs`, `verify-static.mjs` |
| PageSpeed / CWV | ✅ 已闭环 | PSI/CrUX/manual import、LCP/INP/CLS/FCP/TTFB、CWV tasks、no fake CrUX；UI 支持 page size 和上一页/下一页读完全部 PageSpeed / Core Web Vitals 行；空指标保持 unavailable，不把浏览器会话 LCP 冒充 CrUX | `verify-pagespeed-insights.mjs`, `verify-static.mjs` |
| Content Quality | ✅ 已闭环 | helpful content rubric、thin/template/intent/evidence risk、quality tasks；UI 支持 page size 和上一页/下一页读完全部 Content Quality 行；低分只是 rewrite/merge/noindex review 候选，不是自动发布决定 | `verify-content-quality.mjs`, `verify-static.mjs` |
| Impact/Effort | ✅ 已闭环 | evidence-based impact/effort/confidence、business proof unavailable when missing、strategy tasks | `verify-impact-effort.mjs` |
| Entity / Brand SEO | ✅ 已闭环 | Organization/WebSite/SoftwareApplication/Breadcrumb/sameAs/AI mention evidence checks、tasks/report；检查行支持分页读完，没有证据的 social profile、sameAs、AI mention/citation 保持 missing/unavailable | `verify-entity-brand-seo.mjs`, `verify-static.mjs` |
| Local SEO | ✅ 已闭环 | local profile、NAP、LocalBusiness schema、city/service pages、review evidence、map-pack keyword evidence、local landing page cannibalization、网页端构建/刷新/分页表格、tasks/report/Excel；没有 GBP/Reviews/Maps/SERP 证据时保持 unavailable，不查询 Google Maps、不编本地排名 | `verify-local-seo.mjs`, `verify-static.mjs` |
| International SEO | ✅ 已闭环 | locale profile、hreflang、return tags、x-default、language-region mapping、localized canonical、localized sitemap、mixed language content、cross-locale duplicate risk、auto-redirect risk、网页端构建/刷新/分页表格、tasks/report/Excel；只用 profile/crawl/page audit/sitemap evidence，不调用 Google 收录系统、不编 Google-selected locale 或 geo-SERP 结果 | `verify-international-seo.mjs`, `verify-static.mjs` |
| Agent Review | ✅ 已闭环 | Technical、GSC、Keyword、Content Quality、Competitor、Backlink、AI Visibility、UX Conversion、Reviewer；inference 标记；recommendations 支持分页读完，作为证据合成建议而非原始事实 | `verify-agent-review.mjs`, `verify-static.mjs` |
| Job Center / Change Log | ✅ 已闭环 | Job / Snapshot 历史和 Change Log 时间线均支持分页读完；失败 job 保留错误原因和 retry 记录；Change Log 证明动作发生过但不冒充排名、点击、收入或转化改善 | `verify-job-center.mjs`, `verify-change-log.mjs`, `verify-static.mjs` |
| Alerts | ✅ 已闭环 | 网页端提醒，来自 ranking/GSC/site audit/proof/backlink/AI，不走小七/OpenClaw；Resolved 需要在提醒卡内填写可追踪 proof note，必须包含 GSC/Position/Site Audit import、task proof、screenshot、PR、job/run/evidence id 或 URL；空证据和弱纯文本“已处理/Fixed manually”会被前端、后端和 Workbench API 拒绝 | `verify-alerts.mjs`, `verify-static.mjs`, `verify-workbench.mjs` |
| Change Log | ✅ 已闭环 | task/alert/schedule/agent/job workflow ledger，不伪造成结果 proof | `verify-change-log.mjs` |
| Schedule Config | ✅ 已闭环 | workbench 内 daily/weekly 配置，仅网页端显示，不安装系统 cron，不发 OpenClaw；可复制网页端运行清单，列出下一次运行、模块、人工执行动作和 Job/Change Log 验证规则 | `verify-schedule-config.mjs`, `verify-static.mjs` |
| Reports | ✅ 已闭环 | Markdown、Excel XML、真实二进制 PDF base64、print HTML、task CSV、brief report、verification report；报告首节和 Excel `Screen Reader Summary` sheet 会导出主风险、真实数据状态、GSC live proof 卡点和推荐下一步；报告和 Excel `GSC Readiness` sheet 会导出安全的 Search Console/service-account 诊断、同步命令和边界规则，不导出私钥/token/secret，也不把 readiness 冒充真实 clicks；报告和 Excel `PRD Coverage` sheet 会导出覆盖行动项、capability evidence 和 external limits，但不会把行动项当作真实 SEO proof | `verify-report-builder.mjs` |
| Export Sensitivity Warning | ✅ 已闭环 | 所有复制/导出前进入网页内确认面板；确认前不会写剪贴板，取消不会复制；Markdown/JSON 内含 notice，Excel 有 Sensitivity sheet，API 返回 sensitivity manifest；CSV/XML/PDF/HTML 保持机器可读格式 | `verify-static.mjs`, `verify-export-confirmation.mjs`, `verify-report-builder.mjs` |
| Verification Center | ✅ 已闭环 | done missing proof、invalid verified、proof required、action items；弱纯文本 proof note 会标记为 `weak_note` 并判为 invalid verified；外部边界 proof 会标记为 `external_boundary`，verdict/nextStep/报告都明确这是 boundary-only，不代表外部权限已解决、live automation 已启用或 SEO 结果改善 | `verify-verification-center.mjs`, `verify-report-builder.mjs` |
| Task Proof Form | ✅ 已闭环 | `Verified` 点击后在任务卡内展开 proof note / proof URL / evidence ID / screenshot ID 表单；空 proof 不会提交；只有可追踪 proof 才能 verified：proof URL、evidence ID、screenshot ID，或 note 内含 `ev/import/job/run/PR/URL` 等可复查引用；弱纯文本 note 会被前端和后端拒绝；proof note、proof URL、evidence ID、screenshot ID、owner 和 due date 保存前会 redacted private key、private key id、access token、refresh token、authorization、cookie、client secret 等敏感片段；提交后刷新任务、Change Log、Verification Center；净化后的 proof 只能证明可复查材料存在，不能单独证明排名、点击、收入、收录或转化已经改善 | `verify-static.mjs`, `verify-workbench-logic.mjs`, `verify-workbench.mjs` |
| Task Assignment Form | ✅ 已闭环 | `Assign` 点击后在任务卡内展开 owner / due date 表单；保存只更新排期，不改变 proof 或完成状态；提交后刷新任务和 Change Log | `verify-static.mjs`, `verify-workbench-logic.mjs` |
| PRD Coverage Center | ✅ 已闭环 | Workbench 分页显示可读完的已闭环能力、verifier 文件、最近运行证据、外部依赖边界和 integrity 规则；把 missing verifier、failed verifier、local permission、not_run 和外部依赖转成可分页读完的下一步行动；新增 `生成 PRD 覆盖任务`，把这些行动项转成 `prd_coverage_setup` 任务，默认 proof=missing，进入任务队列、Job History 和 Verification Center；新增 `附 verifier proof 到任务`，把最近本地 verifier run 的匹配文件摘要附到对应 PRD 任务 proof，并写入 Change Log，但不会自动标记 verified，也不会给外部依赖任务补 verifier proof；新增 `附外部边界 proof`，把 Google Request Indexing、Semrush paid export、OAuth callback、live issue connector、live code patch 等外部依赖记录为 boundary decision proof，写入任务 proof 与 Change Log，用于消除“没有边界决策记录”的 proof 缺口，但不代表外部权限已解决、不代表 live automation 已启用、不代表 SEO 结果改善，也不会自动 verified；运行 Quick/Selected Verifiers 后会自动尝试执行 verifier proof attach，并刷新任务、Verification Center、PRD Coverage 和 Change Log；必须附后续 verifier run id、PASS 结果、修复说明、权限重跑证据、外部 owner/permission 决策或 live connector 证据才能 verified；不声称刚跑过测试、不把外部权限、行动项或任务创建当自动化/真实 SEO 结果 | `verify-prd-coverage.mjs`, `verify-static.mjs`, `verify-workbench-logic.mjs`, `verify-workbench.mjs`, `verify-popup-runtime.mjs`, `verify-browser-render.mjs` |
| Verifier Run Center | ✅ 已闭环 | Workbench 可运行固定 allowlist verifier suite，白名单包含 66 个产品运行时 verifier；GLOBAL-02-inspired 的本地来源登记、限量计划、hash-only 回执、去重与 UI/API 边界由 `verify-design-intelligence.mjs` 覆盖；CLI/CI 专用 `verify-prd-v2.mjs` 与 `verify-outcome-validation-v2.mjs` 不进入插件菜单或改变现有 suite，Workbench 通过兼容入口 `verify-outcome-validation.mjs` 执行 Outcome V2 断言；默认 quick/full 排除需要本机 Chrome 或 localhost 权限的 privileged verifier，UI/browser suite 会明确标注权限需求；`verify-chrome-cdp-lifecycle.mjs` 只用受控假进程和不存在的可执行文件检查 Chrome 子进程启动/关闭边界，归入非 privileged 的 evidence suite；运行记录 PASS/FAIL、耗时、日志尾部到本地 DB 和 Change Log；新增 `scripts/record-verifier-run.mjs`，命令行也能用同一 allowlist runner 把真实运行结果写入 Workbench DB，避免 PRD Coverage 把已跑过的 verifier 继续显示成 `verifier_not_run`；可刷新/复制运行报告；不接受任意 shell 命令或路径，不把 verifier 通过冒充真实排名/点击/收录/收入改善 | `verify-static.mjs`, `verify-workbench-logic.mjs`, `verify-design-intelligence.mjs`；V2 文档与 Outcome V2 另由 `verify-prd-v2.mjs`、`verify-outcome-validation-v2.mjs` 独立验证 |

### 17.2 数据真实性规则

- 真实点击、曝光、CTR、平均排名只来自 GSC Search Analytics API/CSV/本机 SQLite。
- 竞品真实点击不可直接显示，除非用户拥有对应 GSC/GA4/日志权限；否则只能展示第三方估算，且必须标注 estimate。
- Position Tracking 只来自导入 CSV，不实时抓 Google。
- On Page Ideas 只来自导入 CSV，不猜 `184 ideas / 29 pages`。
- Decay/Freshness 至少需要两个 GSC 时间点；数据不足时显示 `insufficient_data`，不假装衰退。
- Agent Review 是证据合成层，不生成原始事实。
- Change Log 证明工作流发生过什么，不证明排名、点击、收入或索引结果。
- `Verified` 任务必须有 proof；没有 proof 最多是 `Done`。
- 导出前必须提示可能包含敏感运营数据；CSV、Excel XML、PDF base64 和 HTML 不能为了提示而破坏原始格式。
- 报告和日志不能输出本地 API token、Google OAuth refresh token、GitHub/Jira/Linear secret token 或浏览器 cookie。
- Workbench Settings / Pairing 只允许 localhost API 地址；远程地址必须拒绝，避免插件把当前页面审计数据发送到未知服务器。
- 保存后的本地 API token 不回显到输入框，也不能进入 Markdown/Excel/PDF/CSV 报告、DB backup、runbook 或剪贴板导出。

### 17.3 当前仍依赖外部条件的能力

| 能力 | 当前状态 | 需要什么 |
|---|---|---|
| Google OAuth 内置授权 UI | ✅ 本机 start/callback 闭环，真实授权依赖 Google callback | 目前支持本机 GSC SQLite/CSV/API 管道、GSC setup guide、OAuth 安全接入包、readonly scope、SQLite 合约和 secret 边界；新增 `/api/gsc/oauth/start` 生成 PKCE consent URL，`/api/gsc/oauth/callback` 校验 state 并在真实 token exchange 成功后把 refresh token 加密写入 Secret Vault；UI 只复制授权 URL，不回显 token，不把生成 URL 当已授权，不把 OAuth 成功当 clicks 已同步 |
| OAuth refresh token 加密存储 | ✅ 加密 vault 与 OAuth callback 闭环 | 后端 Secret Vault 必须配置 `SEO_COPILOT_SECRET_KEY`，AES-256-GCM 加密落盘，只返回元数据，不进入 DB backup/report/export/剪贴板；`/api/gsc/oauth/start` 只生成 PKCE consent URL，`/api/gsc/oauth/callback` 只有在真实 Google token exchange 成功后才把 refresh token 加密写入 vault；不会把 vault 存在、授权 URL 生成或 OAuth 成功当作已有 clicks |
| Google Request Indexing | 不可自动化 | Google 没有开放通用 Request Indexing API，只能用户在 GSC 手动点 |
| Semrush 付费导出 | 依赖账号权限 | 插件不能绕过 Guru/Pro 权限；只能解析用户能合法导出的 CSV |
| 竞品真实 GSC 点击 | 不可获得 | 没有竞品 Search Console 权限时不能显示真实点击 |
| 二进制 PDF 生成 | ✅ 已闭环 | 当前导出真实 PDF base64，verifier 解码检查 `%PDF` 文件头和 `%%EOF`；排版为简洁文本 PDF |
| Jira/Linear/GitHub Issue 创建 | ✅ 已闭环，外部权限仍需用户提供 | 当前可保存 GitHub owner/repo、Jira base URL/project/email、Linear team ID，导出 GitHub/Jira/Linear issue payload，并支持配置检查/dry-run/live readiness/env token 状态/不含 secret 的 curl preview/缺 token 提示；已提供显式确认的 live-create API 和网页按钮，真正调用外部 issue 创建仍需要 token 通过环境变量提供、目标 repo/project/team 权限、以及用户输入 `CREATE EXTERNAL ISSUES`；创建 issue 不是 SEO outcome proof |
| 框架级代码 patch 交付 | ✅ Handoff 闭环，仓库写入保持人工/CI 审查 | 当前已生成按框架区分的可复制修复模板、dry-run patch plan、PR body、手动交付包、Patch Handoff、测试/上线/回滚/proof checklist，并可保存本机 repo 路径用于计划定位；Handoff 可直接给工程按确认短语 `APPLY PATCH MANUALLY IN REPO` 人工应用；仍不读取或修改线上代码，不自动 git apply/commit/push/PR，真实 patch 需要目标 repo、分支策略、测试和人工/CI 审查 |
| 数据库形态 | ✅ JSON 默认 + 可选 SQLite state + SQLite mirror | 默认本地 workbench 主写入仍是 JSON 文件；已支持显式切换 SQLite state driver；SQLite mirror 用于关系表查询、备份和迁移验证；完整关系型主库仍是后续架构升级 |

### 17.4 本轮完整验证命令

Verifier proof 采用 V2 三态合约：PASS 必须有非零断言、零失败断言、当前源码 hash 和时效；legacy/zero-assertion/stale/hash-mismatch 都不能附为 `provided`。Coverage 将 `declaredImplemented` 与 `verificationStatus` 分开，未运行 live-claim audit 时 `liveClaims` 为 `null`；proof attach 使用 per-file latest evidence，避免全局最新 suite 与 Coverage 语义冲突。

```bash
for f in verify-agent-review.mjs verify-ai-contract-boundaries.mjs verify-ai-visibility-intelligence.mjs verify-alerts.mjs verify-authority-visibility.mjs verify-backlink-intelligence.mjs verify-beginner-journey.mjs verify-browser-render.mjs verify-business-impact-forecast.mjs verify-capability-report-truth.mjs verify-change-log.mjs verify-chrome-cdp-lifecycle.mjs verify-competitor-strategy.mjs verify-content-quality.mjs verify-conversion-insights.mjs verify-decay-freshness.mjs verify-design-intelligence.mjs verify-entity-brand-seo.mjs verify-evidence-trust.mjs verify-export-confirmation.mjs verify-framework-templates.mjs verify-gsc-service-account-sync.mjs verify-impact-effort.mjs verify-internal-link-graph.mjs verify-international-seo.mjs verify-javascript-renderer.mjs verify-job-center.mjs verify-keyword-intelligence.mjs verify-keyword-matrix.mjs verify-local-seo.mjs verify-log-analysis.mjs verify-logic.mjs verify-network-target-policy.mjs verify-on-page-ideas.mjs verify-outcome-validation-v2.mjs verify-outcome-validation.mjs verify-pagespeed-insights.mjs verify-evidence-202612.mjs verify-popup-runtime.mjs verify-position-tracking.mjs verify-prd-coverage.mjs verify-prd-v2.mjs verify-render-truth.mjs verify-rendering-truth-gates.mjs verify-report-builder.mjs verify-schedule-config.mjs verify-secret-vault.mjs verify-semrush-parsers.mjs verify-seo-evidence-collector.mjs verify-seo-workflow-tree.mjs verify-serp-evidence.mjs verify-site-audit.mjs verify-site-crawler.mjs verify-site-profiles.mjs verify-sitemap-diagnostics.mjs verify-static.mjs verify-traffic-insights.mjs verify-ui-closure.mjs verify-url-inspection.mjs verify-url-inventory.mjs verify-verification-center.mjs verify-workbench-logic.mjs verify-workbench.mjs; do
  node "$f" || exit 1
done
```

当前文件系统清单：完整 CLI/CI 套件的 68 个 verifier；Workbench 产品运行时白名单为 66 个，`verify-prd-v2.mjs` 与 `verify-outcome-validation-v2.mjs` 不进入插件 suite。新增 `verify-design-intelligence.mjs` 只验证 GLOBAL-02-inspired 的本地来源治理和 UI/API 边界，不运行采集器或外部网络。这个计数会随 verifier 增删变化；是否通过必须由同一工作树的新鲜 manifest 和完整运行结果给出，旧运行数字不得继续当作当前事实。`verify-browser-render.mjs`、`verify-javascript-renderer.mjs` 和 `verify-workbench.mjs` 在受限沙箱里可能需要本机 Chrome / localhost 权限；`verify-chrome-cdp-lifecycle.mjs` 不启动真实 Chrome 或 localhost，只验证受控进程生命周期边界。它们分别证明各 verifier 覆盖的本机实现检查，不证明外部 SEO 结果已经改善。权威 V2 PRD 仍保留变更前 50 / 51 的审计基线。
