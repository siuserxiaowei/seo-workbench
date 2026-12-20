# SEO 工作台使用教程

先用 5 分钟做一个练习，再选择与你的工作有关的部分。只想看数据或挑选题目，使用网页就够了。要分析自己的页面，可让 Codex 读取 Skill。需要在浏览器里反复检查页面时，再考虑 Chrome 扩展。

想比较普通回答和 Skill 的表现，可以先打开 [模拟工单与评分页](practice.html)，或查阅 [测试步骤](practice/README.md)。

## 一、打开工作台

**已经有本地副本**　打开仓库根目录下的 [index.html](index.html)。浏览器会显示“这周，哪些页面值得改？”。如果看到的是代码，检查自己是否停留在 GitHub 文件预览页。

**在另一台电脑上使用**　打开 [公开仓库](https://github.com/siuserxiaowei/seo-workbench)，选择 Code → Download ZIP。完整解压后双击 index.html。也可以直接用 Git 克隆。

```sh
git clone https://github.com/siuserxiaowei/seo-workbench.git
cd seo-workbench
```

保持目录结构。HTML 页面会引用相邻页面和样例。页面不需要服务器。点击外部网址会访问对应网站。导入数据和填写验收单都在当前页面处理，刷新或切换模板前请先下载或另存内容。

## 二、用两套示例读懂搜索数据

进入 [Search Console 离线工具](review.html)，向下滚动到“2　导入两段响应”。这里的 Search Console 简称 GSC，是 Google 给站长查看搜索表现的工具。

**第一次点“缺日示例”。** 更新前有 7 天数据，更新后只有 1 天。工具提示“先补证据，暂缓比较”。点击和展示的空缺显示为横杠。如果把一天误当作一周，就会凭空制造一次大跌。

**第二次点“完整示例”。** 这里模拟的是 2026 年 12 月 26 日，日期、站点与数字都是练习材料。你会看到下面这组结果。

| 指标 | 更新前 | 更新后 | 观察到的差异 |
| --- | --- | --- | --- |
| 点击 | 42 | 35 | 少 7 次，约下降 16.7% |
| 展示 | 840 | 700 | 少 140 次，约下降 16.7% |
| CTR 点击率 | 5% | 5% | 0 个百分点 |

CTR 的算法是总点击除以总展示。42 ÷ 840 与 35 ÷ 700 均为 5%。由此可见，总体点击率持平，展示量缩小。仅凭这张表无法知道哪些页面掉量，也不能确定是否与核心更新有关。

**接着做三件事。**

1. 在 GSC 里找到展示损失最多的页面，按设备、国家和搜索类型拆开看。总点击率持平时，个别页面的点击率仍可能下滑。
2. 检查同类未改动页面、节假日、需求季节性、网站部署与追踪变更。如果只有一批旧网址下滑，优先查状态码、规范地址和内链。
3. 核对实际注册、订单或有效询盘。点“下载核对结果”保存 JSON。若需要复查明细，另外保留原始输入，结果文件不包含全部逐日原始行。

完整示例输出 `observed_change` 表示可以报告观测差异。因果标记依旧是 `not_established`。这时没有证据支持全站改标题或批量重定向。

## 三、让 Codex 检查自己的网站

### 不安装也能用

在 Codex 中打开这个仓库，把下面的示例网址换成你有权检查的网站。写清楚目标国家、用户动作和不能改动的地方。第一次只选一个页面类型，结果更容易核对。

> 请先读 seo-evidence-decision-system/SKILL.md 和 seo-evidence-decision-system/references/search-202612.md，按 target_site 模式只读检查我指定的公开页面。目标站 https://example.com/ ，目标市场为美国，语言为英语。只看首页、定价页和一个核心功能页，业务目标是完成免费注册。先确认真实网址，遇到登录或访问限制就停下该项。保留界面，不新增页面，不修改代码或发布。按页面列出用户要完成的任务、直接证据、还缺哪些数据和下一步验证。最后给出最值得先查的三项，每项包含复测方法和停止条件。没有 GSC 或分析数据时，不估算流量、排名和转化。

检查结果时，先看它有没有给出具体页面、观测时间和可复现的现象。例如“定价页链接指向已删除的功能页，点击后返回 404”可以复测。“某页 SEO 分数低”还不足以决定要改什么。

### 经常用时，把 Skill 挂到 Codex

本仓库提供了一个可选的本地链接工具。它只创建一个指向仓库中 Skill 目录的链接。第一条命令只预览，第二条才执行。已有同名目录或链接时不会覆盖。以下命令从仓库根目录运行，推荐 macOS 或 Linux 和 Node.js 22。

```sh
node tools/link-skill.mjs
node tools/link-skill.mjs --apply
```

目标位置为 `~/.agents/skills/seo-evidence-decision-system`。仓库移动后链接可能失效。仓库更新、切换分支时链接内容也会变化，先审阅再使用。如果列表没有刷新，重启 Codex。详见 [Codex 的 Skill 目录说明](https://learn.chatgpt.com/docs/build-skills)。

随后可直接这样发任务。

> 用 $seo-evidence-decision-system 检查我的英文定价页。只读取我提供的 URL 和导出数据，先判断用户能不能完成套餐比较和注册，再检查抓取、索引和标题。缺少证据的项写未知，只提交建议。

### 按问题选用四种模式

| 你想知道什么 | 模式 | 应提供的材料 |
| --- | --- | --- |
| 现有页面哪里有问题 | `target_site` | 目标网址、语言、用户任务、转化目标和允许范围 |
| 自己开发的检测器有没有误报 | `tool_library` | 源码目录、入口、测试样本、预期结果 |
| 某篇文章的说法能否纳入规则 | `research_ingestion` | 原始链接或固定版本、原文位置、授权及应用边界 |
| 做完改动有没有效果 | `outcome_review` | 上线时间、前后数据、主指标、对照页和同期变化 |

**复盘模板**

> 用 outcome_review 模式复盘我提供的定价页实验。以完成注册为主指标，点击和展示只用于定位原因。检查对照页、窗口长度、追踪变更、促销与算法事件。分别写清交付完成了什么、数据实际怎样变化、能否归因、下一次应补什么证据。未经授权不要改站。

## 四、用自己的 Search Console 数据

[数据复核页](review.html)专门比较 2026 年 12 月更新前后的两个完整星期。页面不会主动连接 Google。没有账户权限也能运行练习。

### 先生成请求

1. 在“1　生成两段请求”选来源。传统网页选 Web，另有 Web 多模态和 Discover。一次只看一个来源。
2. 想看生成式 AI 表现选“仅生成式 AI”。想看来源总表现选“总量”。同一来源的总量已经涵盖相应的 AI 数据，两者不能相加。AI 数据没有逐条搜索词和平均排名，详见 [Google 接口说明](https://developers.google.com/webmaster-tools/v1/searchanalytics/query?hl=en)。
3. 点击“下载两段请求 JSON”和“下载对应空白模板”。前者是发给 Google 的两个请求体，后者用来装返回的数据。切换来源不会替换编辑区已有的内容。
4. 用有权限的 Search Analytics 查询客户端，对同一个资源分别提交数组中的第一个、第二个对象。资源名称照 GSC 原样选择，例如 `sc-domain:example.com` 或 `https://www.example.com/`。使用 [官方查询页](https://developers.google.com/webmaster-tools/v1/searchanalytics/query?hl=en) 的 API 试用入口时，授权在 Google 页面完成。不要把密钥或登录凭据贴入本地模板。

两个窗口使用美国太平洋日期，分别为 2026-11-25 至 2026-12-01 和 2026-12-19 至 2026-12-25。基于 [12 月核心更新记录](https://status.search.google.com/incidents/AXrqxXXdtSjj3672ux7X) 和 [Google 建议的等待时间](https://developers.google.com/search/docs/appearance/core-updates)，这里最早从 12 月 26 日开始复核，仍需等待数据完整。真实采集不得借用示例的模拟日期。

### 再填写模板

打开 [空白文件](seo-evidence-decision-system/examples/december/blank.json)，对照 [填好的完整练习](seo-evidence-decision-system/examples/december/synthetic-complete.json)。将空白文件复制到仓库外填写。

| 字段 | 怎么填 |
| --- | --- |
| `property` | 单一站点代号，可用匿名代号。两段必须来自同一资源 |
| `asOf` | 你实际检查时的太平洋日期。当天未完成的数据不能算作完整天 |
| `eventsReviewedThrough` | 实际核对过的 [官方事件记录](https://status.search.google.com/summary) 截止日。覆盖到观察窗口末日，不能预填未来日期 |
| `type` 与 `scope` | 与请求一致。默认值为 `web` 和 `generativeAi` |
| `source` | 直接返回的 API 数据用 `api`。由后台导出后手工转成相同结构的数据用 `ui_export` |
| `before` 与 `after` | 分别填两次完整的响应对象，保留按日期分组的 rows 和真实 responseAggregationType。不要直接粘一段 CSV 或请求体 |
| `confirmedSameFilters` | 两次的站点、来源、设备、国家、聚合和筛选条件均核实一致后才改为 true |

每个响应大致如下。这里只演示一天的数据结构，实际比较需要每周完整的 7 天。

```json
{
  "responseAggregationType": "byProperty",
  "rows": [
    {"keys": ["2026-11-25"], "clicks": 3, "impressions": 90}
  ]
}
```

界面导出的零可能由占位符转换而来。只有确认该行的零确实为零时，才给该行添加 `"zeroConfirmed": true`。不清楚时留空。两段聚合方式必须已知且相同，不能混用站点总图和按页面汇总的数据。

回到第二步点“打开 JSON”，或将整个模板粘贴后点“检查数据”。如显示“先补证据”，阅读具体原因和结果 JSON 里的 `missing` 列表。没有返回某天的行，不能擅自补 0。工具只能检查输入的一致性，无法证明数据来自某个真实账号。

### 其他日期怎么处理

固定比较页只处理上面的两周。要看其他时段，使用下面的命令生成单段请求。它不会自动查询 Google。按实际日期、来源和范围修改后提交。返回的数据按 [rows 示例](seo-evidence-decision-system/examples/december/rows.json) 组合为 request、response 和 source，交给 rows 命令检查。自选窗口的差额和对照需要另做分析。

```sh
printf '%s\n' '{"startDate":"2026-11-01","endDate":"2026-11-07","type":"web","scope":"overall","dimensions":["date"]}' | node seo-evidence-decision-system/scripts/review-cli.mjs request
node seo-evidence-decision-system/scripts/review-cli.mjs rows seo-evidence-decision-system/examples/december/rows.json
```

### 页面是否具有 AI 展示资格

复核页下方有三个选择框。用 URL 检查结果确认是否收录，再核实摘要是否允许，以及继承父级设置后站点是否允许纳入 AI 搜索。看不到设置时选未知。三项满足也不保证会被引用。参见 [Google 站点控制说明](https://support.google.com/webmasters/answer/16908024?hl=en)。

## 五、练习判断 404 要不要修

打开 [Alphane 链接清单](alphane.html)。这里保存的是 2026 年 12 月 20 日的检查案例，切换筛选只查看已存结果。要看你自己的网站，请按第三节另开任务。

1. 点“有候选页”，找到 **Character.AI 有哪些替代品？**。旧网址返回 404，同主题的新专题返回 200。
2. 阅读候选页标题和建议。旧问题想比较产品，新专题主要讲数据备份和迁移。先检查真实内容是否能完成原来的任务。
3. 如果两页确实等价，列出需要修订的内链和重定向候选，再由站点负责人审批。如果页面主动下线且没有等价替代，保留 404 或 410 可能合理，同时清理仍指向它的内链。
4. 点“待确认去向”，查看两个没有可靠替代页的案例。记录原来解决的任务、历史访问、站内入口和归属人，先补证据。

复制到自己的项目时，建议每一行保留原网址、用户问题、实测状态、候选网址、等价理由、审批人和复测日期。单次 HTTP 响应无法判断 Google 是否收录了页面。

## 六、找选题、做交付

**选产品方向**　进入 [Toolify 历史样本](toolify.html)，搜索“视频”或选择一个赛道和产品类型。展开一条记录，把原来的产品描述改写成用户要完成的具体任务。比如“把一小时访谈切成五条带字幕的短视频”。再用近期访谈、实际搜索结果或自有查询确认需求，实际测试工具能否做到。201 条样本来自历史整理表，不能用旧排名直接预测收入或当前流量。

**做项目验收**　进入 [获客与交付](growth.html#record)，填写试点与对照范围、有效询盘定义、基线和观察窗口、实施证据与干扰因素。交付验收可以选“按约完成”，业务判断仍可选“继续观察”。点击“下载验收单 .txt”，刷新页面前保存。

例如，某项目有 1,000 次自然搜索会话，销售确认其中有 8 个去重有效询盘，则每千次会话有效询盘数为 8。下一期应按相同渠道和去重规则计算。缺少会话量、来源或销售确认时，不填虚构的转化数字。

## 七、可选的 Chrome 扩展与本机服务

只有需要在浏览器中检查实际页面或集中保存站点审计时，才考虑这一部分。扩展声明了 `<all_urls>` 等权限，打开时可请求当前页、robots、canonical 和 sitemap。推荐单独的 Chrome 配置，仅检查获授权的普通网页。处理私密材料时继续用离线工具。

### 检查当前页面

1. 在 Chrome 地址栏进入 `chrome://extensions/`，开启开发者模式，选择“加载已解压的扩展程序”。
2. 选择仓库内的 `seo-evidence-decision-system/runtime/seo-copilot-extension/`，该目录直接包含 manifest.json。扩展名称为“SEO Copilot 小组件”，清单版本为 1.1.0。整套工作台的修订号是 v2.6。
3. 打开准备审查的普通网页，点击扩展图标。在 Overview 查看概况，需要时点重新检查。在 Issues 查看具体问题，选择“复制修复清单”或“复制完整报告”。
4. 如果只想看当前页，先完成这里的工作。涉及保存审计、跨页面汇总和导入的功能需要本机后端。

### 需要保存审计时再配对

以下为 macOS 示例。打开独立终端，在仓库根目录运行。命令会生成临时口令并复制到剪贴板，覆盖此前的剪贴板内容。配对后清空剪贴板，口令不要粘进聊天、文档或 GitHub。

```sh
cd seo-evidence-decision-system/runtime/seo-copilot-extension
umask 077
mkdir -p "$HOME/.local/share/seo-workbench"
export SEO_COPILOT_DB="$HOME/.local/share/seo-workbench/page-audits.json"
export SEO_COPILOT_TOKEN="$(openssl rand -hex 32)"
printf '%s' "$SEO_COPILOT_TOKEN" | pbcopy
SEO_COPILOT_DISABLE_EXTERNAL_NETWORK=1 SEO_COPILOT_PORT=4312 node workbench-api.mjs
```

1. 终端出现监听提示后，保持窗口打开。进入扩展的 Workbench → Workbench 连接设置。
2. 本机 API 地址填 `http://127.0.0.1:4312/api`，把临时口令粘到 API token。保存连接设置，点击“测试连接”。预期提示“配对成功”。
3. 展开高级 Workbench 控制，保存当前站点。先复制 Site Audit 模板，按模板整理自己的页面并导入 Site Audit CSV，再构建 URL Inventory、复制工作台报告。
4. 用完在终端按 **Ctrl+C** 停止服务，执行 `unset SEO_COPILOT_TOKEN`。重新生成口令后需要重新配对。

限网设置只影响部分后端功能，无法阻止所有浏览器网络请求。不要把接口暴露到公网。不需要手动打开健康检查网址，无口令访问会返回 401。本次只验证了独立临时目录中的本机健康检查与停止流程，没有加载真实扩展或连接 GSC 账号。

## 八、开发者复验与排错

在仓库根目录运行以下命令。前两项复核示例和程序逻辑，第三项复核本地网址存档。最后两项演示正式的决策记录校验与摘要。示例记录特意缺少站点地图数据，校验通过仅表明它正确保留了未知状态。

```sh
node tools/check-demo.mjs
node seo-evidence-decision-system/scripts/verify-search-review.mjs
node seo-evidence-decision-system/scripts/verify-alphane-review.mjs
node seo-evidence-decision-system/scripts/validate-decisions.mjs seo-evidence-decision-system/test-fixtures/valid-needs-data.json
node seo-evidence-decision-system/scripts/render-report-summary.mjs seo-evidence-decision-system/test-fixtures/valid-needs-data.json --locale=zh-CN
```

| 现象 | 先检查什么 |
| --- | --- |
| GitHub 链接显示 404 | 确认仓库名为 siuserxiaowei/seo-workbench，默认分支为 main |
| 双击网页还能看，其他入口失效 | 确认已完整解压，保留同级 HTML 和 Skill 目录 |
| 切换了搜索来源，输入没变化 | 选择器只生成请求和空模板。先另存原内容，再点“填入空模板” |
| 导入文件后提示格式不对 | 第二步需要合并的 JSON 对象。单次 API 响应、两个请求的数组、普通 CSV 和上次导出的结果都不能直接代替 |
| 结果显示横杠 | 检查两周的日期、当天是否结束、占位零、聚合和未完结标记 |
| 助手没有识别 Skill | 先用第三节的免安装指令。检查链接是否仍指向有效仓库，再重启 Codex |
| 扩展无法配对 | 检查本机服务、端口、地址末尾的 /api 和本次临时口令。不要降低认证要求 |

本版以 2026 年 12 月 20 日为资料核对日。复用前请检查 [搜索事件总览](https://status.search.google.com/summary) 和 [文档更新记录](https://developers.google.com/search/updates?hl=en)。更多技术说明见 [命令行手册](seo-evidence-decision-system/QUICKSTART.md) 和 [验证清单](seo-evidence-decision-system/TESTS-2.6.md)。
